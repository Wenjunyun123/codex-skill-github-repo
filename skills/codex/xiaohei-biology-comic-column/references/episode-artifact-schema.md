# Episode Artifact Schema

## Process Index

Path:
`$DRAFT_DIR/<episode>/00_过程文件索引.md`

Required frontmatter:

```yaml
title: "<episode> 过程文件索引"
date: YYYY-MM-DD
tags:
  - 小红书/过程文件
  - 小黑旁白生物课/<episode-id>
status: active
```

Required body sections:

- 本期范围
- 本期目标
- 输入文件
- 输出文件
- 当前创作状态
- 过程文件规则
- 下一步

## Episode Bible

Path:
`$BIBLE_DIR/<episode>_画本.md`

Required sections:

1. 元信息
2. 教材来源
3. 本集一句话
4. 小黑定位
5. 角色表
6. 学生视角问题
7. 知识地图
8. 新知识扩展
9. 分页结构
10. 情绪节奏
11. 风险与禁区
12. 待用户验收项

## Single-Image Comic Script

Path:
`$DRAFT_DIR/<episode>/02_单图连环画脚本.md`

Each panel inside the one image uses this structure:

```markdown
## Panel 01 - <panel name>

- 作用：
- 画面：
- 出场角色：
- 小黑旁白动作：
- 台词/批注：
- 教材落点：
- 生活入口：
- 新知识/悬念：
- 出图提示要点：
- 验收重点：
```

## Single Image Asset Record

Path:
`$DRAFT_DIR/<episode>/03_单图验收记录.md`

Required table:

| 单图文件 | 状态 | 用途 | 主要问题 | 是否保留 |
|---|---|---|---|---|

Image files live in:
`$IMAGE_DIR/<episode>/`

Suggested naming:

```text
001-single-comic-v1.png
001-single-comic-final.png
```

## Publish Copy

Path:
`$PUBLISH_DIR/<episode>/01_发布正文.md`

Required sections:

- 标题备选
- 选定标题
- 正文
- 评论区引导
- 标签
- 教材对应
- 发布前检查

Preferred body form:

```text
【小黑旁白记录 001】

本集问题：...
本集误区：...
课本线索：...
未结案问题：...
```
