# Image And IP Rules

## Source Skill

For Xiaohei style details, load:
`/Users/Dario/.codex/skills/ian-xiaohei-illustrations/SKILL.md`

Use its reference files as needed:

- `references/style-dna.md`
- `references/xiaohei-ip.md`
- `references/composition-patterns.md`
- `references/qa-checklist.md`

## Format Override For Xiaohongshu

The Ian skill defaults to 16:9 article illustrations. For this column, override to:

```text
single-image Xiaohongshu vertical comic, preferably 1242x2208 for the trial standard, pure white background, black hand-drawn line art, clear 6-8 panel reading order, rich but organized information, sparse red/orange/blue handwritten Chinese annotations.
```

## Xiaohei Role

Xiaohei is not a judge or teacher by default.

Xiaohei is:

- third-person student-side narrator
- visible brain-commentary
- note taker
- margin annotator
- question marker
- evidence observer

Good actions:

- holding a notebook
- drawing a red question mark
- peeking at a claim card
- writing a margin note
- holding a tiny “等等” sign
- comparing two objects with a line
- standing beside the student-view scene

Bad actions:

- lecturing at a blackboard
- sitting as a judge unless the episode explicitly needs courtroom parody
- delivering final verdicts
- being a cute mascot
- standing in the corner with no function

## Prompt Skeleton

```text
用 imagen / image_gen 生成一张小红书竖版单图连环画，建议 1242x2208，纯白背景，黑色手绘线稿，Ian 小黑怪诞风格，少量红色橙色蓝色中文手写批注，信息丰富但阅读顺序清楚。

画面是一张完整连环画，不是组图：包含 6-8 个清晰分区/格子，按从上到下、从左到右阅读。
内容结构：<title hook>、<previous bridge>、<life/story conflict>、<textbook concept>、<core visual explanation>、<self-test>、<next hook>。
小黑是学生视角的第三人称旁白/脑内弹幕实体，<specific Xiaohei actions across panels>，不当老师、不当法官、不抢主角。

画面文字只保留短句和标签：<short Chinese labels>。中文必须清楚、准确、可读。

不要 SVG，不要本地绘图脚本风格，不要大标题海报，不要PPT，不要课程课件，不要商业插画，不要可爱卡通，不要复杂背景，不要渐变阴影。
```

## Single-Image Rule

Default output is one complete single-image comic, not a carousel.

The image should contain:

1. title hook
2. previous-episode bridge
3. life/story conflict
4. textbook concept
5. core visual explanation
6. self-test
7. next-episode hook

Final output must be generated with imagen / image_gen. Local tools may only copy files, check dimensions, archive drafts, or create preview indexes; they must not redraw or compose the final visual.

## QA Rules

- Inspect the one image for role drift, style drift, information completeness, reading order, and text problems.
- If Xiaohei becomes teacher/judge/mascot, regenerate with stronger imagen / image_gen role constraints.
- If the image reads like a PPT slide, reduce formal boxes and make it more comic-like.
- If the image is beautiful but incomplete, it fails.


## 生成方式限制

- 不用 SVG 作为最终图。
- 不用本地绘图脚本生成最终视觉稿。
- 默认使用 imagen / image_gen 直接生成整张单图连环画。
- 本地工具只用于复制文件、尺寸检查、归档和生成预览索引，不重绘正式图内容。
