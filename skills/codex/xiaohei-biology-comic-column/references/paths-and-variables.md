# Paths And Variables

## Canonical Roots

```text
VAULT_ROOT=/Users/Dario/Documents/Obsidian Vault/Projects/imgkits
XHS_ROOT=$VAULT_ROOT/小红书账号内容
COLUMN_ROOT=$XHS_ROOT/专栏项目/小黑旁白生物课
STANDARD_DIR=$COLUMN_ROOT/00_创作标准
BIBLE_DIR=$COLUMN_ROOT/01_剧本与画本
DRAFT_DIR=$COLUMN_ROOT/02_分镜草稿
IMAGE_DIR=$COLUMN_ROOT/03_图片资产
PUBLISH_DIR=$COLUMN_ROOT/04_发布稿
ARCHIVE_DIR=$COLUMN_ROOT/99_过程归档
```

## Source Roots

```text
TEXTBOOK_ROOT=$XHS_ROOT/教材底本/中文人教版初中生物
TEXTBOOK_INDEX=$TEXTBOOK_ROOT/00_中文人教版初中生物教材总索引.md
SOURCE_BOUNDARY=$TEXTBOOK_ROOT/00_来源与版权边界.md
READING_NOTES_DIR=$TEXTBOOK_ROOT/阅读笔记
METHOD_ROOT=$XHS_ROOT/AI教育图解方法论
METHOD_NOTE=$METHOD_ROOT/01_初一生物搞笑学习方法论调研.md
XIAOHEI_SKILL=/Users/Dario/.codex/skills/ian-xiaohei-illustrations/SKILL.md
```

## Current Textbook Files

```text
BIO_7A_PDF=$TEXTBOOK_ROOT/01_生物学_人教版_七年级上册_六三制_2024版.pdf
BIO_7B_PDF=$TEXTBOOK_ROOT/02_生物学_人教版_七年级下册_六三制_2024版.pdf
BIO_8A_PDF=$TEXTBOOK_ROOT/03_生物学_人教版_八年级上册_六三制_2024版.pdf
BIO_8B_PDF=$TEXTBOOK_ROOT/04_生物学_人教版_八年级下册_六三制_2013版_待替换.pdf
```

## Episode Variables

Each episode must declare these variables in its process index:

```text
EPISODE_ID=001
EPISODE_SLUG=机器人申请加入生物群聊
EPISODE_TITLE=机器人会聊天，为什么不是生物？
TEXTBOOK_FILE=$BIO_7A_PDF
TEXTBOOK_SCOPE=第一章《认识生物》第一节、第二节
READING_NOTE=$READING_NOTES_DIR/01_第一章_第一二节阅读笔记.md
EPISODE_DRAFT_DIR=$DRAFT_DIR/001_机器人申请加入生物群聊
EPISODE_IMAGE_DIR=$IMAGE_DIR/001_机器人申请加入生物群聊
EPISODE_PUBLISH_DIR=$PUBLISH_DIR/001_机器人申请加入生物群聊
```

Prefer writing full paths in final files because shell variable concatenation can be fragile with Chinese names.

## Required Episode Paths

For episode `001_机器人申请加入生物群聊`:

```text
PROCESS_INDEX=$DRAFT_DIR/001_机器人申请加入生物群聊/00_过程文件索引.md
EPISODE_BIBLE=$BIBLE_DIR/001_机器人申请加入生物群聊_画本.md
SINGLE_IMAGE_SCRIPT=$DRAFT_DIR/001_机器人申请加入生物群聊/02_单图连环画脚本.md
SINGLE_IMAGE_REVIEW=$DRAFT_DIR/001_机器人申请加入生物群聊/03_单图验收记录.md
FINAL_IMAGE=$EPISODE_IMAGE_DIR/001-single-comic-final.png
PUBLISH_COPY=$PUBLISH_DIR/001_机器人申请加入生物群聊/01_发布正文.md
RETROSPECTIVE=$ARCHIVE_DIR/001_机器人申请加入生物群聊_复盘.md
```
