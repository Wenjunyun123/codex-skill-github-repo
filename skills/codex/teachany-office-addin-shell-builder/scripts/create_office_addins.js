#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_TOOLS = [
  ['ai-citation-generator', 'AI Citation Generator', 'Generate citation content directly from Microsoft Office.'],
  ['ai-humanizer', 'AI Humanizer', 'Humanize and improve generated text directly from Microsoft Office.'],
  ['ai-resume-builder', 'AI Resume Builder', 'Draft and improve resume content directly from Microsoft Office.'],
  ['ai-resume-checker', 'AI Resume Checker', 'Review and improve resume content directly from Microsoft Office.'],
  ['ai-scholar', 'AI Scholar', 'Generate and refine academic text directly from Microsoft Office.'],
  ['apa-checker', 'APA Checker', 'Check APA formatting and writing directly from Microsoft Office.'],
  ['grammar-checker', 'Grammar Checker', 'Check and improve writing directly from Microsoft Office.'],
  ['letter-of-recommendation', 'Letter of Recommendation', 'Draft recommendation letters directly from Microsoft Office.'],
  ['math-spiral-review', 'Math Spiral Review', 'Create math review content directly from Microsoft Office.'],
  ['outline-generator', 'Outline Generator', 'Generate structured outlines directly from Microsoft Office.'],
  ['paraphraser', 'Paraphraser', 'Rewrite and paraphrase text directly from Microsoft Office.'],
  ['practice-test-generator', 'Practice Test Generator', 'Create practice test content directly from Microsoft Office.'],
  ['quiz-generator', 'Quiz Generator', 'Create quiz content directly from Microsoft Office.'],
  ['report-card-comment-generator', 'Report Card Comment Generator', 'Draft report card comments directly from Microsoft Office.'],
  ['rubric-generator', 'Rubric Generator', 'Create rubric tables directly from Microsoft Office.'],
  ['sat-math-practice-test', 'SAT Math Practice Test', 'Create SAT math practice content directly from Microsoft Office.'],
  ['teacher-jokes', 'Teacher Jokes', 'Generate classroom-friendly jokes directly from Microsoft Office.'],
  ['text-leveler', 'Text Leveler', 'Adjust text reading level directly from Microsoft Office.'],
  ['text-proofreader', 'Text Proofreader', 'Proofread text directly from Microsoft Office.'],
  ['text-rewriter', 'Text Rewriter', 'Rewrite text directly from Microsoft Office.'],
  ['thank-you-note', 'Thank You Note', 'Draft thank-you notes directly from Microsoft Office.'],
  ['true-or-false', 'True or False', 'Create true-or-false questions directly from Microsoft Office.'],
  ['worksheet-generator', 'Worksheet Generator', 'Create worksheet content directly from Microsoft Office.'],
];

function usage() {
  console.log(`Usage:
  node create_office_addins.js --out <dir> --include-default-workspace
  node create_office_addins.js --out <dir> https://www.teachany.com/tools/grammar-checker paraphraser

Options:
  --out <dir>                    Output directory. Required.
  --shell-url <url>               Public shell URL. Default: https://www.teachany.com/office-shell.html
  --provider <name>               ProviderName in manifests. Default: TeachAny
  --include-default-workspace     Include the 23 TeachAny Workspace-derived tools.
  --tool <slug[:Display Name]>    Add one tool explicitly. Can repeat.
`);
}

function titleFromSlug(slug) {
  return slug.split('-').map((part) => part ? part[0].toUpperCase() + part.slice(1) : part).join(' ')
    .replace(/\bAi\b/g, 'AI').replace(/\bApa\b/g, 'APA').replace(/\bSat\b/g, 'SAT');
}

function slugFromInput(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/tools\/([a-z0-9-]+)/i);
  if (match) return match[1].toLowerCase();
  return trimmed.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
}

function deterministicGuid(slug) {
  const hash = crypto.createHash('md5').update(`teachany-office-${slug}`, 'utf8').digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]));
}

function parseArgs(argv) {
  const opts = {
    out: null,
    shellUrl: 'https://www.teachany.com/office-shell.html',
    provider: 'TeachAny',
    includeDefault: false,
    explicitTools: [],
    positional: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { usage(); process.exit(0); }
    if (arg === '--out') { opts.out = argv[++i]; continue; }
    if (arg === '--shell-url') { opts.shellUrl = argv[++i]; continue; }
    if (arg === '--provider') { opts.provider = argv[++i]; continue; }
    if (arg === '--include-default-workspace') { opts.includeDefault = true; continue; }
    if (arg === '--tool') { opts.explicitTools.push(argv[++i]); continue; }
    opts.positional.push(arg);
  }
  if (!opts.out) throw new Error('Missing required --out <dir>');
  return opts;
}

