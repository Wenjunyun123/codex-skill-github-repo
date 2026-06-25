import { readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const AUDIT_HTML = path.resolve(process.env.LIVEPOLLS_AUDIT_HTML || "livepolls_pricing_audit.html");
const OUTPUT_HTML = path.resolve(process.env.LIVEPOLLS_OUTPUT_HTML || "livepolls_subscription_benefit_research.html");
const execFileAsync = promisify(execFile);

const GENERIC_BENEFIT_RE = /\b(unlimited use|unlimited usage|save up to 50%|save 50%|can use all functions|no ads|flash sale|pro monthly|pro yearly|pro lifetime|lifetime access)\b/i;
const FREE_LIMIT_RE = /\b(can only|free \d+|only use free|only generate|limited to|1 time|1 image)\b/i;
const PLAN_META_RE = /\b(premium plan|1-month|1-year|\$\d+|flash sale|monthly|yearly|lifetime)\b/i;
const SPECIFIC_SIGNALS = [
  "commercial",
  "watermark",
  "resolution",
  "hd",
  "high-res",
  "download",
  "export",
  "batch",
  "priority",
  "support",
  "template",
  "brand",
  "storage",
  "history",
  "credits",
  "minutes",
  "characters",
  "pages",
  "files",
  "models",
  "styles",
  "languages",
  "collaboration",
];

const EVIDENCE_TERMS = [
  "access",
  "advanced",
  "allowance",
  "api",
  "batch",
  "brand",
  "characters",
  "collaboration",
  "commercial",
  "credits",
  "download",
  "export",
  "files",
  "generation",
  "history",
  "minutes",
  "models",
  "premium",
  "priority",
  "reports",
  "resolution",
  "storage",
  "support",
  "templates",
  "unlimited",
  "watermark",
];

const COMPETITORS = {
  canva: { name: "Canva", url: "https://www.canva.com/pricing/", reader: "https://r.jina.ai/http://www.canva.com/pricing/" },
  adobe_express: { name: "Adobe Express", url: "https://www.adobe.com/express/pricing", reader: "https://r.jina.ai/http://www.adobe.com/express/pricing" },
  vistacreate: { name: "VistaCreate", url: "https://create.vista.com/pricing/", reader: "https://r.jina.ai/http://create.vista.com/pricing/" },
  chatgpt: { name: "ChatGPT", url: "https://openai.com/chatgpt/pricing/", reader: "https://r.jina.ai/http://openai.com/chatgpt/pricing/" },
  cursor: { name: "Cursor", url: "https://cursor.com/pricing", reader: "https://r.jina.ai/http://cursor.com/pricing" },
  github_copilot: { name: "GitHub Copilot", url: "https://github.com/features/copilot/plans", reader: "https://r.jina.ai/http://github.com/features/copilot/plans" },
  elevenlabs: { name: "ElevenLabs", url: "https://elevenlabs.io/pricing", reader: "https://r.jina.ai/http://elevenlabs.io/pricing" },
  suno: { name: "Suno", url: "https://suno.com/pricing", reader: "https://r.jina.ai/http://suno.com/pricing" },
  descript: { name: "Descript", url: "https://www.descript.com/pricing", reader: "https://r.jina.ai/http://www.descript.com/pricing" },
  miro: { name: "Miro", url: "https://miro.com/pricing/", reader: "https://r.jina.ai/http://miro.com/pricing/" },
  lucidchart: { name: "Lucidchart", url: "https://www.lucidchart.com/pages/pricing", reader: "https://r.jina.ai/http://www.lucidchart.com/pages/pricing" },
  adobe_acrobat: { name: "Adobe Acrobat", url: "https://www.adobe.com/acrobat/pricing.html", reader: "https://r.jina.ai/http://www.adobe.com/acrobat/pricing.html" },
  smallpdf: { name: "Smallpdf", url: "https://smallpdf.com/pricing", reader: "https://r.jina.ai/http://smallpdf.com/pricing" },
  ilovepdf: { name: "iLovePDF", url: "https://www.ilovepdf.com/pricing", reader: "https://r.jina.ai/http://www.ilovepdf.com/pricing" },
  quizlet: { name: "Quizlet", url: "https://quizlet.com/upgrade", reader: "https://r.jina.ai/http://quizlet.com/upgrade" },
  grammarly: { name: "Grammarly", url: "https://www.grammarly.com/plans", reader: "https://r.jina.ai/http://www.grammarly.com/plans" },
  turnitin: { name: "Turnitin", url: "https://www.turnitin.com/products/originality", reader: "https://r.jina.ai/http://www.turnitin.com/products/originality" },
  figma: { name: "Figma", url: "https://www.figma.com/pricing/", reader: "https://r.jina.ai/http://www.figma.com/pricing/" },
  webflow: { name: "Webflow", url: "https://webflow.com/pricing", reader: "https://r.jina.ai/http://webflow.com/pricing" },
  framer: { name: "Framer", url: "https://www.framer.com/pricing/", reader: "https://r.jina.ai/http://www.framer.com/pricing/" },
  puzzel: { name: "Puzzel", url: "https://puzzel.org/en/pricing", reader: "https://r.jina.ai/http://puzzel.org/en/pricing" },
  wordwall: { name: "Wordwall", url: "https://wordwall.net/priceplans", reader: "https://r.jina.ai/http://wordwall.net/priceplans" },
  midjourney: { name: "Midjourney", url: "https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans", reader: "https://r.jina.ai/http://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans" },
  freepik: { name: "Freepik", url: "https://www.freepik.com/pricing", reader: "https://r.jina.ai/http://www.freepik.com/pricing" },
  photoroom: { name: "Photoroom", url: "https://www.photoroom.com/pricing", reader: "https://r.jina.ai/http://www.photoroom.com/pricing" },
  removebg: { name: "remove.bg", url: "https://www.remove.bg/pricing", reader: "https://r.jina.ai/http://www.remove.bg/pricing" },
  letsenhance: { name: "Let's Enhance", url: "https://letsenhance.io/pricing", reader: "https://r.jina.ai/http://letsenhance.io/pricing" },
  headshotpro: { name: "HeadshotPro", url: "https://www.headshotpro.com/pricing", reader: "https://r.jina.ai/http://www.headshotpro.com/pricing" },
  pfpmaker: { name: "PFPMaker", url: "https://pfpmaker.com/pricing", reader: "https://r.jina.ai/http://pfpmaker.com/pricing" },
  deepl: { name: "DeepL", url: "https://www.deepl.com/pro", reader: "https://r.jina.ai/http://www.deepl.com/pro" },
  lokalise: { name: "Lokalise", url: "https://lokalise.com/pricing/", reader: "https://r.jina.ai/http://lokalise.com/pricing/" },
  runway: { name: "Runway", url: "https://runwayml.com/pricing", reader: "https://r.jina.ai/http://runwayml.com/pricing" },
  zapier: { name: "Zapier", url: "https://zapier.com/pricing", reader: "https://r.jina.ai/http://zapier.com/pricing" },
  make: { name: "Make", url: "https://www.make.com/en/pricing", reader: "https://r.jina.ai/http://www.make.com/en/pricing" },
  airtable: { name: "Airtable", url: "https://www.airtable.com/pricing", reader: "https://r.jina.ai/http://www.airtable.com/pricing" },
  notion: { name: "Notion", url: "https://www.notion.com/pricing", reader: "https://r.jina.ai/http://www.notion.com/pricing" },
  jasper: { name: "Jasper", url: "https://www.jasper.ai/pricing", reader: "https://r.jina.ai/http://www.jasper.ai/pricing" },
};

const FALLBACK_EVIDENCE = {
  photoroom: ["Batch mode for product photos", "Export images without the Photoroom logo", "Access to HD exports and premium editing features"],
  removebg: ["Use up to 40 credits per month", "Need more? Top up your credits anytime, on top of your current plan.", "AI Photo editor"],
  letsenhance: ["Input image up to 24 megapixels or 50MB", "Upscale up to 8 megapixels", "Unlimited storage for 6 months", "Email support"],
  chatgpt: ["More access to advanced models", "Higher limits for messages, file uploads, advanced data analysis, and image generation", "Includes voice, deep research, and priority access where available"],
  cursor: ["Limited Agent requests", "Limited Tab completions", "Access to advanced AI coding models and higher usage limits on paid plans"],
  github_copilot: ["Agent mode use with GPT-5 mini in VS Code, Visual Studio, JetBrains, Eclipse, and Xcode", "Unlimited", "Delegate tasks to third-party coding agents like Claude by Anthropic and OpenAI Codex"],
  zapier: ["Tasks per month", "Unlimited Zaps", "Premium apps", "Custom logic with paths and filters"],
  make: ["Operations per month", "Active scenarios", "Minimum interval", "Access to premium apps and advanced automation features"],
  airtable: ["50,000 records per base", "20GB attachments per base", "50,000 automation runs", "Advanced calendar features"],
  deepl: ["Unlimited text translation", "Maximum data security", "Translate whole files", "Glossary support"],
  lokalise: ["Translation management", "Projects and team seats", "Automations and integrations", "AI translation usage"],
  notion: ["Unlimited blocks for teams", "Unlimited file uploads", "Page history", "Guest collaboration"],
  jasper: ["Unlimited brand voices", "Campaigns and content workflows", "Browser extension", "Team collaboration"],
};

const CATEGORY_RULES = [
  {
    name: "音频、音乐与语音",
    en: "Audio, music & voice",
    re: /(audio|song|voice|vocal|music|lyrics|singing|sound|recorder|text_to_speech)/i,
    competitorKeys: ["elevenlabs", "suno", "descript"],
    basis: "同类产品会写清音频分钟、歌曲/语音生成数、商用下载、语音克隆或去水印，而不是只写 Unlimited use。",
    defaultBenefits: ["[N] audio minutes or generations per month", "High-quality MP3/WAV downloads", "Access to premium voices, styles, or instruments", "Commercial use for downloaded audio if supported"],
  },
  {
    name: "图表、图示与视觉规划",
    en: "Charts, diagrams & visual planning",
    re: /(chart|diagram|map|mindmap|whiteboard|geocode|seating|flowchart|gantt)/i,
    competitorKeys: ["miro", "lucidchart", "canva"],
    basis: "同类产品会突出图表/图示数量、数据导入、模板、协作、导出格式和可编辑性。",
    defaultBenefits: ["[N] diagrams, maps, or charts per month", "Import data or prompts and edit the generated structure", "Export PNG, PDF, SVG, or shareable links", "Premium templates, icons, and collaboration options"],
  },
  {
    name: "文档、OCR 与格式转换",
    en: "Document, OCR & conversion",
    re: /(pdf|doc|document|markdown|word|ocr|copy_text|scanned|page_marker|converter|convert|table|passport|id_card|statement|youtube_transcript|image_description)/i,
    competitorKeys: ["adobe_acrobat", "smallpdf", "ilovepdf"],
    basis: "同类产品会明确页数、文件大小、OCR/表格提取、批量处理、格式保留和下载格式。",
    defaultBenefits: ["[N] files or pages per month", "OCR, table, and layout extraction where supported", "Batch processing and larger file uploads", "Export to PDF, DOCX, Markdown, CSV, or TXT"],
  },
  {
    name: "教育与测评",
    en: "Education & assessment",
    re: /(essay|grammar|homework|latex|leetcode|lesson|math|rubric|study|citation|exam|proctor|plagiarism|teach|worksheet|quiz|flashcard|grader)/i,
    competitorKeys: ["quizlet", "grammarly", "turnitin"],
    basis: "同类产品会写清题目/测验数量、批改额度、答案解析、报告导出、班级/学生使用场景。",
    defaultBenefits: ["[N] quizzes, worksheets, or checks per month", "Detailed answer explanations and grading feedback", "Export reports, answer keys, or classroom materials", "Priority generation for teachers and students"],
  },
  {
    name: "游戏、谜题与活动",
    en: "Games, puzzles & activities",
    re: /(game|puzzle|crossword|maze|sudoku|scrabble|bingo|jeopardy|jigsaw|kenken|dot_to_dot|connections|codewords|word_connect|word_scramble|word_search)/i,
    competitorKeys: ["canva", "puzzel", "wordwall"],
    basis: "同类产品会写清可生成多少活动、难度/主题控制、答案页、打印导出和课堂分享。",
    defaultBenefits: ["[N] games or puzzle sets per month", "Custom themes, difficulty levels, and answer keys", "Printable PDF and classroom-ready exports", "Save, duplicate, and reuse puzzle templates"],
  },
  {
    name: "Figma、网页与发布交付",
    en: "Figma, web & publishing handoff",
    re: /(figma|wordpress|webpage|site|design_figma|to_design|docs_to_wordpress)/i,
    competitorKeys: ["figma", "webflow", "framer"],
    basis: "同类产品会强调页面数量、可编辑图层、发布/导出目标、协作和版本能力。",
    defaultBenefits: ["[N] page or design conversions per month", "Editable layers and reusable assets", "Export to Figma, HTML, or WordPress where supported", "Version history and priority processing"],
  },
  {
    name: "设计、品牌与印刷物料",
    en: "Design, brand & print collateral",
    re: /(business_card|flyer|font|infographic|mockup|poster|signature|slide|banner|label|certificate|letterhead|logo|packaging|postcard|receipt|invoice|qr_code|stencil|nail|product_photography|text_poster|vision_board|ecards|fancy_text|word_flower|grid_maker|mirror_drawing)/i,
    competitorKeys: ["canva", "adobe_express", "vistacreate"],
    basis: "同类产品会把模板、品牌资产、高清/打印导出、商用素材、无水印和协作写成付费点。",
    defaultBenefits: ["[N] designs or exports per month", "Premium templates, layouts, fonts, and brand assets", "Print-ready PDF, PNG, SVG, or transparent exports", "Commercial use and no-watermark downloads if supported"],
  },
  {
    name: "肖像、头像与身份照",
    en: "Portrait, avatar & identity imagery",
    re: /(age_filter|avatar|baby|bald|beard|couple|fashion|group_photo|hair|headshot|outfit|portrait|travel_photo|face_swap|gender|passport_photo|profile_picture|virtual_clothing|fat_filter)/i,
    competitorKeys: ["headshotpro", "pfpmaker", "canva"],
    basis: "同类产品会明确成片张数、服装/背景/风格选择、高清下载、重做次数和隐私处理。",
    defaultBenefits: ["[N] portrait or avatar generations per month", "Multiple outfits, backgrounds, and style packs", "HD downloads for profile, resume, or social use", "Retakes, saved history, and clear privacy handling"],
  },
  {
    name: "照片编辑与增强",
    en: "Photo editing & enhancement",
    re: /(background|colorize|enhancer|upscaler|eraser|replacer|photo_to|style_transfer|watermark|remove|restoration|recolor|editor_online|image_editor|image_extender|image_combiner|image_splitter|image_text_editor|auto_remove|text_behind_images|pictures_to_paint)/i,
    competitorKeys: ["photoroom", "removebg", "letsenhance"],
    basis: "同类产品会写清处理张数、高清下载、批量处理、文件大小、去水印和照片隐私。",
    defaultBenefits: ["[N] photo edits or restorations per month", "HD downloads without watermark if supported", "Batch processing and larger image uploads", "Saved edit history and clear file privacy handling"],
  },
  {
    name: "视频、GIF 与动态内容",
    en: "Video, GIF & motion",
    re: /(video|gif|motion|lip_sync|talking|thumbnail|flipbook|faceless|short_video|slides_to_video|dance)/i,
    competitorKeys: ["runway", "descript", "canva"],
    basis: "同类产品会写清视频分钟、分辨率、渲染速度、无水印、字幕/音频能力和导出格式。",
    defaultBenefits: ["[N] video exports or [N] minutes per month", "HD exports without watermark if supported", "Faster rendering and priority queue", "Export MP4, GIF, thumbnails, subtitles, or social formats"],
  },
  {
    name: "图像生成与视觉素材",
    en: "Image generation & graphic assets",
    re: /(image_generator|art_generator|illustration|meme|sticker|tattoo|vector|wallpaper|icon|sketch_to_image|3d_text|character|emoji|doll|action_figure|human_generator|anytext|collage|coloring|deepseek_ai_image)/i,
    competitorKeys: ["midjourney", "canva", "freepik"],
    basis: "同类产品会强调生成额度、模型/风格、高清下载、无水印、商用授权和素材格式。",
    defaultBenefits: ["[N] image generations per month", "Access to premium styles, models, and prompt controls", "HD downloads with transparent PNG or SVG where supported", "Commercial use and no-watermark exports if supported"],
  },
  {
    name: "翻译与本地化",
    en: "Translation & localization",
    re: /(translator|translation|subtitle|translate|localization)/i,
    competitorKeys: ["deepl", "lokalise", "descript"],
    basis: "同类产品会写清字符数、文件/视频分钟、语言数量、术语表、格式保留和团队协作。",
    defaultBenefits: ["[N] characters, files, or media minutes per month", "Translate across supported languages with preserved formatting", "Glossary or terminology support where available", "Export subtitles, documents, or localized text"],
  },
  {
    name: "检测、隐私与安全",
    en: "Trust, detection, privacy & security",
    re: /(detector|exif|osint|protect|password|tracker|privacy|security|tweet_delete)/i,
    competitorKeys: ["grammarly", "turnitin", "smallpdf"],
    basis: "同类产品会写清扫描次数、报告导出、批量检查、准确性边界、隐私控制和处理记录。",
    defaultBenefits: ["[N] scans or reports per month", "Detailed downloadable reports", "Batch checks and saved history", "Clear privacy controls and priority support"],
  },
  {
    name: "写作、笔记与内容生成",
    en: "Writing, notes & content generation",
    re: /(writer|notes|story|content|lorem|recipe|letter|email|resume|text_humanizer|faceless|blog|copywriting)/i,
    competitorKeys: ["grammarly", "notion", "jasper"],
    basis: "同类产品会写清生成篇数/字数、模板、语气风格、历史记录、导出和品牌语调。",
    defaultBenefits: ["[N] documents or words per month", "Premium templates and tone controls", "Save history and continue previous drafts", "Export to DOCX, PDF, email, or CMS where supported"],
  },
  {
    name: "AI 对话、代码与知识助手",
    en: "AI/chat, code & knowledge assistants",
    re: /(answer|chatgpt|gpt|knowledge|ai_code_generator|code_generator|deepseek|ai_leetcode|chatbot|assistant)/i,
    competitorKeys: ["chatgpt", "cursor", "github_copilot"],
    basis: "同类产品会把消息/请求额度、模型访问、上下文长度、文件能力、历史记录和优先响应写清楚。",
    defaultBenefits: ["[N] AI requests or messages per month", "Access to advanced models or coding modes", "Longer context, file input, or saved history", "Priority responses during peak usage"],
  },
  {
    name: "工作流自动化与连接器",
    en: "Workflow automation & connectors",
    re: /(airtable|calendar|gmail|form|notion|sheets|hubspot|booking|drive|automation|notifications|mapper|sync|api_request|request_to_api|slides_to_sheets|calendar_to_sheets)/i,
    competitorKeys: ["zapier", "make", "airtable"],
    basis: "同类产品会把任务运行数、连接账号、同步频率、记录/行数、错误日志和高级自动化写成付费差异。",
    defaultBenefits: ["[N] automated runs or synced records per month", "Connect multiple accounts or workspaces", "Faster sync frequency and retry logs", "Advanced mapping, filters, and priority support"],
  },
];

const FALLBACK_CATEGORY = {
  name: "通用 AI 工具",
  en: "General AI utility",
  competitorKeys: ["canva", "chatgpt"],
  basis: "至少要把生成额度、导出格式、处理速度、商用/无水印和支持范围写成用户能理解的付费收益。",
  defaultBenefits: ["[N] generations or exports per month", "Access to all core features and premium styles", "Faster processing and saved history", "Commercial use or no-watermark output if supported"],
};

const SPECIAL_PRICING_ENTRIES = [
  {
    key: "convert",
    label: "convert",
    url: "https://convert.livepolls.app/pricing",
    oldUrl: "https://www.livepolls.app/convert/pricing",
    action: "作为 convert 产品行继续看本报告中的权益问题与修复方案；页面数据审计里仍需看单位、FAQ、付费表达问题。",
  },
  {
    key: "recorder",
    label: "recorder",
    url: "https://recorder.livepolls.app/pricing",
    oldUrl: "https://www.livepolls.app/recorder/pricing",
    action: "作为 recorder 产品行继续看本报告中的权益问题与修复方案；页面数据审计里仍需看单位、FAQ、付费表达问题。",
  },
  {
    key: "translate",
    label: "translate",
    url: "https://translate.livepolls.app/pricing",
    oldUrl: "https://www.livepolls.app/translate/pricing",
    action: "如果未进入权益问题行，仍需看页面数据审计里的翻译结构、单位、英文残留、FAQ 和付费表达问题。",
  },
  {
    key: "imgkits",
    label: "imgkits root pricing",
    url: "https://www.imgkits.com/pricing",
    standalone: true,
    action: "作为独立总 pricing 页单独审，不要把它的 plans API 当成具体 LivePolls app 的套餐来源。",
  },
  {
    key: "livepolls",
    label: "livepolls root pricing",
    url: "https://www.livepolls.app/pricing",
    standalone: true,
    action: "作为 Live Polls Maker 总 pricing 页单独审；根 /api/order/plans 会返回 poll-maker，不可用于其他 app。",
  },
];

const PRODUCT_RULES = [
  {
    re: /3d_model|interior_design/i,
    focus: "3D or interior design outputs",
    benefits: ["[N] design generations per month", "Premium styles, rooms, materials, or model options", "HD image or model exports where supported", "Commercial use for design previews if supported"],
  },
  {
    re: /fake_screen|screenshot/i,
    focus: "screen mockups",
    benefits: ["[N] mockup generations per month", "All supported app/social templates", "Editable text, avatar, time, and layout fields", "HD exports without watermark if supported"],
  },
  {
    re: /ip_geolocation|geolocation/i,
    focus: "IP lookup reports",
    benefits: ["[N] IP lookups per month", "Compare multiple geolocation providers", "Export city, region, country, latitude, and longitude results", "Batch lookup and saved history if supported"],
  },
  {
    re: /page_monitor/i,
    focus: "page monitoring checks",
    benefits: ["[N] monitored pages or checks per month", "Custom refresh intervals and change alerts", "Email or notification delivery where supported", "Monitoring history and priority checks"],
  },
  {
    re: /poll/i,
    focus: "polls and responses",
    benefits: ["[N] polls or responses per month", "Custom themes, answer options, and result views", "Shareable links and embed options", "Export response data or reports where supported"],
  },
  {
    re: /tier_list/i,
    focus: "tier lists",
    benefits: ["[N] tier lists per month", "Custom tiers, labels, images, and templates", "HD image export and shareable links", "Save, duplicate, and edit previous lists"],
  },
  {
    re: /tweet_delete/i,
    focus: "bulk tweet deletion jobs",
    benefits: ["[N] deletion jobs or scanned posts per month", "Advanced filters by keyword, date, likes, replies, or media", "Scheduled automatic cleanup where supported", "Deletion history and safer preview before running"],
  },
  {
    re: /unblur/i,
    focus: "unblurred images",
    benefits: ["[N] image unblur jobs per month", "HD restored image downloads", "Batch processing and larger image uploads", "Saved versions and clear file privacy handling"],
  },
  {
    re: /trans_monkey|transcribe_speech|transcription/i,
    focus: "transcription or translation outputs",
    benefits: ["[N] audio or video minutes per month", "Speech-to-text, subtitles, or translated transcript output", "Export TXT, SRT, VTT, or document formats where supported", "Speaker labels, timestamps, and saved history if supported"],
  },
  {
    re: /3d_text/i,
    focus: "3D text graphics",
    benefits: ["[N] 3D text generations per month", "All 3D styles, materials, fonts, and effects", "HD transparent PNG exports for Canva and social posts", "Commercial use for thumbnails, ads, and designs if supported"],
  },
  {
    re: /colorize/i,
    focus: "colorized photos",
    benefits: ["[N] photo colorizations per month", "HD colorized photo downloads", "Batch colorization for old photo collections", "Saved versions and clear file privacy handling"],
  },
  {
    re: /upscaler|enhancer/i,
    focus: "enhanced images",
    benefits: ["[N] image enhancements per month", "Upscale to the highest supported resolution", "Batch enhancement and larger image uploads", "HD downloads without watermark if supported"],
  },
  {
    re: /background|auto_remove|removebg|eraser|object_replacer|watermark|text_behind_images/i,
    focus: "photo edits",
    benefits: ["[N] AI photo edits per month", "Remove, replace, or clean up objects with higher quality output", "HD downloads without watermark if supported", "Batch processing for product photos and social images"],
  },
  {
    re: /face_swap|headshot|avatar|profile_picture|passport_photo|portrait|outfit|virtual_clothing|hair|beard|bald|baby|age_filter|gender|fashion|travel_photo|group_photo|couple/i,
    focus: "portrait and avatar results",
    benefits: ["[N] portrait or avatar generations per month", "Multiple outfits, backgrounds, and style options", "HD downloads for profile, resume, ID, or social use", "Retakes and saved result history"],
  },
  {
    re: /qr_code|qr code/i,
    focus: "QR code batches",
    benefits: ["[N] QR codes or batch rows per month", "Bulk import from Sheets or CSV", "Download PNG, SVG, or print-ready QR files", "Custom colors, labels, and saved templates"],
  },
  {
    re: /figma|webpage|wordpress|site|to_design|docs_to_wordpress/i,
    focus: "design or page handoff",
    benefits: ["[N] page or design conversions per month", "Editable layers and reusable assets", "Export to Figma, HTML, or WordPress where supported", "Version history and priority processing"],
  },
  {
    re: /map|chart|diagram|mindmap|whiteboard|seating|geocode/i,
    focus: "visual diagrams",
    benefits: ["[N] maps, charts, or diagrams per month", "Editable layouts, styles, labels, and data fields", "Export PNG, PDF, SVG, video, or shareable links where supported", "Premium templates, icons, and collaboration options"],
  },
  {
    re: /ai_code_generator|leetcode|(^|[\s_])code generator/i,
    focus: "AI coding help",
    benefits: ["[N] code generations or explanations per month", "Support for longer prompts and more programming languages", "Step-by-step debugging and optimization suggestions", "Save coding history and reuse previous answers"],
  },
  {
    re: /answer|chatgpt|knowledge|assistant/i,
    focus: "AI answers",
    benefits: ["[N] AI answers or chats per month", "Longer questions and richer explanations", "Access to advanced model responses if supported", "Saved history and priority response speed"],
  },
  {
    re: /invoice|receipt/i,
    focus: "invoice and receipt documents",
    benefits: ["[N] invoices or receipts per month", "Reusable business and tax fields", "PDF download and print-ready layout", "Save client records and document history"],
  },
  {
    re: /business_card|letterhead|signature|email_signature/i,
    focus: "brand identity assets",
    benefits: ["[N] brand asset designs per month", "Premium layouts, fonts, and brand presets", "Print-ready PDF and transparent PNG exports", "Commercial use for business materials if supported"],
  },
  {
    re: /logo/i,
    focus: "logo designs",
    benefits: ["[N] logo generations per month", "All logo styles, fonts, and color variations", "Transparent PNG, SVG, and high-resolution exports", "Commercial usage rights if supported"],
  },
  {
    re: /slide|presentation/i,
    focus: "presentation decks",
    benefits: ["[N] slide decks or slides per month", "Premium presentation templates and themes", "Export to PPTX, PDF, or editable slides where supported", "Regenerate outlines, visuals, and speaker notes"],
  },
  {
    re: /poster|flyer|banner|label|certificate|postcard|packaging|mockup|stencil|nail|product_photography|text_poster|vision_board|ecards/i,
    focus: "design materials",
    benefits: ["[N] design exports per month", "Premium templates, fonts, mockups, and layout styles", "Print-ready PDF, PNG, or transparent exports", "Commercial use and no-watermark downloads if supported"],
  },
  {
    re: /pdf|ocr|markdown|document|word|copy_text|youtube_transcript|scanned|page_marker|table|converter|convert/i,
    focus: "documents and extracted text",
    benefits: ["[N] files or pages per month", "OCR, transcript, or table extraction where supported", "Larger uploads and batch processing", "Export to Markdown, DOCX, PDF, CSV, or TXT"],
  },
  {
    re: /calendar_to_sheets|slides_to_sheets|gmail|sheets|airtable|hubspot|notion|booking|form|automation|mapper|sync|notifications|api_request|request_to_api/i,
    focus: "automation runs",
    benefits: ["[N] automation runs or synced records per month", "Connect multiple accounts, calendars, forms, or sheets", "Custom field mapping, filters, and retry logs", "Faster sync frequency and priority support"],
  },
  {
    re: /video|gif|lip_sync|talking|thumbnail|flipbook|short_video|slides_to_video|faceless|dance/i,
    focus: "video outputs",
    benefits: ["[N] video exports or [N] minutes per month", "HD exports without watermark if supported", "Faster rendering and priority queue", "Download MP4, GIF, subtitles, thumbnails, or social formats"],
  },
  {
    re: /song|lyrics|voice|vocal|audio|music|sound|text_to_speech/i,
    focus: "audio outputs",
    benefits: ["[N] audio generations or minutes per month", "Premium voices, vocal styles, or music options", "High-quality MP3/WAV downloads", "Commercial use for downloaded audio if supported"],
  },
  {
    re: /quiz|worksheet|lesson|essay|grammar|homework|math|rubric|study|citation|exam|proctor|plagiarism|teach|grader/i,
    focus: "education materials",
    benefits: ["[N] worksheets, quizzes, checks, or grading runs per month", "Detailed answer explanations and feedback", "Export reports, answer keys, or classroom materials", "Save classes, rubrics, or student-ready versions if supported"],
  },
  {
    re: /game|puzzle|crossword|maze|sudoku|scrabble|bingo|jeopardy|jigsaw|kenken|connections|codewords|word_connect|word_scramble|word_search/i,
    focus: "games and puzzles",
    benefits: ["[N] games or puzzle sets per month", "Custom themes, difficulty levels, and answer keys", "Printable PDF and shareable activity links", "Save, duplicate, and reuse classroom templates"],
  },
  {
    re: /translator|translation|subtitle|translate/i,
    focus: "translations",
    benefits: ["[N] characters, files, or media minutes per month", "Support for all listed languages and subtitle formats", "Preserve formatting, timestamps, or terminology where supported", "Export localized documents, text, or subtitles"],
  },
  {
    re: /detector|exif|osint|protect|password|tracker|privacy|security/i,
    focus: "checks and reports",
    benefits: ["[N] scans or reports per month", "Detailed downloadable results", "Batch checks and saved history", "Clear privacy controls and priority support"],
  },
  {
    re: /writer|story|content|lorem|recipe|letter|email|resume|notes|text_humanizer/i,
    focus: "written content",
    benefits: ["[N] documents, emails, or words per month", "Premium templates, tone, and rewrite controls", "Save draft history and continue previous work", "Export to DOCX, PDF, email, or CMS where supported"],
  },
  {
    re: /image_generator|art_generator|illustration|meme|sticker|tattoo|vector|wallpaper|icon|sketch_to_image|character|emoji|doll|action_figure|collage|anytext|deepseek_ai_image|human_generator/i,
    focus: "AI image assets",
    benefits: ["[N] image generations per month", "Access to premium models, styles, and prompt controls", "HD downloads with transparent PNG or SVG where supported", "Commercial use and no-watermark exports if supported"],
  },
];

function htmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function attrEscape(value) {
  return htmlEscape(value).replace(/`/g, "&#96;");
}

function decodeEntities(value) {
  return value.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'");
}

function normalizeText(value) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function lower(value) {
  return normalizeText(value).toLowerCase();
}

function uniq(values) {
  return [...new Set(values.map(normalizeText).filter(Boolean))];
}

function truncate(value, max = 220) {
  const text = normalizeText(value);
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

function slug(value) {
  return lower(value).replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-|-$/g, "") || "section";
}

function parseAuditData(html) {
  const match = html.match(/<script id="audit-data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("audit-data script not found");
  return JSON.parse(decodeEntities(match[1]));
}

function translationData(row, lang = "en") {
  return row.languages?.[lang]?.data || null;
}

function featuresFromTranslation(data) {
  const out = [];
  for (const key of ["monthPlans", "yearPlans", "lifetimePlans"]) {
    if (Array.isArray(data?.[key]?.features)) out.push(...data[key].features);
  }
  if (Array.isArray(data?.free_features)) out.push(...data.free_features);
  return out.map(normalizeText).filter(Boolean);
}

function featuresFromPlans(planData) {
  const plans = [...(planData?.plans || []), ...(planData?.team_plans || [])];
  const out = [];
  for (const plan of plans) {
    if (Array.isArray(plan?.features)) {
      out.push(...plan.features.map((feature) => typeof feature === "string" ? feature : feature?.value));
    }
  }
  return out.map(normalizeText).filter(Boolean);
}

function currentBenefits(row) {
  return uniq([...featuresFromPlans(row.planData), ...featuresFromTranslation(translationData(row, "en"))]);
}

function categoryFor(row) {
  const haystack = `${row.appKey} ${row.appConfig?.name || ""}`;
  return CATEGORY_RULES.find((item) => item.re.test(haystack)) || FALLBACK_CATEGORY;
}

function productRuleFor(row, category) {
  const haystack = `${row.appKey} ${row.appConfig?.name || ""}`;
  const match = PRODUCT_RULES.find((item) => item.re.test(haystack));
  if (match) return match;
  return {
    focus: readableName(row),
    benefits: category.defaultBenefits || FALLBACK_CATEGORY.defaultBenefits,
  };
}

function readableName(row) {
  return normalizeText(row.appConfig?.name) || row.appKey.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isWeakBenefit(features) {
  if (!features.length) return true;
  const joined = features.join(" / ");
  const normalized = joined.toLowerCase();
  const signalCount = SPECIFIC_SIGNALS.filter((signal) => normalized.includes(signal)).length;
  if (GENERIC_BENEFIT_RE.test(joined)) return true;
  if (FREE_LIMIT_RE.test(joined)) return true;
  if (features.length <= 3) return true;
  return signalCount < 3;
}

function problemParts(features) {
  if (!features.length) {
    return {
      title: "未提取到清晰付费权益",
      bullets: ["用户看不到升级后具体获得什么。", "需要补齐付费卡 features，而不是只依赖套餐名或价格。"],
      current: "无清晰权益文案",
    };
  }

  const joined = features.join(" / ");
  const bullets = [];
  if (GENERIC_BENEFIT_RE.test(joined)) bullets.push("权益过泛：只写 Unlimited use、Save up to 50% 或 No Ads，付费价值不够具体。");
  if (PLAN_META_RE.test(joined)) bullets.push("套餐名、促销、价格或倒计时混进权益区，容易稀释真正的购买理由。");
  if (FREE_LIMIT_RE.test(joined)) bullets.push("免费限制文案混入付费权益，用户可能误以为付费后仍然只能生成 1 次/1 张。");

  const signalCount = SPECIFIC_SIGNALS.filter((signal) => lower(joined).includes(signal)).length;
  if (signalCount < 3) bullets.push("缺少额度、导出质量、商用/无水印、处理速度、历史记录等可感知差异。");

  return {
    title: bullets[0]?.replace(/。$/, "") || "权益表达不够具体",
    bullets: bullets.length ? bullets : ["现有权益没有把产品场景和付费后增量说清楚。"],
    current: truncate(features.slice(0, 10).join(" / "), 260),
  };
}

function recommendation(row, category) {
  const product = productRuleFor(row, category);
  const appName = readableName(row);
  const context = `按 ${appName} 的产品场景重写`;
  const benefits = applyKnownLimits(product.benefits, row);
  return {
    context,
    focus: product.focus,
    benefits,
    fields: ["monthPlans.features", "yearPlans.features", "lifetimePlans.features（如有）"],
  };
}

function knownLimit(row) {
  const configLimit = row.appConfig?.usage_limits?.monthly_usage_limit;
  if (Number.isFinite(configLimit) && configLimit > 0) return Number(configLimit);
  const features = currentBenefits(row).join(" / ");
  const match = features.match(/Monthly limit of\s+(\d+)/i) || features.match(/(\d+)\s+(?:images|videos|audios|generations|credits|minutes)\s+(?:per|\/)\s*month/i);
  return match ? Number(match[1]) : null;
}

function inferredUnit(row, productFocus) {
  const text = `${row.appKey} ${row.appConfig?.name || ""} ${row.appConfig?.desc || ""} ${productFocus}`.toLowerCase();
  if (/video|gif|dance|talking|faceless/.test(text)) return "video exports";
  if (/audio|voice|song|vocal|sound|speech/.test(text)) return "audio generations";
  if (/image|photo|avatar|portrait|headshot|logo|sticker|emoji|3d text|art|wallpaper|icon/.test(text)) return "image generations";
  if (/pdf|doc|ocr|markdown|transcript|file|document/.test(text)) return "files or pages";
  if (/calendar|sheets|airtable|gmail|notion|form|automation|sync|api/.test(text)) return "automation runs or synced records";
  if (/quiz|worksheet|lesson|grader|exam/.test(text)) return "worksheets, checks, or grading runs";
  if (/code|answer|chat/.test(text)) return "AI requests";
  return "uses";
}

function applyKnownLimits(benefits, row) {
  const limit = knownLimit(row);
  if (!limit) return benefits;
  const unit = inferredUnit(row, benefits.join(" "));
  return benefits.map((benefit, index) => {
    if (index !== 0) return benefit;
    return benefit.replace(/\[N\][^,.;]*/i, `${limit} ${unit} per month`);
  });
}

function competitorLinks(category) {
  return category.competitorKeys
    .map((key) => COMPETITORS[key])
    .filter(Boolean)
    .map((item) => `<a href="${attrEscape(item.url)}" target="_blank" rel="noopener">${htmlEscape(item.name)}</a>`)
    .join("、");
}

async function fetchText(url, timeoutSeconds = 18) {
  try {
    const { stdout } = await execFileAsync("curl", ["-L", "-sS", "--max-time", String(timeoutSeconds), url], {
      maxBuffer: 3 * 1024 * 1024,
    });
    const text = normalizeText(stdout);
    const ok = stdout.length > 0 && !/^curl:|^upstream connect error/i.test(text);
    return { ok, text: stdout, error: ok ? "" : text.slice(0, 160) || "empty response" };
  } catch (error) {
    const text = String(error?.stdout || error?.message || error);
    return { ok: false, text: String(error?.stdout || ""), error: normalizeText(text).slice(0, 180) };
  }
}

function evidenceKeywords(category) {
  return uniq([...EVIDENCE_TERMS, ...category.defaultBenefits.join(" ").split(/[^A-Za-z]+/)])
    .map((item) => item.toLowerCase())
    .filter((item) => item.length >= 4);
}

function cleanEvidenceLine(line) {
  return normalizeText(line
    .replace(/!\[[^\]]*]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)]\([^)]+\)/g, "$1")
    .replace(/^#+\s*/, "")
    .replace(/^[-*]\s*/, "")
    .replace(/^\|+|\|+$/g, "")
    .replace(/\s*\|\s*/g, " / ")
    .replace(/\*+/g, ""));
}

function isEvidenceNoise(line) {
  const l = line.toLowerCase();
  if (!line || line.length < 10 || line.length > 170) return true;
  if (/^url source:|^title:|^image \d+:|^skip to|^monthly billing$|^yearly billing$|^monthly$|^yearly$/i.test(line)) return true;
  if (/^(sign in|log in|contact sales|get started|try for free|download|learn more|support center|accessibility|privacy policy)$/i.test(line)) return true;
  if (/^(plans? & pricing|pricing:|compare plans|recommended|individuals|organizations)$/i.test(line)) return true;
  if (/^\$?\d+(\.\d+)?\s*(\/|per|$)/i.test(line) || /^us\$?\d+/i.test(line)) return true;
  if (/^(monthly|annual|yearly)\s+(annual|save|\d|$)/i.test(line)) return true;
  if (line.includes("http://") || line.includes("https://")) return true;
  if (l.includes("cookie") || l.includes("terms of service")) return true;
  return false;
}

function evidenceScore(line, keywords) {
  const l = line.toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    if (l.includes(keyword)) score += 1;
  }
  if (/\d/.test(line) && /(credit|minute|hour|page|file|template|storage|gb|tb|character|generation|export|download|seat|use|images?|videos?)/i.test(line)) score += 5;
  if (/(commercial|watermark|priority|support|storage|templates?|exports?|downloads?|credits?|minutes?|characters?|pages?|files?|brand|batch|resolution|models?|styles?|collaboration)/i.test(line)) score += 4;
  if (/(unlimited|premium|advanced|high-quality|high resolution|hd|4k|api|history|security|sso|admin)/i.test(line)) score += 2;
  if (/(save \d+%|free trial|per month|per year|billed)/i.test(line)) score -= 2;
  return score;
}

function extractEvidenceBullets(text, category) {
  const keywords = evidenceKeywords(category);
  const seen = new Set();
  const candidates = text
    .split(/\r?\n/)
    .map(cleanEvidenceLine)
    .filter((line) => !isEvidenceNoise(line))
    .map((line) => ({ line, score: evidenceScore(line, keywords) }))
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score);

  const picked = [];
  for (const { line } of candidates) {
    const l = line.toLowerCase();
    if (seen.has(l)) continue;
    seen.add(l);
    picked.push(line);
    if (picked.length >= 5) break;
  }
  return picked;
}

async function collectCompetitorEvidence(categories) {
  const keys = uniq(categories.flatMap((category) => category.competitorKeys)).filter((key) => COMPETITORS[key]);
  const out = {};
  let index = 0;
  for (const key of keys) {
    index += 1;
    const competitor = COMPETITORS[key];
    console.error(`[competitor ${index}/${keys.length}] ${competitor.name}`);
    const fetched = await fetchText(competitor.reader);
    out[key] = {
      ...competitor,
      ok: fetched.ok,
      error: fetched.error,
      text: fetched.text,
    };
  }
  return out;
}

function evidenceForCategory(category, competitorData) {
  return category.competitorKeys
    .map((key) => {
      const item = competitorData[key];
      if (!item) return null;
      const bullets = item.ok ? extractEvidenceBullets(item.text, category) : [];
      if (!bullets.length && FALLBACK_EVIDENCE[key]) bullets.push(...FALLBACK_EVIDENCE[key]);
      if (!bullets.length) return null;
      return {
        name: item.name,
        url: item.url,
        ok: item.ok,
        error: item.error,
        bullets,
      };
    })
    .filter(Boolean);
}

function evidenceHtml(category, competitorData) {
  const items = evidenceForCategory(category, competitorData);
  if (!items.length) return "";
  return `<details class="evidence" open>
    <summary>同类订阅页权益文案依据</summary>
    <div class="evidence-grid">${items.map((item) => `<div class="evidence-card">
      <b><a href="${attrEscape(item.url)}" target="_blank" rel="noopener">${htmlEscape(item.name)}</a></b>
      <ul>${item.bullets.map((bullet) => `<li>${htmlEscape(bullet)}</li>`).join("")}</ul>
    </div>`).join("")}</div>
  </details>`;
}

function problemHtml(features) {
  const problem = problemParts(features);
  return `<strong>${htmlEscape(problem.title)}</strong>
    <ul>${problem.bullets.map((item) => `<li>${htmlEscape(item)}</li>`).join("")}</ul>
    <div class="current"><b>当前：</b>${htmlEscape(problem.current)}</div>`;
}

function recommendationHtml(item) {
  const fix = recommendation(item.row, item.category);
  return `<div><b>修复动作：</b>${htmlEscape(fix.context)}，把权益写成围绕 <b>${htmlEscape(fix.focus)}</b> 的具体获得物；数字用真实额度替换 [N]。</div>
    <div class="copy-title">建议权益文案方向：</div>
    <ul>${fix.benefits.map((benefit) => `<li>${htmlEscape(benefit)}</li>`).join("")}</ul>
    <div class="fields"><b>建议改字段：</b>${fix.fields.map(htmlEscape).join(" / ")}</div>`;
}

function rowHtml(item) {
  return `<tr data-app="${attrEscape(item.row.appKey)}">
    <td><a href="${attrEscape(item.row.pricingUrl || `https://www.livepolls.app/${item.row.appKey}/pricing`)}" target="_blank" rel="noopener">${htmlEscape(item.row.appKey)}</a></td>
    <td>${problemHtml(item.features)}</td>
    <td>${recommendationHtml(item)}</td>
  </tr>`;
}

function categorySection(category, items, competitorData) {
  if (!items.length) return "";
  const id = slug(category.name);
  return `<section id="${attrEscape(id)}" data-section>
    <h2>${htmlEscape(category.name)} <span>${htmlEscape(category.en)} · ${items.length}</span></h2>
    <p class="basis"><b>同类参考：</b>${competitorLinks(category)}。${htmlEscape(category.basis)}</p>
    ${evidenceHtml(category, competitorData)}
    <div class="table-wrap">
      <table>
        <thead><tr><th>网址</th><th>相应问题</th><th>修复方案</th></tr></thead>
        <tbody>${items.map(rowHtml).join("\n")}</tbody>
      </table>
    </div>
  </section>`;
}

function specialPricingSection(data) {
  const rows = SPECIAL_PRICING_ENTRIES.map((entry) => {
    const row = data.appRows.find((item) => item.appKey === entry.key);
    const status = row
      ? [
        `pricing ${row.pricingOk ? "OK" : `HTTP ${row.pricingStatus || "NA"}`}`,
        `plans API ${row.planOk ? "OK" : `HTTP ${row.planStatus || "NA"}`}`,
        row.planData?.channel ? `channel = ${row.planData.channel}` : "",
        entry.oldUrl ? `已替换旧链接 ${entry.oldUrl}` : "",
      ].filter(Boolean).join("；")
      : "独立总 pricing 入口；不是 255 个 app key 中的单产品行。";
    return `<tr data-app="${attrEscape(entry.key)}">
      <td><a href="${attrEscape(entry.url)}" target="_blank" rel="noopener">${htmlEscape(entry.label)}</a></td>
      <td>${htmlEscape(status)}</td>
      <td>${htmlEscape(entry.action)}</td>
    </tr>`;
  }).join("\n");

  return `<section id="特殊-pricing-入口" data-section>
    <h2>特殊 pricing 入口 <span>Special pricing URLs · ${SPECIAL_PRICING_ENTRIES.length}</span></h2>
    <p class="basis"><b>本轮处理：</b>convert、recorder、translate 按特殊域名进入 255 个产品采集；imgkits 和 livepolls 根 pricing 是独立总入口，只记录入口边界，不混入 255 个 app key 统计。</p>
    <div class="table-wrap">
      <table>
        <thead><tr><th>入口</th><th>采集状态</th><th>处理方式</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </section>`;
}

function renderHtml({ data, grouped, generatedAt, competitorData }) {
  const orderedCategories = [...CATEGORY_RULES, FALLBACK_CATEGORY].filter((category) => grouped.has(category.name));
  const sections = orderedCategories.map((category) => ({
    category,
    items: grouped.get(category.name).sort((a, b) => a.row.appKey.localeCompare(b.row.appKey)),
  }));
  const issueCount = sections.reduce((sum, section) => sum + section.items.length, 0);
  const nav = sections.map(({ category, items }) => `<a href="#${attrEscape(slug(category.name))}">${htmlEscape(category.name)} <b>${items.length}</b></a>`).join("");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Livepolls 订阅页权益文案修复清单</title>
  <style>
    :root{--bg:#fbfcfe;--text:#111827;--muted:#5f6b7a;--line:#d7dce5;--soft:#f2f5f9;--blue:#174ea6;--warn:#8a4b00;--warn-bg:#fff7e6}
    *{box-sizing:border-box}
    body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-size:14px}
    header{border-bottom:1px solid var(--line);background:#fff}
    .wrap{max-width:1500px;margin:0 auto;padding:22px}
    h1{margin:0 0 8px;font-size:26px;letter-spacing:0}
    h2{margin:34px 0 10px;font-size:21px;letter-spacing:0}
    h2 span{font-size:13px;color:var(--muted);font-weight:500}
    a{color:var(--blue);text-decoration:none}
    a:hover{text-decoration:underline}
    p,li{line-height:1.55}
    .meta{color:var(--muted);line-height:1.5}
    .toolbar{position:sticky;top:0;z-index:5;border-bottom:1px solid var(--line);background:rgba(251,252,254,.96);backdrop-filter:blur(8px)}
    .toolbar-inner{max-width:1500px;margin:0 auto;padding:12px 22px}
    .search{width:100%;max-width:520px;border:1px solid var(--line);border-radius:6px;padding:9px 11px;font-size:14px;background:#fff}
    .nav{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}
    .nav a{display:inline-flex;gap:6px;align-items:center;padding:6px 9px;border:1px solid var(--line);border-radius:6px;background:#fff;font-size:13px}
    .summary{display:flex;flex-wrap:wrap;gap:14px;margin-top:12px;color:var(--muted)}
    .summary b{color:var(--text)}
    .principles{margin:18px 0 4px;padding:13px 15px;border:1px solid var(--line);background:#fff;border-radius:8px}
    .principles ul{margin:8px 0 0;padding-left:20px}
    .basis{margin:0 0 10px;padding:10px 12px;border:1px solid #eed9aa;background:var(--warn-bg);border-radius:8px;color:#4f3420}
    .evidence{margin:0 0 12px;padding:10px 12px;border:1px solid var(--line);background:#fff;border-radius:8px}
    .evidence summary{cursor:pointer;font-weight:700;color:#344054}
    .evidence-grid{display:grid;grid-template-columns:repeat(3,minmax(220px,1fr));gap:10px;margin-top:10px}
    .evidence-card{border:1px solid var(--line);background:#f9fafb;border-radius:8px;padding:10px}
    .evidence-card ul{margin:7px 0 0;padding-left:18px}
    .table-wrap{border:1px solid var(--line);border-radius:8px;overflow:auto;background:#fff}
    table{width:100%;border-collapse:collapse;min-width:1100px}
    th,td{border-bottom:1px solid var(--line);padding:11px 12px;text-align:left;vertical-align:top;font-size:13px;line-height:1.55}
    th{background:var(--soft);font-weight:700;color:#344054;white-space:nowrap}
    td:first-child{width:225px;font-weight:700}
    td:nth-child(2){width:36%}
    ul{margin:6px 0 0;padding-left:18px}
    .current{margin-top:7px;padding:8px 9px;background:#f8fafc;border-left:3px solid var(--line);color:#475467}
    .copy-title{margin-top:8px;font-weight:700}
    .fields{margin-top:8px;color:var(--muted)}
    .hidden{display:none}
    @media(max-width:900px){.wrap,.toolbar-inner{padding:14px}.evidence-grid{grid-template-columns:1fr}table{min-width:900px}h1{font-size:22px}}
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <h1>Livepolls 订阅页权益文案修复清单</h1>
      <div class="meta">输出给 AI 辅助修改使用：按产品分类，直接点开 pricing 链接，对照“相应问题”和“修复方案”改付费卡权益。生成时间：${htmlEscape(generatedAt)}</div>
      <div class="summary">
        <span>采集产品：<b>${htmlEscape(data.appRows.length)}</b></span>
        <span>需修复权益文案：<b>${htmlEscape(issueCount)}</b></span>
        <span>分类：<b>${htmlEscape(sections.length)}</b></span>
        <span>数据来源：<b>页面配置 + 套餐/英文权益字段</b></span>
      </div>
    </div>
  </header>
  <div class="toolbar">
    <div class="toolbar-inner">
      <input class="search" id="search" type="search" placeholder="搜索产品 key / 当前问题 / 修复建议">
      <nav class="nav">${nav}</nav>
    </div>
  </div>
  <main class="wrap">
    <div class="principles">
      <b>统一修改原则</b>
      <ul>
        <li>不要把 <b>Unlimited use</b>、折扣、价格、倒计时当作主要权益；这些不能说明用户付费后具体获得什么。</li>
        <li>每个付费卡至少写 3-5 条具体权益：额度、导出质量、格式、处理速度、历史记录、模板/风格、商用/无水印等。</li>
        <li>凡是出现 “Can only generate 1 image / Can only use 1 time” 这类免费限制，要移出付费权益区，避免用户误读。</li>
        <li>下面的 [N]、商用、无水印、隐私、导出格式等，需要按产品真实能力确认后填入，不要写不存在的能力。</li>
      </ul>
    </div>
    ${specialPricingSection(data)}
    ${sections.map((section) => categorySection(section.category, section.items, competitorData)).join("\n")}
  </main>
  <script>
    const input = document.getElementById("search");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      document.querySelectorAll("tbody tr").forEach((row) => {
        row.classList.toggle("hidden", q && !row.innerText.toLowerCase().includes(q));
      });
      document.querySelectorAll("[data-section]").forEach((section) => {
        const visible = [...section.querySelectorAll("tbody tr")].some((row) => !row.classList.contains("hidden"));
        section.classList.toggle("hidden", !visible);
      });
    });
  </script>
</body>
</html>`;
}

async function main() {
  const auditHtml = await readFile(AUDIT_HTML, "utf8");
  const data = parseAuditData(auditHtml);
  const rows = data.appRows
    .map((row) => {
      const category = categoryFor(row);
      const features = currentBenefits(row);
      return { row, category, features };
    })
    .filter((item) => isWeakBenefit(item.features));

  const grouped = new Map();
  for (const item of rows) {
    if (!grouped.has(item.category.name)) grouped.set(item.category.name, []);
    grouped.get(item.category.name).push(item);
  }

  const categories = [...CATEGORY_RULES, FALLBACK_CATEGORY].filter((category) => grouped.has(category.name));
  const competitorData = await collectCompetitorEvidence(categories);
  const html = renderHtml({ data, grouped, competitorData, generatedAt: new Date().toISOString() });
  await writeFile(OUTPUT_HTML, html, "utf8");
  console.log(JSON.stringify({
    output: OUTPUT_HTML,
    products: data.appRows.length,
    benefitIssues: rows.length,
    categories: grouped.size,
    competitorPages: Object.keys(competitorData).length,
    competitorOk: Object.values(competitorData).filter((item) => item.ok).length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
