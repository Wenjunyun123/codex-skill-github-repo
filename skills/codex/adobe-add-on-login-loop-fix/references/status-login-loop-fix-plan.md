# Adobe Add-on 登录/状态请求循环修复方案

## 目的

这份文档用于指导后续批量修复 Adobe add-on 项目中 `canvaid-login` / `status` 重复请求的问题。

已确认：

- `adobe-maze-generator` 是已经命中循环问题的项目，已修复。
- `adobe-tts` 当时没有明显命中循环，但有同类隐藏风险，已做预防性修复。
- 其他项目仍有相同或相近代码结构，建议按本文方案继续修。

后续改完后，再统一跑本地验证和 Network/Console 检查。

## 问题类型

### 类型 A：React callback 依赖导致循环

典型结构：

```tsx
<YiChongCanvaProvider
  onUpdateUserStatus={(userStatus) => {
    window.g_user_id = userStatus.profile?.id || "";
  }}
>
```

Provider 内部又这样写：

```tsx
const refreshUserStatus = useCallback(async () => {
  ...
  onUpdateUserStatus?.(nextStatus);
}, [onUpdateUserStatus, ...]);

useEffect(() => {
  void refreshUserStatus();
}, [refreshUserStatus]);
```

触发链路：

```text
status 更新
-> setUserStatus
-> 父组件 render
-> inline onUpdateUserStatus 生成新函数
-> refreshUserStatus 重新创建
-> useEffect([refreshUserStatus]) 再跑
-> canvaid-login/status 再请求
-> 循环
```

这种是最高优先级。

### 类型 B：pollUserStatus 重新走完整 login

典型结构：

```tsx
const pollUserStatus = useCallback(async () => {
  await refreshUserStatus();
}, [refreshUserStatus]);
```

如果 `refreshUserStatus()` 内部包含：

```text
getAdobeUserId
-> canvaid-login
-> canva-passport
-> status
```

那么付款后刷新、focus/visibility 恢复、手动 retry 都会重新打 `canvaid-login`。

正确行为：

- 首次初始化可以完整 login。
- 后续 `pollUserStatus()` 应只刷新 passport/status。
- 不要每次 poll 都重新 login。

### 类型 C：Adobe SDK 获取用户 ID 过早 fallback

典型问题：

```ts
const id = `device_${Math.random().toString(36).slice(2, 12)}`;
```

或：

```ts
const id = "device_" + crypto.randomUUID();
```

这不是循环的直接原因，但会导致：

- `canva_id` 不是稳定真实 Adobe user id。
- passport/status/订阅额度可能错绑。
- 多项目间 device id 命名混乱。

建议统一 fallback 格式：

```ts
const id =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `adobe_device_${crypto.randomUUID()}`
    : `adobe_device_${Math.random().toString(36).slice(2, 12)}`;
```

## 优先级清单

### 第一批，高优先级

这些项目最需要先改：

```text
adobe-ai-homework-helper
adobe-qr-code-ai-art
adobe-ai-video-generator
adobe-magic-eraser
adobe-word search
```

原因：

- `adobe-ai-homework-helper` 和 `adobe-qr-code-ai-art` 有 Maze 同款 callback 循环结构。
- `adobe-ai-video-generator` 和 `adobe-magic-eraser` 使用自定义 `src/user/index.tsx`，但 `doLogin` 仍依赖 inline callback。
- `adobe-word search` 使用自定义 `AdobeUserProvider`，且 `pollUserStatus` 直接等于 `login`，付款刷新会重新完整登录。

### 第二批，中优先级

```text
adobe-ai-subtitle-helper
adobe-live-polls
adobe-statement-convert
```

原因：

- 有 direct `onUpdateUserStatus?.(...)`。
- 有些项目 `pollUserStatus()` 会重新走完整 `refreshUserStatus()`。
- 建议统一改成稳定 callback ref，并拆分首次 login 和后续 status refresh。

### 第三批，低优先级/观察

```text
adobe-ai-flashcard
adobe-word-cloud-maker
adobe-ai-handwritten-notes
```

原因：

