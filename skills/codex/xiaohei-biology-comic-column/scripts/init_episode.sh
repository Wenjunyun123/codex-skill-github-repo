#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 3 ]; then
  echo "Usage: init_episode.sh EPISODE_ID EPISODE_SLUG EPISODE_TITLE" >&2
  exit 2
fi

EPISODE_ID="$1"
EPISODE_SLUG="$2"
EPISODE_TITLE="$3"

VAULT_ROOT="/Users/Dario/Documents/Obsidian Vault/Projects/imgkits"
XHS_ROOT="$VAULT_ROOT/小红书账号内容"
COLUMN_ROOT="$XHS_ROOT/专栏项目/小黑旁白生物课"
DRAFT_DIR="$COLUMN_ROOT/02_分镜草稿/${EPISODE_ID}_${EPISODE_SLUG}"
IMAGE_DIR="$COLUMN_ROOT/03_图片资产/${EPISODE_ID}_${EPISODE_SLUG}"
PUBLISH_DIR="$COLUMN_ROOT/04_发布稿/${EPISODE_ID}_${EPISODE_SLUG}"

mkdir -p "$DRAFT_DIR" "$IMAGE_DIR" "$PUBLISH_DIR"

INDEX="$DRAFT_DIR/00_过程文件索引.md"
if [ ! -f "$INDEX" ]; then
  cat > "$INDEX" <<INDEX_EOF
---
title: "${EPISODE_ID} ${EPISODE_SLUG} 过程文件索引"
date: $(date +%Y-%m-%d)
tags:
  - 小红书/过程文件
  - 小黑旁白生物课/${EPISODE_ID}
status: active
---

# ${EPISODE_ID} ${EPISODE_TITLE} 过程文件索引

## 本期范围

- 教材：
- 章节：

## 本期目标

> 

## 输入文件

- 教材底本：
- 阅读笔记：
- 方法论：/Users/Dario/Documents/Obsidian Vault/Projects/imgkits/小红书账号内容/AI教育图解方法论/01_初一生物搞笑学习方法论调研.md

## 输出文件

- 画本：
- 单图连环画脚本：$DRAFT_DIR/02_单图连环画脚本.md
- 单图验收：$DRAFT_DIR/03_单图验收记录.md
- 图片资产：$IMAGE_DIR/001-single-comic-final.png
- 发布稿：$PUBLISH_DIR/01_发布正文.md

## 当前创作状态

- [ ] 读教材
- [ ] 画本
- [ ] 单图脚本
- [ ] imagen 单图
- [ ] 单图验收
- [ ] 发布稿
- [ ] QA
INDEX_EOF
fi

echo "$DRAFT_DIR"
echo "$IMAGE_DIR"
echo "$PUBLISH_DIR"