function collectTools(opts) {
  const map = new Map();
  const add = (slug, name, desc) => {
    if (!slug || ['lesson-plan-generator', 'crossword-puzzle-generator'].includes(slug)) return;
    if (!map.has(slug)) map.set(slug, { slug, name: name || titleFromSlug(slug), desc: desc || `Open ${titleFromSlug(slug)} directly from Microsoft Office.` });
  };
  if (opts.includeDefault) DEFAULT_TOOLS.forEach(([slug, name, desc]) => add(slug, name, desc));
  [...opts.explicitTools, ...opts.positional].forEach((input) => {
    const [rawSlug, rawName] = String(input).split(':');
    const slug = slugFromInput(rawSlug);
    add(slug, rawName || titleFromSlug(slug));
  });
  if (map.size === 0) throw new Error('No tools selected. Pass URLs/slugs or --include-default-workspace.');
  return [...map.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

function officeShellHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TeachAny Office Shell</title>
  <script src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; font-family: Arial, sans-serif; background: #fff; }
    #status { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; color: #333; text-align: center; background: #fff; }
    #status.hidden { display: none; }
    iframe { width: 100%; height: 100%; border: 0; display: block; }
  </style>
</head>
<body>
  <div id="status">Opening TeachAny...</div>
  <iframe id="tool-frame" title="TeachAny Tool" src="about:blank"></iframe>
  <script>
    (function () {
      var status = document.getElementById('status');
      var frame = document.getElementById('tool-frame');
      var params = new URLSearchParams(window.location.search);
      var toolSlug = params.get('toolSlug') || 'grammar-checker';
      var explicitHost = params.get('officeHost');
      var officeHost = 'word';
      function normalizeHost(info) {
        if (explicitHost) return explicitHost;
        if (!info || !info.host) return 'word';
        var host = String(info.host).toLowerCase();
        if (host.indexOf('excel') >= 0 || host.indexOf('workbook') >= 0) return 'excel';
        if (host.indexOf('powerpoint') >= 0 || host.indexOf('presentation') >= 0) return 'powerpoint';
        return 'word';
      }
      function openTool(host) {
        officeHost = host;
        frame.src = 'https://www.teachany.com/tools/' + encodeURIComponent(toolSlug) + '?isOffice=1&office_sh=true&officeHost=' + encodeURIComponent(host);
      }
      function textFromPayload(payload) {
        if (!payload) return '';
        if (payload.contentType === 'table' && Array.isArray(payload.rows)) {
          return payload.rows.map(function (row) { return Array.isArray(row) ? row.join('\\t') : String(row || ''); }).join('\\n');
        }
        return String(payload.markdown || payload.plainText || payload.html || payload.text || '');
      }
      function runOfficeAction(action, payload) {
        if (action !== 'insertToolResult') throw new Error('Unsupported action: ' + action);
        if (officeHost === 'excel') return insertIntoExcel(payload);
        if (officeHost === 'powerpoint') return insertIntoPowerPoint(payload);
        return insertIntoWord(payload);
      }
      function insertIntoWord(payload) {
        var text = textFromPayload(payload);
        return Word.run(function (context) { context.document.getSelection().insertText(text, Word.InsertLocation.replace); return context.sync(); });
      }
      function insertIntoExcel(payload) {
        if (payload && payload.contentType === 'table' && Array.isArray(payload.rows)) {
          return Excel.run(function (context) {
            var selected = context.workbook.getSelectedRange();
            var rows = payload.rows.map(function (row) { return Array.isArray(row) ? row : [String(row || '')]; });
            var width = rows.reduce(function (max, row) { return Math.max(max, row.length); }, 1);
            rows = rows.map(function (row) { while (row.length < width) row.push(''); return row; });
            selected.getResizedRange(rows.length - 1, width - 1).values = rows;
            return context.sync();
          });
        }
        var lines = textFromPayload(payload).split(/\\r?\\n/).map(function (line) { return [line]; });
        if (!lines.length) lines = [['']];
        return Excel.run(function (context) { context.workbook.getSelectedRange().getResizedRange(lines.length - 1, 0).values = lines; return context.sync(); });
      }
      function insertIntoPowerPoint(payload) {
        var text = textFromPayload(payload);
        return PowerPoint.run(function (context) {
          var slide = context.presentation.getSelectedSlides().getItemAt(0);
          slide.shapes.addTextBox(text, { left: 36, top: 36, width: 640, height: 420 });
          return context.sync();
        });
      }
      window.addEventListener('message', function (event) {
        if (event.origin !== 'https://www.teachany.com') return;
        var data = event.data || {};
        var id = data.id || data.requestId || null;
        var action = data.action || (data.type === 'runOfficeAction' ? data.officeAction : null);
        var payload = data.payload || data;
        if (!action && data.type === 'insertToolResult') action = 'insertToolResult';
        if (!action) return;
        runOfficeAction(action, payload).then(function () {
          if (id) frame.contentWindow.postMessage({ id: id, ok: true }, 'https://www.teachany.com');
        }).catch(function (error) {
          var message = error && error.message ? error.message : String(error);
          status.textContent = message;
          status.className = '';
          if (id) frame.contentWindow.postMessage({ id: id, ok: false, error: message }, 'https://www.teachany.com');
        });
      });
      frame.addEventListener('load', function () { window.setTimeout(function () { status.className = 'hidden'; }, 300); });
      if (window.Office && Office.onReady) {
        Office.onReady(function (info) { openTool(normalizeHost(info)); }).catch(function (error) { status.textContent = 'Office initialization failed: ' + (error && error.message ? error.message : String(error)); });
      } else {
        status.textContent = 'Office.js did not load. Check access to appsforoffice.microsoft.com.';
      }
    })();
  </script>
</body>
</html>
`;
}

function manifestXml(tool, opts) {
  const shell = `${opts.shellUrl}?toolSlug=${encodeURIComponent(tool.slug)}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="TaskPaneApp">
  <Id>${deterministicGuid(tool.slug)}</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>${escapeXml(opts.provider)}</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="${escapeXml(tool.name)}"/>
  <Description DefaultValue="${escapeXml(tool.desc)}"/>
  <IconUrl DefaultValue="https://www.teachany.com/favicon.ico"/>
  <HighResolutionIconUrl DefaultValue="https://www.teachany.com/favicon.ico"/>
  <SupportUrl DefaultValue="https://www.teachany.com"/>
  <AppDomains>
    <AppDomain>https://www.teachany.com</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Document"/>
    <Host Name="Workbook"/>
    <Host Name="Presentation"/>
  </Hosts>
  <DefaultSettings>
    <SourceLocation DefaultValue="${escapeXml(shell)}"/>
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
</OfficeApp>
`;
}

function previewHtml(tools) {
  const cards = tools.map((tool) => `<a class="card" href="office-shell.html?toolSlug=${tool.slug}&officeHost=word"><strong>${escapeXml(tool.name)}</strong><span>Preview Word shell</span><code>?toolSlug=${tool.slug}</code></a>`).join('\n');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TeachAny Office Shell Preview Links</title><style>body{margin:0;font-family:"Segoe UI","Microsoft YaHei",sans-serif;background:#f6f0e8;color:#171717}main{max-width:1120px;margin:0 auto;padding:28px}h1{font-size:26px;margin:0 0 8px;letter-spacing:0}p{margin:0 0 20px;color:#625c55}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.card{display:grid;gap:7px;padding:14px;border-radius:8px;border:1px solid rgba(0,0,0,.14);background:#fffaf3;color:inherit;text-decoration:none}.card:hover{border-color:#2c6f78;box-shadow:0 8px 24px rgba(44,111,120,.14)}span{color:#625c55;font-size:13px}code{font-size:12px;word-break:break-all;background:rgba(0,0,0,.07);padding:3px 5px;border-radius:5px}</style></head><body><main><h1>TeachAny Office Shell Preview Links</h1><p>These links are local previews. Production manifests point to the public HTTPS shell URL.</p><div class="grid">${cards}</div></main></body></html>`;
}

function readme(tools, opts) {
  const list = tools.map((tool) => `- ${tool.slug}`).join('\n');
  return `# TeachAny Office Add-ins（三宿主通用壳）

入口模式：manifest 指向统一 HTTPS 壳页面，工具通过 toolSlug 区分。

\`${opts.shellUrl}?toolSlug={toolSlug}\`

## 必须先部署

将 \`office-shell.html\` 部署到：

\`${opts.shellUrl}\`

部署后先打开：

\`${opts.shellUrl}?toolSlug=grammar-checker\`

## 本批工具（共 ${tools.length} 个）

${list}

每个 manifest 都同时声明 Word / Excel / PowerPoint：\`Document\`、\`Workbook\`、\`Presentation\`。

## 测试顺序

1. 先确认线上 shell URL 能在浏览器打开。
2. 在 Word 网页版上传一个 manifest。
3. 再用同一个 manifest 在 Excel / PowerPoint 网页版抽检。
4. 右侧 task pane 应显示 TeachAny 工具页，并带有 \`isOffice=1&office_sh=true&officeHost=...\`。
5. 再抽检其他工具，优先 grammar-checker、worksheet-generator、rubric-generator。
`;
}

function deployDoc(opts) {
  return `# 给前端/部署同事的最小上线说明

部署 \`office-shell.html\` 到：

\`${opts.shellUrl}\`

要求：HTTPS，返回 \`Content-Type: text/html\`，不要设置阻止 Office task pane 的 \`X-Frame-Options: DENY\` 或 \`SAMEORIGIN\`。如果有 CSP，确保 Office 在线页面能加载该 shell，且 shell 能 iframe \`https://www.teachany.com/tools/{toolSlug}\`。

工具页后续通过 \`postMessage\` 调用：

\`\`\`js
window.parent.postMessage({
  id: 'request-id',
  action: 'insertToolResult',
  payload: { contentType: 'markdown', markdown: 'Generated content', plainText: 'Generated content' }
}, 'https://www.teachany.com');
\`\`\`

表格型工具使用 \`payload.contentType = 'table'\` 和 \`rows\`。
`;
}

function validateOutput(outDir, tools) {
  const files = fs.readdirSync(outDir);
  const manifests = files.filter((file) => file.endsWith('-office-manifest.xml'));
  const failures = [];
  if (manifests.length !== tools.length) failures.push(`manifest count ${manifests.length} !== tool count ${tools.length}`);
  for (const tool of tools) {
    const file = path.join(outDir, `${tool.slug}-office-manifest.xml`);
    if (!fs.existsSync(file)) { failures.push(`missing manifest for ${tool.slug}`); continue; }
    const text = fs.readFileSync(file, 'utf8');
    for (const host of ['Document', 'Workbook', 'Presentation']) {
      if (!text.includes(`<Host Name="${host}"/>`)) failures.push(`${tool.slug} missing ${host}`);
    }
    if (!text.includes(`toolSlug=${tool.slug}`)) failures.push(`${tool.slug} missing SourceLocation toolSlug`);
    const bytes = fs.readFileSync(file);
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) failures.push(`${tool.slug} has BOM`);
  }
  const shell = fs.readFileSync(path.join(outDir, 'office-shell.html'), 'utf8');
  for (const token of ['Office.onReady', 'insertToolResult', 'Word.run', 'Excel.run', 'PowerPoint.run']) {
    if (!shell.includes(token)) failures.push(`office-shell.html missing ${token}`);
  }
  return failures;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  opts.shellUrl = opts.shellUrl.replace(/\/+$/, '');
  const tools = collectTools(opts);
  fs.mkdirSync(opts.out, { recursive: true });
  fs.writeFileSync(path.join(opts.out, 'office-shell.html'), officeShellHtml(), 'utf8');
  for (const tool of tools) fs.writeFileSync(path.join(opts.out, `${tool.slug}-office-manifest.xml`), manifestXml(tool, opts), 'utf8');
  fs.writeFileSync(path.join(opts.out, 'preview-links.html'), previewHtml(tools), 'utf8');
  fs.writeFileSync(path.join(opts.out, 'README_ZH.md'), readme(tools, opts), 'utf8');
  fs.writeFileSync(path.join(opts.out, 'DEPLOY_TO_TEACHANY_ZH.md'), deployDoc(opts), 'utf8');
  const failures = validateOutput(opts.out, tools);
  if (failures.length) {
    console.error('Validation failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exit(1);
  }
  console.log(`Generated ${tools.length} Office add-in manifests in ${opts.out}`);
  console.log(`Shell URL: ${opts.shellUrl}?toolSlug={toolSlug}`);
}

try { main(); } catch (error) { console.error(error.message || error); process.exit(1); }