- 目前没有明显 callback 依赖循环。
- 但 `pollUserStatus()` 仍可能重新调用完整 refresh。
- 先观察 Network；如果后续改支付刷新/可见性刷新，再一起处理。

### 已处理/暂不重复处理

```text
adobe-maze-generator
adobe-tts
adobe-word-scramble-generator
```

说明：

- `adobe-maze-generator`：实际循环，已修。
- `adobe-tts`：隐藏风险，已修。
- `adobe-word-scramble-generator`：前端循环风险已按同方向处理；它之前的 WAF 拦截是后端路径问题，属于另一个问题。

## 通用修复方案

### 方案 1：稳定 onUpdateUserStatus 引用

适用于：

- `src/shims/yichong-canva.tsx`
- `src/user/index.tsx`
- `src/layouts/AdobeUserProvider/index.tsx`

需要引入 `useRef`：

```tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
```

或：

```tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
```

在 Provider 内新增：

```tsx
const onUpdateUserStatusRef = useRef(onUpdateUserStatus);

useEffect(() => {
  onUpdateUserStatusRef.current = onUpdateUserStatus;
}, [onUpdateUserStatus]);
```

把所有：

```tsx
onUpdateUserStatus?.(status);
```

改为：

```tsx
onUpdateUserStatusRef.current?.(status);
```

然后从 `useCallback` 依赖里移除 `onUpdateUserStatus`。

错误示例：

```tsx
const refreshUserStatus = useCallback(async () => {
  ...
  onUpdateUserStatus?.(nextStatus);
}, [freeTimes, onUpdateUserStatus, product]);
```

正确示例：

```tsx
const refreshUserStatus = useCallback(async () => {
  ...
  onUpdateUserStatusRef.current?.(nextStatus);
}, [freeTimes, product]);
```

### 方案 2：把首次登录和后续刷新拆开

建议结构：

```tsx
const doLogin = useCallback(async () => {
  const userId = await getAdobeUserId();
  await loginByCanvaId(userId);
  const passport = await fetchPassport(userId);
  const status = await fetchStatusByPassport(passport);
  updateUserStatus(enrichStatus(status, userId));
}, [baseUrl, updateUserStatus]);

const pollUserStatus = useCallback(async () => {
  if (!userStatus.userId) {
    await doLogin();
    return;
  }

  const passport = await fetchPassport(userStatus.userId);
  if (!passport) return;

  const status = await fetchStatusByPassport(passport);
  updateUserStatus(enrichStatus(status, userStatus.userId));
}, [baseUrl, doLogin, updateUserStatus, userStatus.userId]);

const refreshUserStatus = useCallback(async () => {
  await pollUserStatus();
}, [pollUserStatus]);
```

关键点：

- 初始化 effect 可以调用 `doLogin()` 或 `refreshUserStatus()`。
- `pollUserStatus()` 在已有 `userId` 时不要打 `canvaid-login`。
- 付款成功后的 PayLink 应调用 `pollUserStatus()`，不是完整 login。

### 方案 3：避免父组件 inline callback 造成依赖变化

Provider 内修 ref 是必须的。

父组件也可以进一步改成 `useCallback`，但这只是辅助，不应替代 Provider 内修复：

```tsx
const handleUpdateUserStatus = useCallback((userStatus) => {
  window.g_user_id = userStatus.profile?.id || "";
}, []);

<YiChongCanvaProvider onUpdateUserStatus={handleUpdateUserStatus}>
```

如果时间紧，只做 Provider 内 ref 修复即可。

### 方案 4：统一 Adobe fallback device id

把 `device_` fallback 改成 `adobe_device_`：

```ts
function getOrCreateDeviceId(): string {
  const key = "project_specific_device_id";
  const existing = window.localStorage.getItem(key);
  if (existing) {
    return existing;
  }

  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `adobe_device_${crypto.randomUUID()}`
      : `adobe_device_${Math.random().toString(36).slice(2, 12)}`;

  window.localStorage.setItem(key, id);
  return id;
}
```

注意：

- 不强制改 localStorage key 名称，避免影响已有用户。
- 只改新生成的 value 前缀。

## 分项目修改说明

## 1. adobe-ai-homework-helper

