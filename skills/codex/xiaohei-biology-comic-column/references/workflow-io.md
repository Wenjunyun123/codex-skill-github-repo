# Workflow I/O

## 0. Start Contract

Input:
- User request naming a textbook chapter, topic, or current episode.
- Optional episode id/title.

Actions:
- Resolve the textbook file and reading note.
- If no reading note exists, create one under `READING_NOTES_DIR`.
- Create episode folders under `DRAFT_DIR`, `IMAGE_DIR`, and `PUBLISH_DIR`.

Output:
- `00_过程文件索引.md`

## 1. Read Textbook

Inputs:
- `TEXTBOOK_FILE`
- `TEXTBOOK_SCOPE`
- existing `READING_NOTE` if available

Actions:
- Use PDF extraction and visual rendering for pages where diagrams matter.
- Record page range, textbook columns, figures, questions, exercises, and student pain points.

Outputs:
- reading note in `READING_NOTES_DIR`
- episode process index updated with source scope

## 2. Extract Core Question

Inputs:
- reading note
- textbook scope

Actions:
- Convert textbook title into a student-facing question.
- Avoid dry titles like “生物的特征”.

Output fields in episode bible:
- `核心问题`
- `学生第一反应`
- `课本概念`

## 3. Choose Life Hook

Inputs:
- core question
- student age/context

Actions:
- Choose an everyday object or scene a junior high student has likely experienced.
- Connect it to the textbook concept.

Output fields:
- `生活入口`
- `为什么贴近学生`
- `不能偏离的教材边界`

## 4. Build Episode Bible

Inputs:
- reading note
- method note
- life hook

Outputs:
- `$BIBLE_DIR/<episode>_画本.md`

Required sections:
- episode metadata
- source files
- story logline
- Xiaohei role
- characters
- knowledge map
- single-image panel plan
- emotional rhythm
- new-knowledge expansion
- ending hook

Gate A:
- Ask user to approve or revise before detailed single-image scripting.

## 5. Write Single-Image Comic Script

Inputs:
- approved episode bible

Outputs:
- `$DRAFT_DIR/<episode>/02_单图连环画脚本.md`

The script must define 6-8 panels inside one image. Each panel must include:
- panel purpose
- visual action
- characters
- Xiaohei narrator action
- exact on-image text
- textbook anchor
- life hook or knowledge point
- layout notes

Gate B:
- Ask user to approve or revise the single-image architecture before final rendering when the user has not already asked to proceed.

## 6. Generate One Complete Single-Image Draft

Inputs:
- single-image comic script
- `image-and-ip-rules.md`
- `ian-xiaohei-illustrations` skill

Actions:
- Generate one complete single-image comic draft with imagen / image_gen. Save or copy the image asset into `EPISODE_IMAGE_DIR`. Do not use SVG or local drawing scripts for the final visual.

Outputs:
- single image file
- `$DRAFT_DIR/<episode>/03_单图验收记录.md`

Gate C:
- Ask user whether this one-image direction should be kept or regenerated.

## 7. Finalize Single Image

Inputs:
- approved single-image draft direction
- single-image comic prompt

Actions:
- QA the single image: Xiaohei role, text legibility, reading order, information completeness, and concept accuracy. Iterate the one image until it is publishable.

Outputs:
- final accepted single image in `EPISODE_IMAGE_DIR`
- image status in the review note

## 8. Write Publish Copy

Inputs:
- final single-image comic script
- accepted single image

Outputs:
- `$PUBLISH_DIR/<episode>/01_发布正文.md`

Required fields:
- title options
- selected title
- Xiaohongshu body copy
- comment prompt
- hashtags
- textbook source note
- publish checklist

## 9. Final QA

Inputs:
- source reading note
- single-image comic script
- accepted single image
- publish copy
- `qa-checklist.md`

Actions:
- Verify textbook alignment, science accuracy, Xiaohei role, file placement, and continuity.

Output:
- QA section appended to publish copy or standalone review note.

## 10. Archive And Retrospective

Inputs:
- rejected drafts/images
- final publish package

Actions:
- Move or list rejected versions under `99_过程归档` only if needed.
- Write a short retrospective after publishing.

Output:
- `$ARCHIVE_DIR/<episode>_复盘.md`