重点文件：

```text
adobe-ai-homework-helper/src/shims/yichong-canva.tsx
adobe-ai-homework-helper/src/adobe_sdk.ts
adobe-ai-homework-helper/src/app.tsx
```

当前风险：

- `refreshUserStatus` 依赖 `onUpdateUserStatus`。
- `useEffect([refreshUserStatus])` 会重新触发完整登录。
- `pollUserStatus()` 直接调用 `refreshUserStatus()`。
- `src/adobe_sdk.ts` 中 `getAdobeUserId()` 只有 1500ms 超时，容易 fallback 到 `device_xxx`。

建议改法：

1. 在 `yichong-canva.tsx` 加 `useRef`。
2. 新增 `onUpdateUserStatusRef`。
3. 替换所有 `onUpdateUserStatus?.(...)`。
4. 从 `refreshUserStatus` 依赖中移除 `onUpdateUserStatus`。
5. 拆出 `doLogin()`，首次 login 才打 `canvaid-login`。
6. `pollUserStatus()` 在已有 `userStatus.userId` 时只获取 passport/status。
7. `adobe_sdk.ts` fallback 改成 `adobe_device_`。
8. 评估是否移除 `getAdobeUserId()` 的 1500ms 短超时，至少不要轻易 fallback。

验收重点：

- 初次加载只出现一次 `canvaid-login`。
- 付款后刷新只出现 `canva-passport/status`，不重复 `canvaid-login`。
- Console 不持续刷业务请求错误。

## 2. adobe-qr-code-ai-art

重点文件：

```text
adobe-qr-code-ai-art/src/shims/yichong-canva.tsx
adobe-qr-code-ai-art/src/adobe_sdk.ts
adobe-qr-code-ai-art/src/app.tsx
```

当前风险：

- `refreshUserStatus` 依赖 `onUpdateUserStatus`。
- 父组件 `src/app.tsx` 使用 inline callback。
- `useEffect([refreshUserStatus])` 会随 callback 变化重新登录。
- `pollUserStatus()` 直接调用完整 `refreshUserStatus()`。
- fallback id 是 `device_xxx`。

建议改法：

1. 同 `adobe-ai-homework-helper`。
2. `onUpdateUserStatus` 全部改走 ref。
3. `pollUserStatus()` 拆成只刷新状态。
4. `getAdobeUserId()` fallback 改成 `adobe_device_`。

备注：

- Chrome Console 中大量 `IngestAPIError`、`hz-startup-otel`、`x-startup-authoring` 通常是 Adobe 宿主 telemetry 失败，不是本项目业务循环。
- 判断是否修好，应看 `canvaid-login/status` 是否持续重复，而不是看 `ingest`。

## 3. adobe-ai-video-generator

重点文件：

```text
adobe-ai-video-generator/src/user/index.tsx
adobe-ai-video-generator/src/adobe_sdk.ts
adobe-ai-video-generator/src/app.tsx
```

当前风险：

```tsx
const doLogin = useCallback(async () => {
  ...
  onUpdateUserStatus?.(enriched);
}, [productName, onUpdateUserStatus]);

useEffect(() => {
  doLogin();
}, [doLogin]);
```

父组件传 inline callback：

```tsx
onUpdateUserStatus={(userStatus) => {
  window["g_user_id"] = userStatus.profile?.id || "";
}}
```

建议改法：

1. 在 `src/user/index.tsx` 加 `useRef`。
2. 新增 `onUpdateUserStatusRef`。
3. `doLogin` 和 `pollUserStatus` 中都改用 `onUpdateUserStatusRef.current?.(...)`。
4. 从 `doLogin` 和 `pollUserStatus` 依赖中移除 `onUpdateUserStatus`。
5. 保留现有 `pollUserStatus` 只刷状态的逻辑，它当前没有重新打 `canvaid-login`，主要问题是 callback 依赖。
6. `adobe_sdk.ts` fallback 改为 `adobe_device_`。

验收重点：

- 初次加载不重复触发 `doLogin()`。
- 付款后 `pollUserStatus()` 不触发完整 login。

## 4. adobe-magic-eraser

重点文件：

```text
adobe-magic-eraser/src/user/index.tsx
adobe-magic-eraser/src/adobe_sdk.ts
adobe-magic-eraser/src/app.tsx
```

当前风险：

- 和 `adobe-ai-video-generator` 类似。
- `doLogin` 依赖 `onUpdateUserStatus`。
- `pollUserStatus` 也依赖 `onUpdateUserStatus`。
- 父组件传 inline callback。

建议改法：

1. 在 `src/user/index.tsx` 加 `useRef`。
2. 新增并同步 `onUpdateUserStatusRef`。
3. 替换 `onUpdateUserStatus?.(enriched)`。
4. 从 `doLogin` / `pollUserStatus` 依赖中移除 `onUpdateUserStatus`。
5. 保留当前 `pollUserStatus` 的状态刷新逻辑。
6. `adobe_sdk.ts` fallback 改成 `adobe_device_`。

注意：

- 该项目有一套 canonical user id / mapped user id 逻辑，不要重构它，只处理 callback 稳定性和 fallback 前缀。

## 5. adobe-word search

重点文件：

```text
adobe-word search/src/layouts/AdobeUserProvider/index.tsx
adobe-word search/src/adobe_sdk.ts
adobe-word search/src/app.tsx
```

当前风险：

- `applyFallbackProfile` 依赖 `onUpdateUserStatus`。
- `tryStatusWithPassport` 依赖 `onUpdateUserStatus`。
- `login` 间接依赖这些 callback。
- `useEffect([login])` 会受 inline callback 影响。
- `pollUserStatus` 当前直接等于 `login`：

```tsx
pollUserStatus: login
```

这意味着付款刷新会重新打完整：

```text
getAdobeUserId
-> canvaid-login
-> canva-passport
-> status
```

建议改法：

1. 在 Provider 中新增 `onUpdateUserStatusRef`。
2. `applyFallbackProfile` 和 `tryStatusWithPassport` 内改用 ref。
3. 从相关 `useCallback` 依赖中移除 `onUpdateUserStatus`。
4. 新增一个真正的 `pollUserStatus`：

```tsx
const pollUserStatus = useCallback(async () => {
  const userId = userStatus.userId || "";
  if (!userId) {
    await login();
    return;
  }

  const cachedPassport = localStorage.getItem(buildPassportStorageKey(userId));
  let passport = cachedPassport || (await fetchFreshPassport(userId));
  if (!passport) return;

  if (await tryStatusWithPassport(userId, passport, 3)) {
    return;
  }

  localStorage.removeItem(buildPassportStorageKey(userId));
  passport = await fetchFreshPassport(userId);
  if (passport) {
    await tryStatusWithPassport(userId, passport, 5);
  }
}, [fetchFreshPassport, login, tryStatusWithPassport, userStatus.userId]);
```

5. Context value 改为：

```tsx
pollUserStatus
```

不要再写：

```tsx
pollUserStatus: login
```

6. `adobe_sdk.ts` fallback 改成 `adobe_device_`。

验收重点：

- 初次加载可完整 login。
- 付款成功后只刷新 passport/status，不重新 `canvaid-login`。

## 6. adobe-ai-subtitle-helper

重点文件：

```text
adobe-ai-subtitle-helper/src/shims/yichong-canva.tsx
adobe-ai-subtitle-helper/src/adobe_sdk.ts
```

当前风险：

- `onUpdateUserStatus?.(...)` 直接调用。
- `pollUserStatus()` 调用 `refreshUserStatus()`。
- 如果 `refreshUserStatus()` 里打 `canvaid-login`，付款后会重复 login。

建议改法：

1. 加 `onUpdateUserStatusRef`。
2. 替换 direct callback 调用。
3. 新增 `doLogin()` 负责完整登录。
4. `refreshUserStatus()` 或 `pollUserStatus()` 在已有 userId 时只刷新 passport/status。
5. fallback id 改成 `adobe_device_`。

## 7. adobe-live-polls

重点文件：

```text
adobe-live-polls/src/shims/yichong-canva.tsx
adobe-live-polls/src/adobe_sdk.ts
```

当前风险：

- 有 direct `onUpdateUserStatus?.(...)`。
- 虽然不一定会像 Maze 那样马上循环，但建议统一使用 ref。
- fallback id 是 `device_xxx`。

建议改法：

1. 加 `onUpdateUserStatusRef`。
2. 替换 direct callback 调用。
3. 确认 `pollUserStatus()` 不重新打 `canvaid-login`。
4. fallback id 改成 `adobe_device_`。

## 8. adobe-statement-convert

重点文件：

```text
adobe-statement-convert/src/shims/yichong-canva.tsx
adobe-statement-convert/src/adobe_sdk.ts
```

当前风险：

- 和 `adobe-live-polls` 类似。
- 有 direct callback 调用。
- fallback id 是 `device_xxx`。

建议改法：

1. 加 `onUpdateUserStatusRef`。
2. 替换 direct callback 调用。
3. 确认 `pollUserStatus()` 不重新完整 login。
4. fallback id 改成 `adobe_device_`。

## 低优先级项目处理建议

### adobe-ai-flashcard

文件：

```text
adobe-ai-flashcard/src/shims/yichong-canva.tsx
adobe-ai-flashcard/src/adobe_sdk.ts
```

建议：

- 如果 Network 没有循环，可以暂缓。
- 如果要统一修，重点改 `pollUserStatus()` 不要直接调用完整 `refreshUserStatus()`。
- fallback id 改为 `adobe_device_`。

### adobe-word-cloud-maker

文件：

```text
adobe-word-cloud-maker/src/shims/yichong-canva.tsx
adobe-word-cloud-maker/src/adobe_sdk.ts
```

建议同 `adobe-ai-flashcard`。

### adobe-ai-handwritten-notes

建议先观察。

如果有状态刷新/付款刷新改动，再同步检查 `pollUserStatus()` 是否完整 login。

## 验证方法

每个项目修改后至少执行：

```bash
npm run lint:types
npm run build
```

如果项目没有 `lint:types`，执行它现有的类型/构建命令。

本地运行时建议使用独立端口，例如：

```bash
npm run start -- --port 5242
```

或按项目实际脚本启动。

### Network 正常标准

打开 add-on 后：

- 初始化阶段允许出现一次 `canvaid-login`。
- 初始化阶段允许出现一次或少量 `status`。
- 页面静止时不应持续刷新 `canvaid-login/status`。
- 点击 pricing / 付款返回后，可以出现 `status` 刷新。
- 付款返回后不应连续打多个 `canvaid-login`。

### Console 正常标准

可以忽略 Adobe 宿主遥测报错：

```text
IngestAPIError
EventQueue
hz-startup-otel
x-startup-authoring
metrics
traces
ingest
```

这些通常是 Adobe Express telemetry 失败，不是业务代码。

需要关注：

- 堆栈指向本项目 `index.js` 的错误。
- 业务接口 `canvaid-login` / `status` / `canva-passport` 的 4xx/5xx。
- CORS error。
- `canvaid-login` / `status` 在无操作时持续重复。

## 推荐检查命令

查项目内是否还存在 callback 依赖风险：

```bash
rg -n "onUpdateUserStatus|onUpdateUserStatusRef|refreshUserStatus|pollUserStatus|canvaid-login" src
```

查 fallback id：

```bash
rg -n "device_|adobe_device_" src/adobe_sdk.ts
```

查是否仍把 `pollUserStatus` 指向完整 login：

```bash
rg -n "pollUserStatus: login|pollUserStatus.*refreshUserStatus|await refreshUserStatus" src
```

## 最终交付说明

每个项目改完后，请记录：

```text
项目名
修改文件
是否修复 callback 依赖
是否拆分 login/poll
是否更新 adobe_device fallback
npm run lint:types 结果
npm run build 结果
Network 验证结果
```

全部改完后，再让 Codex 统一复查一遍：

- 是否还有 `onUpdateUserStatus` 进入 effect 依赖链。
- 是否还有 `pollUserStatus` 重新打完整 login。
- 是否还有旧 `device_` fallback。
- 是否存在请求循环或业务接口异常。
