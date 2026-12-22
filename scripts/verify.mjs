#!/usr/bin/env node
/**
 * Static verification for the built Astro site in dist/.
 * Usage: node scripts/verify.mjs [--dist <dir>] [--external] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

const SITE_ORIGIN = 'https://wechsels.github.io';
const SITE_URL = `${SITE_ORIGIN}/`;
const REQUIRED_SECTIONS = ['blog', 'projects', 'archive', 'research', 'garden', 'about'];
const MIN_NODE = [22, 12, 0];
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

function checkNodeVersion() {
  const current = process.versions.node.split('-')[0].split('.').map(Number);
  const ok = (current[0] - MIN_NODE[0] || current[1] - MIN_NODE[1] || current[2] - MIN_NODE[2]) >= 0;
  if (!ok) throw new Error(`需要 Node.js >= ${MIN_NODE.join('.')}，当前为 ${process.versions.node}`);
}

function parseArgs(argv) {
  const opts = { distDir: path.join(PROJECT_ROOT, 'dist'), external: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dist') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('--dist 需要一个目录参数');
      opts.distDir = path.resolve(process.cwd(), value);
    } else if (arg.startsWith('--dist=')) {
      const value = arg.slice('--dist='.length);
      if (!value) throw new Error('--dist 需要一个目录参数');
      opts.distDir = path.resolve(process.cwd(), value);
    } else if (arg === '--external') {
      opts.external = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }
  return opts;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

function safeJoin(root, relPosix) {
  const full = path.resolve(root, relPosix);
  if (!isInside(root, full)) throw new Error(`路径越界: ${relPosix}`);
  return full;
}

function collectFiles(root) {
  const files = new Set();
  const realRoot = fs.realpathSync(root);
  const stack = [''];
  while (stack.length) {
    const relDir = stack.pop();
    const absDir = safeJoin(root, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      const abs = safeJoin(root, rel);
      const real = fs.realpathSync(abs);
      if (!isInside(realRoot, real)) throw new Error(`符号链接指向 dist 之外: ${rel}`);
      if (entry.isDirectory()) stack.push(rel);
      else if (entry.isFile()) files.add(toPosix(rel));
    }
  }
  return files;
}

function publicPathForFile(rel) {
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel;
}

function buildFileIndex(files) {
  const routes = new Map();
  const lowerFiles = new Map();
  for (const rel of files) {
    const lower = rel.toLowerCase();
    if (!lowerFiles.has(lower)) lowerFiles.set(lower, []);
    lowerFiles.get(lower).push(rel);

    const add = (urlPath) => {
      if (!routes.has(urlPath)) routes.set(urlPath, new Set());
      routes.get(urlPath).add(rel);
    };
    add(publicPathForFile(rel));
    if (rel.endsWith('.html') && rel !== 'index.html' && !rel.endsWith('/index.html')) {
      add(publicPathForFile(rel).slice(0, -'.html'.length));
    }
  }
  return { files, routes, lowerFiles };
}

// Returns candidate dist files for a URL pathname (case-sensitive).
function lookupFiles(index, urlPathname) {
  let decoded;
  if (/%2f|%5c/i.test(urlPathname)) return { error: 'URL 路径包含编码后的斜杠或反斜杠' };
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return { error: 'URL 路径包含非法百分号编码' };
  }
  if (/[\\\0-\x1f]/.test(decoded)) return { error: 'URL 路径包含非法字符（反斜杠或控制字符）' };
  const normalized = path.posix.normalize(decoded);
  if (normalized.split('/').includes('..')) return { error: 'URL 路径包含目录穿越' };
  const relCandidates = index.routes.get(normalized);
  if (relCandidates) return { rels: [...relCandidates].sort() };

  // Detect Windows case-insensitive false positives (GitHub Pages is case-sensitive).
  const lower = normalized.replace(/^\/+/, '').toLowerCase();
  const matched = [];
  for (const key of index.lowerFiles.keys()) {
    if (key === lower || (key.endsWith('/index.html') && key.slice(0, -'index.html'.length) === lower.replace(/\/?$/, '/'))) {
      matched.push(...index.lowerFiles.get(key));
    }
  }
  if (matched.length) return { error: `路径大小写与产物不一致（实际文件: ${[...new Set(matched)].join(', ')}）` };
  return { error: '未找到对应静态文件' };
}

// WHATWG-style srcset tokenizer; returns candidate URL strings.
function parseSrcset(input) {
  const urls = [];
  let i = 0;
  const n = input.length;
  while (i < n) {
    while (i < n && (/\s/.test(input[i]) || input[i] === ',')) i++;
    if (i >= n) break;
    let start = i;
    while (i < n && !/\s/.test(input[i])) i++;
    let url = input.slice(start, i);
    if (url.endsWith(',')) {
      urls.push(url.replace(/,+$/, ''));
      while (url.endsWith(',')) url = url.slice(0, -1);
      continue;
    }
    if (url) urls.push(url);
    let inParens = 0;
    while (i < n) {
      const ch = input[i++];
      if (ch === '(') inParens++;
      else if (ch === ')' && inParens > 0) inParens--;
      else if (ch === ',' && inParens === 0) break;
    }
  }
  return urls;
}

function decodeXmlEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, entity) => {
    if (entity === 'amp') return '&';
    if (entity === 'lt') return '<';
    if (entity === 'gt') return '>';
    if (entity === 'quot') return '"';
    if (entity === 'apos') return "'";
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    try {
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    } catch {
      return m;
    }
  });
}

// Minimal XML parser for sitemap / RSS (no external deps, no DTD expansion).
function parseXml(xml) {
  const clean = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE(?:[^>\[]|\[[\s\S]*?\])*?>/gi, '');
  const root = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const tokenRe = /<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^>\s]+)\s*>|<([^\s/>]+)((?:\s+[^<>]*?)?)\s*(\/?)>/g;
  let last = 0;
  let match;
  while ((match = tokenRe.exec(clean))) {
    stack.at(-1).text += decodeXmlEntities(clean.slice(last, match.index));
    last = tokenRe.lastIndex;
    if (match[1] !== undefined) {
      stack.at(-1).text += match[1];
    } else if (match[2]) {
      const closeName = match[2];
      const openIdx = stack.map((n) => n.tag).lastIndexOf(closeName);
      if (openIdx <= 0) throw new Error(`XML 闭合标签不匹配: </${closeName}>`);
      stack.length = openIdx;
    } else {
      const tag = match[3];
      const attrs = {};
      const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am;
      while ((am = attrRe.exec(match[4] || ''))) attrs[am[1]] = decodeXmlEntities(am[2] ?? am[3] ?? '');
      const node = { tag, attrs, children: [], text: '' };
      stack.at(-1).children.push(node);
      if (!match[5]) stack.push(node);
    }
  }
  stack[0].text += decodeXmlEntities(clean.slice(last));
  if (stack.length !== 1) throw new Error(`XML 标签未闭合: <${stack.at(-1).tag}>`);
  return root;
}

const localName = (tag) => tag.split(':').pop().toLowerCase();
const childElements = (node) => node.children.filter((c) => c.tag !== '#text');
const childrenNamed = (node, name) => childElements(node).filter((c) => localName(c.tag) === name);
const firstChildNamed = (node, name) => childrenNamed(node, name)[0];
const xmlText = (node) => (node ? node.text + node.children.map(xmlText).join('') : '').trim();
const htmlText = (node) => {
  if (!node) return '';
  let out = node.nodeName === '#text' ? (node.value || '') : '';
  for (const c of node.childNodes || []) out += htmlText(c);
  return out;
};

const SKIP_SCHEMES = /^(?:mailto|tel|sms|callto|javascript|data|blob|about|mailto|geo|magnet|webcal|xmpp):/i;
const SRC_ATTRS = [
  'src', 'poster', 'data', 'action', 'formaction', 'cite',
  'href', 'xlink:href', 'manifest', 'background',
];

function walkDom(node, fn, insideTemplate = false) {
  const tag = node.tagName || '';
  const inTemplate = insideTemplate || tag === 'template';
  fn(node, inTemplate);
  for (const child of node.childNodes || []) walkDom(child, fn, inTemplate);
  if (node.content) walkDom(node.content, fn, true);
}

function attrOf(node, name) {
  const colon = name.indexOf(':');
  const prefix = colon >= 0 ? name.slice(0, colon) : '';
  const local = colon >= 0 ? name.slice(colon + 1) : name;
  const attr = (node.attrs || []).find((a) => (a.prefix || '') === prefix && a.name === local);
  return attr ? attr.value : undefined;
}

function relTokens(attrs) {
  const rel = attrs.find((a) => a.name === 'rel');
  return rel ? rel.value.toLowerCase().split(/\s+/).filter(Boolean) : [];
}

function normalizeRelPath(p) {
  if (p === '' || p === '/') return '/';
  const n = path.posix.normalize(p.startsWith('/') ? p : '/' + p);
  return n.endsWith('/') || path.posix.extname(n) ? n : n + '/';
}

function pageLangFromPath(urlPathname) {
  const p = normalizeRelPath(urlPathname);
  return p === '/en/' || p.startsWith('/en/') ? 'en' : 'zh';
}

function counterpartUrlPath(p) {
  const norm = normalizeRelPath(p);
  return norm === '/en/' || norm.startsWith('/en/')
    ? '/' + norm.slice('/en/'.length)
    : '/en/' + (norm === '/' ? '' : norm.replace(/^\//, ''));
}

function langFamily(hreflang) {
  const h = hreflang.trim().toLowerCase().replace(/_/g, '-');
  if (h === 'zh' || h.startsWith('zh-') || h === 'x-default') return 'zh';
  if (h === 'en' || h.startsWith('en-')) return 'en';
  return null;
}

function parseHtmlDocument(content, label, reportError) {
  let doc;
  try {
    doc = parse(content);
  } catch (err) {
    reportError(label, `HTML 解析失败: ${err.message}`);
    return null;
  }
  const htmlNodes = [];
  const headNodes = [];
  walkDom(doc, (n) => {
    if (n.tagName === 'html') htmlNodes.push(n);
    if (n.tagName === 'head') headNodes.push(n);
  });
  const htmlNode = htmlNodes[0];
  if (!htmlNode || htmlNodes.length !== 1 || headNodes.length !== 1) {
    reportError(label, `缺少唯一的 <html>/<head>（html=${htmlNodes.length}, head=${headNodes.length}）`);
  }
  return doc;
}

function checkDocumentMeta(doc, urlPathname, reportError, index) {
  const label = urlPathname;
  const is404 = urlPathname === '/404.html' || /\/404(?:\.html|\/index\.html)?$/.test(urlPathname);
  const htmlNode = findNodesByTag(doc, 'html')[0] || {};
  const htmlLang = (attrOf(htmlNode, 'lang') || '').trim();
  const langCode = htmlLang.toLowerCase().split('-')[0];
  const expectedLang = pageLangFromPath(urlPathname);
  if (!htmlLang) {
    reportError(label, '<html> 缺少 lang 属性');
  } else if (!['zh', 'en'].includes(langCode)) {
    reportError(label, `<html lang="${htmlLang}"> 不是受支持的语言（应为 zh 或 en 系）`);
  } else if (urlPathname !== '/404.html' && langCode !== expectedLang) {
    reportError(label, `<html lang="${htmlLang}"> 与路径语言不符（${urlPathname} 应为 ${expectedLang}）`);
  }

  // Document title only (never inline SVG <title>).
  const head = findNodesByTag(doc, 'head')[0] || { childNodes: [] };
  const headTitles = (head.childNodes || []).filter((n) => n.tagName === 'title');
  const titleText = headTitles.map(htmlText).join('').trim();
  if (headTitles.length !== 1 || !titleText) {
    reportError(label, `页面 <title> 应唯一且非空（找到 ${headTitles.length} 个，文本长度 ${titleText.length}）`);
  }
  for (const t of headTitles) {
    const tLang = attrOf(t, 'lang');
    if (tLang !== undefined && langFamily(tLang) !== langCode) {
      reportError(label, `<title lang="${tLang}"> 与页面语言 "${htmlLang}" 不一致`);
    }
  }

  // Meta description: required and non-empty.
  const metas = [];
  walkDom(doc, (n, inTpl) => {
    if (!inTpl && n.tagName === 'meta') metas.push(n);
  });
  const descMetas = metas.filter((m) => (attrOf(m, 'name') || '').toLowerCase() === 'description');
  if (descMetas.length === 0) reportError(label, '缺少 <meta name="description">');
  else if (descMetas.length > 1) reportError(label, `存在 ${descMetas.length} 个重复的 meta description`);
  for (const m of descMetas) {
    if (!(attrOf(m, 'content') || '').trim()) reportError(label, 'meta description 的 content 为空');
  }

  // Canonical: required except 404; must be self-referencing https://wechsels.github.io/... URL.
  const links = [];
  walkDom(doc, (n, inTpl) => {
    if (!inTpl && n.tagName === 'link') links.push(n);
  });
  const canonicals = links.filter((l) => relTokens(l.attrs).includes('canonical'));
  if (!is404) {
    if (canonicals.length !== 1) {
      reportError(label, `应恰好有 1 个 canonical（实际 ${canonicals.length} 个）`);
    } else {
      const href = attrOf(canonicals[0], 'href') || '';
      let canonUrl = null;
      try {
        canonUrl = new URL(href);
      } catch {
        reportError(label, `canonical 不是合法绝对 URL: "${href}"`);
      }
      if (canonUrl) {
        if (canonUrl.origin !== SITE_ORIGIN || canonUrl.search || canonUrl.hash) {
          reportError(label, `canonical 必须指向 ${SITE_URL} 下的干净 URL，实际为 ${canonUrl.href}`);
        } else {
          const canonPath = normalizeRelPath(canonUrl.pathname);
          const currentNorm = normalizeRelPath(urlPathname.endsWith('.html') ? urlPathname.replace(/\/index\.html$/, '/') : urlPathname);
          if (canonUrl.pathname !== urlPathname && canonPath !== currentNorm) {
            reportError(label, `canonical (${canonUrl.pathname}) 与当前页面 (${urlPathname}) 不一致`);
          }
        }
      }
    }
  }

  // Open Graph image: required and local file must exist.
  const ogImages = metas.filter((m) => (attrOf(m, 'property') || attrOf(m, 'name') || '').toLowerCase() === 'og:image');
  if (ogImages.length === 0) reportError(label, '缺少 <meta property="og:image">');
  for (const m of ogImages) {
    const c = (attrOf(m, 'content') || '').trim();
    if (!c) reportError(label, 'og:image 的 content 为空');
    else {
      try {
        const ou = new URL(c, SITE_URL);
        if (ou.origin === SITE_ORIGIN) {
          const found = lookupFiles(index, ou.pathname);
          if (found.error) reportError(label, `og:image 指向的站内图片不存在 (${c}): ${found.error}`);
        }
      } catch {
        reportError(label, `og:image 不是合法 URL: "${c}"`);
      }
    }
  }

  // Duplicate id check across the whole document (including inline SVG / Astro view transitions).
  const idCounts = new Map();
  walkDom(doc, (n, inTpl) => {
    if (inTpl) return;
    const id = attrOf(n, 'id');
    if (id !== undefined && id !== '') idCounts.set(id, (idCounts.get(id) || 0) + 1);
  });
  for (const [id, count] of idCounts) {
    if (count > 1) reportError(label, `重复 id="${id}"（出现 ${count} 次）`);
  }

  return { canonicals, links, expectedLang, langCode, is404 };
}

function findNodesByTag(root, tagName) {
  const out = [];
  walkDom(root, (n) => {
    if (n.tagName === tagName) out.push(n);
  });
  return out;
}

function extractDocIds(doc) {
  const ids = new Set();
  const namedAnchors = new Set();
  walkDom(doc, (n, inTpl) => {
    if (inTpl) return;
    const id = attrOf(n, 'id');
    if (id) ids.add(id);
    if (n.tagName === 'a' || n.tagName === 'map') {
      const name = attrOf(n, 'name');
      if (name) namedAnchors.add(name);
    }
  });
  return { ids, namedAnchors };
}

function decodeFragment(frag) {
  if (frag === undefined || frag === null || frag === '') return '';
  try {
    return decodeURIComponent(frag);
  } catch {
    return frag;
  }
}

function checkFragment(decodedHash, targetInfo, targetUrlPath, sourceLabel, rawRef, reportError) {
  if (!decodedHash) return;
  // Percent-encoded fragment variants (e.g. #foo%20bar vs literal space).
  if (targetInfo && targetInfo.ids) {
    if (targetInfo.ids.has(decodedHash) || targetInfo.namedAnchors.has(decodedHash)) return;
    // Also accept top-level special target like top (HTML standard: empty/top).
    if (decodedHash.toLowerCase() === 'top') return;
    reportError(sourceLabel, `片内/跨页锚点不存在: "${rawRef}" -> ${targetUrlPath}#${decodedHash}`);
  }
}

function extractCssUrls(cssText) {
  // Strip comments, then find url(...) tokens (skipping CSS custom-property data blobs is not needed).
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const urls = [];
  const re = /url\(\s*(?:'([^']*)'|"([^"]*)"|([^'")][^)]*?))\s*\)/gi;
  let m;
  while ((m = re.exec(stripped))) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (raw) urls.push(raw);
  }
  return urls;
}

function resolveRef(fromUrl, rawRef, label, reportError) {
  const ref = (rawRef || '').trim();
  if (!ref) return { kind: 'empty' };
  if (ref.startsWith('//')) {
    return { kind: 'external', url: new URL(`${fromUrl.protocol}${ref}`) };
  }
  if (SKIP_SCHEMES.test(ref)) return { kind: 'skip' };
  if (ref.startsWith('#')) {
    const u = new URL(fromUrl.href);
    u.hash = ref;
    return { kind: 'fragment-only', url: u, hash: u.hash.slice(1) };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(ref)) {
    try {
      const u = new URL(ref);
      if (u.origin === fromUrl.origin) return { kind: 'internal', url: u };
      return { kind: 'external', url: u };
    } catch {
      reportError(label, `非法 URL: "${ref}"`);
      return { kind: 'invalid' };
    }
  }
  try {
    const u = new URL(ref, fromUrl);
    if (u.origin !== fromUrl.origin) return { kind: 'external', url: u };
    return { kind: 'internal', url: u };
  } catch {
    reportError(label, `无法解析的 URL: "${ref}"`);
    return { kind: 'invalid' };
  }
}

function verifySite(distDir) {
  const errors = [];
  const warnings = [];
  const externalRefs = new Map(); // url string -> Set of pages referencing it
  const reportError = (label, msg) => errors.push({ file: label, message: msg });
  const reportWarning = (label, msg) => warnings.push({ file: label, message: msg });

  let realDist;
  try {
    realDist = fs.realpathSync(distDir);
  } catch {
    reportError(toPosix(distDir), `dist 目录不存在: ${distDir}（请先运行 npm run build，或用 --dist 指定目录）`);
    return { errors, warnings, externalRefs: [], stats: {} };
  }

  const rootStat = fs.statSync(realDist);
  if (!rootStat.isDirectory()) {
    reportError(toPosix(distDir), `不是目录: ${distDir}`);
    return { errors, warnings, externalRefs: [], stats: {} };
  }

  let fileList;
  try {
    fileList = collectFiles(realDist);
  } catch (err) {
    reportError(toPosix(distDir), `遍历 dist 失败: ${err.message}`);
    return { errors, warnings, externalRefs: [], stats: {} };
  }
  const index = buildFileIndex(fileList);

  const htmlEntries = [...fileList].filter((rel) => rel.toLowerCase().endsWith('.html')).sort();
  if (htmlEntries.length === 0) reportError(toPosix(distDir), 'dist 中没有任何 .html 文件');

  // Parse and cache all HTML docs by canonical URL pathname and file rel.
  const docsByPath = new Map();
  const docsByRel = new Map();
  const idsByPath = new Map();
  const metaByPath = new Map();

  for (const rel of htmlEntries) {
    const abs = safeJoin(realDist, rel);
    let content;
    try {
      content = fs.readFileSync(abs, 'utf8');
    } catch (err) {
      reportError(rel, `读取 HTML 失败: ${err.message}`);
      continue;
    }
    const urlPath = publicPathForFile(rel);
    const label = `/${rel}`;
    const doc = parseHtmlDocument(content, label, reportError);
    if (!doc) continue;
    const meta = checkDocumentMeta(doc, urlPath, reportError, index);
    const ids = extractDocIds(doc);
    docsByRel.set(rel, { doc, urlPath, label, meta, ids });
    if (!docsByPath.has(urlPath)) {
      docsByPath.set(urlPath, { doc, urlPath, label, meta, ids });
      idsByPath.set(urlPath, ids);
      metaByPath.set(urlPath, meta);
    }
  }

  // Helper: check a URL reference (href/src/fragment) originating at currentUrlPath.
  const getIdsForTarget = (urlPathname, rels) => {
    if (rels.length === 1) {
      const entry = docsByRel.get(rels[0]);
      if (entry) return { ids: entry.ids, resolvedUrlPath: entry.urlPath };
    }
    if (idsByPath.has(urlPathname)) return { ids: idsByPath.get(urlPathname), resolvedUrlPath: urlPathname };
    for (const rel of rels) {
      if (docsByRel.has(rel)) return { ids: docsByRel.get(rel).ids, resolvedUrlPath: docsByRel.get(rel).urlPath };
    }
    return null;
  };

  const checkRef = (fromUrl, label, rawRef, kindLabel) => {
    const resolved = resolveRef(fromUrl, rawRef, label, reportError);
    if (resolved.kind === 'external') {
      const key = resolved.url.href;
      if (!externalRefs.has(key)) externalRefs.set(key, new Set());
      externalRefs.get(key).add(label);
      return;
    }
    if (resolved.kind !== 'internal' && resolved.kind !== 'fragment-only') return;
    const targetPath = resolved.url.pathname;
    const found = lookupFiles(index, targetPath);
    if (found.error) {
      reportError(label, `${kindLabel}目标不存在 (${rawRef} -> ${targetPath}): ${found.error}`);
      return;
    }
    const frag = decodeFragment(resolved.url.hash.slice(1));
    if (!frag) return;
    const htmlRel = found.rels.find((r) => docsByRel.has(r));
    if (!htmlRel) return; // Non-HTML target (e.g. .svg#icon or file download); existence already verified.
    const idsInfo = docsByRel.get(htmlRel).ids;
    checkFragment(frag, idsInfo, htmlRel, label, rawRef, reportError);
  };

  // Verify all internal/external href/src/srcset in each HTML page.
  for (const { doc, urlPath, label } of docsByRel.values()) {
    const pageUrl = new URL(urlPath, SITE_URL);

    // Handle <base href> if present (must resolve same-origin).
    let baseUrl = pageUrl;
    const bases = findNodesByTag(doc, 'base');
    for (const b of bases) {
      const bh = attrOf(b, 'href');
      if (bh) {
        try {
          const bu = new URL(bh, pageUrl);
          if (bu.origin === SITE_ORIGIN) baseUrl = bu;
          else reportWarning(label, `<base href="${bh}"> 指向站外`);
        } catch {
          reportError(label, `<base href="${bh}"> 非法`);
        }
      }
    }

    walkDom(doc, (n, inTpl) => {
      if (inTpl || !n.tagName) return;
      const tag = n.tagName;
      for (const attrName of SRC_ATTRS) {
        const val = attrOf(n, attrName);
        if (val === undefined) continue;
        if (attrName === 'href' && tag !== 'a' && tag !== 'area' && tag !== 'link' && tag !== 'use' && tag !== 'image' && tag !== 'feImage' && tag !== 'linearGradient' && tag !== 'radialGradient' && tag !== 'textPath' && tag !== 'animate' && tag !== 'animateMotion' && tag !== 'set' && tag !== 'script') {
          // e.g. custom elements: still check if non-empty and path-like
          if (!val || val.startsWith('#')) { if (val.startsWith('#')) checkRef(baseUrl, label, val, `<${tag} href>`); continue; }
        }
        if (!val.trim()) continue; // ignore empty attributes (action="")
        // Skip javascript:/mailto: inside content-agnostic attributes
        checkRef(baseUrl, label, val, `<${tag} ${attrName}>`);
      }
      const srcset = attrOf(n, 'srcset');
      if (srcset !== undefined) {
        for (const candidate of parseSrcset(srcset)) {
          checkRef(baseUrl, label, candidate, `<${tag} srcset>`);
        }
      }
      const style = attrOf(n, 'style');
      if (style) {
        for (const u of extractCssUrls(style)) checkRef(baseUrl, label, u, `<${tag} style> CSS`);
      }
    });

    // Inline CSS <style> url(...) references (e.g. fonts/backgrounds from global CSS).
    for (const st of findNodesByTag(doc, 'style')) {
      const cssText = (st.childNodes || []).map((c) => c.value || '').join('');
      for (const u of extractCssUrls(cssText)) {
        if (!u.startsWith('data:') && !u.startsWith('about:')) checkRef(baseUrl, label, u, `<style> CSS`);
      }
    }
  }

  // External .css files in dist (Astro hashed bundles): check relative url(...) references.
  for (const rel of [...fileList].filter((f) => f.toLowerCase().endsWith('.css')).sort()) {
    let cssText;
    try {
      cssText = fs.readFileSync(safeJoin(realDist, rel), 'utf8');
    } catch {
      continue;
    }
    const cssUrl = new URL('/' + rel, SITE_URL);
    for (const raw of extractCssUrls(cssText)) {
      if (raw.startsWith('data:') || raw.startsWith('about:')) continue;
      checkRef(cssUrl, `/${rel}`, raw, 'CSS url()');
    }
  }

  // Language alternates (hreflang links) and visible language switcher links.
  for (const { doc, urlPath, label } of docsByRel.values()) {
    const { is404, expectedLang } = metaByPath.get(urlPath) || {};
    if (is404 || expectedLang === undefined) continue;
    const pageUrl = new URL(urlPath, SITE_URL);

    // Collect <link rel="alternate" hreflang="...">
    const altLinks = findNodesByTag(doc, 'link').filter((l) => relTokens(l.attrs).includes('alternate') && attrOf(l, 'hreflang'));
    const byLang = new Map();
    for (const l of altLinks) {
      const hreflang = attrOf(l, 'hreflang').trim();
      const href = attrOf(l, 'href') || '';
      const fam = langFamily(hreflang);
      if (!fam) continue; // ignore unknown hreflang codes (we only require zh/en)
      const u = new URL(href, pageUrl);
      if (u.origin !== SITE_ORIGIN) {
        reportError(label, `hreflang="${hreflang}" 指向站外: ${href}`);
        continue;
      }
      if (byLang.has(fam) && langFamily(hreflang) === langFamily(byLang.get(fam).hreflang)) {
        const prev = byLang.get(fam);
        if (prev.href !== href) reportError(label, `重复的 hreflang=${hreflang} 目标不一致: ${prev.href} vs ${href}`);
      } else {
        byLang.set(fam, { hreflang, href, url: u });
      }
      // Check target exists (allow x-default to point to zh).
      const found = lookupFiles(index, u.pathname);
      if (found.error) reportError(label, `hreflang="${hreflang}" 目标不存在: ${href} (${found.error})`);
    }

    // Require at least one alternate pointing to the other language, and reciprocal correspondence.
    const otherFam = expectedLang === 'zh' ? 'en' : 'zh';
    if (!byLang.has(otherFam)) {
      reportError(label, `缺少指向另一种语言 (${otherFam}) 的 <link rel="alternate" hreflang>`);
    } else {
      const targetAlt = byLang.get(otherFam).url;
      // If target HTML exists, verify it has an alternate pointing back to this page.
      const foundTarget = lookupFiles(index, targetAlt.pathname);
      if (!foundTarget.error) {
        const targetRel = foundTarget.rels.find((r) => docsByRel.has(r));
        if (targetRel) {
          const targetDoc = docsByRel.get(targetRel).doc;
          const backLinks = findNodesByTag(targetDoc, 'link')
            .filter((l) => relTokens(l.attrs).includes('alternate') && langFamily(attrOf(l, 'hreflang') || '') === expectedLang)
            .map((l) => { try { return new URL(attrOf(l, 'href') || '', SITE_URL); } catch { return null; } })
            .filter(Boolean);
          const normSelf = normalizeRelPath(urlPath);
          const normTargetSelf = normalizeRelPath(new URL(pageUrl.href).pathname);
          if (!backLinks.some((b) => normalizeRelPath(b.pathname) === normSelf && normalizeRelPath(b.pathname) === normTargetSelf)) {
            reportError(label, `hreflang 未形成双向对应: ${urlPath} -> ${targetAlt.pathname}，但目标页未指回本页`);
          }
        }
      }
    }

    // Visible language-switcher anchors: <a hreflang="en" href="..."> or <a ... class*="locale|lang-switch" ...>
    const anchors = findNodesByTag(doc, 'a');
    const switchers = [];
    for (const a of anchors) {
      const hreflang = attrOf(a, 'hreflang');
      const fam = hreflang ? langFamily(hreflang) : null;
      const cls = (attrOf(a, 'class') || '').toLowerCase();
      const idAttr = (attrOf(a, 'id') || '').toLowerCase();
      const aria = (attrOf(a, 'aria-label') || '').toLowerCase();
      const looksLikeSwitcher = (fam && fam !== expectedLang) ||
        (/(?:lang|locale)[-_]?(?:switch|switcher|toggle)|(?:^|\s)(?:locale|language-switch)(?:\s|$)/i.test(cls)) ||
        /lang-switch|language-switch|locale-switch/.test(idAttr) ||
        /switch to english|切换到中文|切换语言|switch language/.test(aria);
      if (looksLikeSwitcher) switchers.push({ a, targetFam: fam });
    }
    if (switchers.length === 0) {
      reportError(label, `未找到语言切换链接 (<a hreflang="${expectedLang === 'zh' ? 'en' : 'zh'}"> 或语言切换元素)`);
    }
    for (const { a, targetFam } of switchers) {
      const href = attrOf(a, 'href') || '';
      if (!href) { reportError(label, '语言切换 <a> 缺少 href'); continue; }
      const u = new URL(href, pageUrl);
      if (u.origin !== SITE_ORIGIN) { reportError(label, `语言切换链接指向站外: ${href}`); continue; }
      const actualTargetLang = pageLangFromPath(u.pathname);
      if (targetFam && actualTargetLang !== targetFam) {
        reportError(label, `语言切换链接 hreflang="${targetFam}" 与目标路径语言 "${actualTargetLang}" 不一致: ${href}`);
      }
      if (actualTargetLang === expectedLang) {
        reportError(label, `语言切换链接仍指向当前语言 (${expectedLang}): ${href}`);
      }
      const found = lookupFiles(index, u.pathname);
      if (found.error) {
        reportError(label, `语言切换目标页面不存在: ${href} (${u.pathname}，${found.error})`);
      } else {
        // Ensure target is a real HTML page (not accidental binary)
        const hasHtml = found.rels.some((r) => docsByRel.has(r));
        if (!hasHtml) reportError(label, `语言切换目标不是 HTML 页面: ${href}`);
        if (u.hash) {
          const idsInfo = getIdsForTarget(u.pathname, found.rels);
          checkFragment(decodeFragment(u.hash.slice(1)), idsInfo && idsInfo.ids, u.pathname, label, href, reportError);
        }
      }
      // Check counterpart (expected mirrored path) consistency when no hash mismatch:
      const expectedCounterpart = counterpartUrlPath(urlPath);
      const foundExpected = lookupFiles(index, expectedCounterpart);
      if (!foundExpected.error && !u.hash) {
        // Prefer exact counterpart, but only warn if switching to another page (e.g. fallback home).
        const normTarget = normalizeRelPath(u.pathname);
        const normExpected = normalizeRelPath(expectedCounterpart);
        if (normTarget !== normExpected) {
          reportWarning(label, `语言切换未指向同路径对应页 (${u.pathname})，同路径对应页为 ${expectedCounterpart}`);
        }
      }
    }
  }

  // Required routes for zh (/) and en (/en/).
  const requiredPaths = ['/', '/en/'];
  for (const langPrefix of ['', '/en']) {
    for (const section of REQUIRED_SECTIONS) requiredPaths.push(`${langPrefix}/${section}/`);
  }
  for (const rp of requiredPaths) {
    const found = lookupFiles(index, rp);
    if (found.error) reportError(rp, `缺少必需页面 ${rp}: ${found.error}`);
    else if (!found.rels.some((r) => r.toLowerCase().endsWith('.html'))) reportError(rp, `必需路径 ${rp} 未对应 HTML 页面`);
  }

  // 404.html
  if (!fileList.has('404.html')) reportError('404.html', '缺少 404.html');

  // robots.txt
  if (!fileList.has('robots.txt')) {
    reportError('robots.txt', '缺少 robots.txt');
  } else {
    const robots = fs.readFileSync(safeJoin(realDist, 'robots.txt'), 'utf8');
    if (!/User-agent\s*:/im.test(robots)) reportError('robots.txt', 'robots.txt 缺少 User-agent 指令');
    const sitemapLines = [...robots.matchAll(/^\s*Sitemap:\s*(\S+)\s*$/gim)].map((m) => m[1]);
    if (!sitemapLines.length) reportError('robots.txt', 'robots.txt 缺少 Sitemap: 指向');
    for (const s of sitemapLines) {
      try {
        const su = new URL(s, SITE_URL);
        if (su.origin !== SITE_ORIGIN) reportError('robots.txt', `Sitemap 指向站外: ${s}`);
        const found = lookupFiles(index, su.pathname);
        if (found.error) reportError('robots.txt', `robots.txt 中的 Sitemap 文件不存在: ${s} (${found.error})`);
      } catch {
        reportError('robots.txt', `非法 Sitemap URL: ${s}`);
      }
    }
  }

  // sitemap-index.xml and referenced child sitemaps
  const sitemapLocs = new Set();
  const verifySitemapXml = (rel, depth = 0) => {
    if (!fileList.has(rel)) { reportError(rel, `缺少 ${rel}`); return; }
    let root;
    try {
      root = parseXml(fs.readFileSync(safeJoin(realDist, rel), 'utf8'));
    } catch (err) {
      reportError(rel, `XML 解析失败: ${err.message}`);
      return;
    }
    const rootEl = childElements(root)[0];
    if (!rootEl) { reportError(rel, 'XML 根元素为空'); return; }
    const kind = localName(rootEl.tag);
    if (kind !== 'sitemapindex' && kind !== 'urlset') {
      reportError(rel, `sitemap 根标签应为 sitemapindex 或 urlset，实际为 <${rootEl.tag}>`);
      return;
    }
    const entries = childrenNamed(rootEl, kind === 'sitemapindex' ? 'sitemap' : 'url');
    if (entries.length === 0) reportWarning(rel, `${rel} 中没有 <${kind === 'sitemapindex' ? 'sitemap' : 'url'}> 条目`);
    for (const entry of entries) {
      const loc = xmlText(firstChildNamed(entry, 'loc'));
      if (!loc) { reportError(rel, `<${kind === 'sitemapindex' ? 'sitemap' : 'url'}> 缺少 <loc>`); continue; }
      let u;
      try {
        u = new URL(loc);
      } catch {
        reportError(rel, `<loc> 不是合法绝对 URL: ${loc}`);
        continue;
      }
      if (u.origin !== SITE_ORIGIN) { reportError(rel, `sitemap <loc> 不在 ${SITE_ORIGIN} 下: ${loc}`); continue; }
      if (u.hash) reportError(rel, `sitemap <loc> 不应包含 fragment: ${loc}`);
      if (kind === 'sitemapindex') {
        if (depth > 3) { reportError(rel, 'sitemap 索引嵌套过深'); continue; }
        const subPath = u.pathname.replace(/^\//, '');
        verifySitemapXml(subPath, depth + 1);
      } else {
        sitemapLocs.add(u.pathname);
        const found = lookupFiles(index, u.pathname);
        if (found.error) reportError(rel, `sitemap <loc> 指向不存在的页面: ${loc} (${found.error})`);
        else {
          // Exclude noindex pages if sitemap accidentally includes them
          const htmlRel = found.rels.find((r) => docsByRel.has(r));
          if (htmlRel) {
            const targetDoc = docsByRel.get(htmlRel).doc;
            const robotsMeta = findNodesByTag(targetDoc, 'meta').find((m) => (attrOf(m, 'name') || '').toLowerCase() === 'robots');
            if (robotsMeta && /noindex/i.test(attrOf(robotsMeta, 'content') || '')) {
              reportError(rel, `sitemap <loc> 包含 noindex 页面: ${loc}`);
            }
          }
        }
      }
      for (const linkEl of entry.children.filter((c) => localName(c.tag) === 'link')) {
        const href = linkEl.attrs.href || linkEl.attrs[`xlink:href`];
        if (href) {
          try {
            const hu = new URL(href);
            if (hu.origin !== SITE_ORIGIN) reportError(rel, `sitemap alternate 链接指向站外: ${href}`);
            else if (lookupFiles(index, hu.pathname).error) reportError(rel, `sitemap alternate 链接目标不存在: ${href}`);
          } catch {
            reportError(rel, `sitemap alternate href 非法: ${href}`);
          }
        }
      }
    }
  };
  verifySitemapXml('sitemap-index.xml');

  // RSS feeds: /rss.xml and /en/rss.xml
  for (const rssRel of ['rss.xml', 'en/rss.xml']) {
    if (!fileList.has(rssRel)) { reportError(rssRel, `缺少 RSS 文件 /${rssRel}`); continue; }
    let root;
    try {
      root = parseXml(fs.readFileSync(safeJoin(realDist, rssRel), 'utf8'));
    } catch (err) {
      reportError(rssRel, `RSS XML 解析失败: ${err.message}`);
      continue;
    }
    const rssEl = childElements(root).find((c) => localName(c.tag) === 'rss');
    if (!rssEl) { reportError(rssRel, 'RSS 根元素不是 <rss>'); continue; }
    const channel = firstChildNamed(rssEl, 'channel');
    if (!channel) { reportError(rssRel, 'RSS 缺少 <channel>'); continue; }
    for (const req of ['title', 'link', 'description']) {
      if (!xmlText(firstChildNamed(channel, req))) reportError(rssRel, `RSS <channel> 缺少 <${req}>`);
    }
    const channelLink = xmlText(firstChildNamed(channel, 'link'));
    if (channelLink) {
      try {
        const cl = new URL(channelLink);
        if (cl.origin !== SITE_ORIGIN) reportError(rssRel, `RSS channel <link> 非本站地址: ${channelLink}`);
        if (lookupFiles(index, cl.pathname).error) reportError(rssRel, `RSS channel <link> 页面不存在: ${channelLink}`);
      } catch {
        reportError(rssRel, `RSS channel <link> 非法: ${channelLink}`);
      }
    }
    const items = childrenNamed(channel, 'item');
    for (const item of items) {
      const itTitle = xmlText(firstChildNamed(item, 'title'));
      const itLink = xmlText(firstChildNamed(item, 'link'));
      if (!itTitle) reportError(rssRel, 'RSS <item> 缺少 <title>');
      if (!itLink) reportError(rssRel, 'RSS <item> 缺少 <link>');
      else {
        try {
          const il = new URL(itLink, SITE_URL);
          if (il.origin !== SITE_ORIGIN) reportError(rssRel, `RSS <item> <link> 非本站地址: ${itLink}`);
          else {
            const found = lookupFiles(index, il.pathname);
            if (found.error) reportError(rssRel, `RSS <item> 链接页面不存在: ${itLink}`);
            else if (il.hash) {
              const idsInfo = getIdsForTarget(il.pathname, found.rels);
              checkFragment(decodeFragment(il.hash.slice(1)), idsInfo && idsInfo.ids, il.pathname, rssRel, itLink, reportError);
            }
          }
        } catch {
          reportError(rssRel, `RSS <item> <link> 非法: ${itLink}`);
        }
      }
      // Also check enclosure / media urls if local
      for (const enc of childrenNamed(item, 'enclosure')) {
        const urlAttr = enc.attrs.url;
        if (urlAttr && !/^https?:\/\//i.test(urlAttr)) {
          const found = lookupFiles(index, new URL(urlAttr, SITE_URL).pathname);
          if (found.error) reportError(rssRel, `RSS <enclosure> 本地文件不存在: ${urlAttr}`);
        }
      }
    }
  }

  // Verify required section pages appear in sitemap (helps catch sitemap filtering mistakes).
  if (sitemapLocs.size > 0) {
    for (const rp of requiredPaths) {
      if (!sitemapLocs.has(rp)) reportError('sitemap-index.xml', `必需页面未收录进 sitemap: ${rp}`);
    }
  }

  return {
    errors,
    warnings,
    externalRefs: [...externalRefs.entries()].map(([url, sources]) => ({ url, sources: [...sources].sort() })).sort((a, b) => a.url.localeCompare(b.url)),
    stats: {
      htmlFiles: htmlEntries.length,
      files: fileList.size,
      requiredRoutes: requiredPaths.length,
      sitemapUrls: sitemapLocs.size,
      externalUrls: externalRefs.size,
    },
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchOnce(url, method, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`timeout after ${timeoutMs}ms`)), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'wechsels-site-verify/1.0 (+https://wechsels.github.io/)',
        accept: '*/*',
      },
    });
    // Drain or cancel body promptly so sockets do not hang.
    try {
      if (res.body) await res.body.cancel();
    } catch {
      /* ignore body cancellation errors */
    }
    return { ok: true, status: res.status };
  } finally {
    clearTimeout(timer);
  }
}

async function checkOneExternal(url, { timeoutMs = 8000, retries = 2 } = {}) {
  let lastFailure = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(600 * attempt);
    try {
      let result = await fetchOnce(url, 'HEAD', timeoutMs);
      // Many servers reject HEAD (403/405/501/404); retry with GET and Range to confirm.
      if (result.status === 403 || result.status === 405 || result.status === 406 || result.status === 429 || result.status === 501) {
        result = await fetchOnce(url, 'GET', timeoutMs);
      }
      if (result.status >= 200 && result.status < 400) {
        return { url, status: result.status, category: 'ok' };
      }
      // Transient server/gateway errors are treated as uncertain and retried; other 4xx as broken.
      if (result.status === 408 || result.status === 425 || result.status === 429 || result.status >= 500) {
        lastFailure = { status: result.status, reason: `HTTP ${result.status}（服务端/限流/超时状态，结果不确定）`, uncertain: true };
        continue;
      }
      if (result.status === 403) {
        lastFailure = { status: result.status, reason: 'HTTP 403（可能为反爬/WAF 拦截自动请求，结果不确定）', uncertain: true };
        continue;
      }
      return { url, status: result.status, category: 'broken', reason: `HTTP ${result.status}`, uncertain: false };
    } catch (err) {
      const causeMsg = err && err.cause && err.cause.code ? err.cause.code : '';
      const msg = `${err?.name === 'AbortError' ? '超时' : (err?.message || String(err))}${causeMsg ? ` (${causeMsg})` : ''}`;
      lastFailure = { reason: msg, uncertain: true };
    }
  }
  return { url, status: lastFailure?.status ?? null, category: 'uncertain', reason: lastFailure?.reason || '请求失败', uncertain: true };
}

async function checkExternalLinks(externalRefs, concurrency = 8) {
  const results = [];
  const queue = [...externalRefs];
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      const r = await checkOneExternal(item.url);
      results.push({ ...r, sources: item.sources });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  results.sort((a, b) => a.url.localeCompare(b.url));
  return {
    ok: results.filter((r) => r.category === 'ok'),
    broken: results.filter((r) => r.category === 'broken'),
    uncertain: results.filter((r) => r.category === 'uncertain'),
  };
}

function printReport(result, distDir, externalResult) {
  const { errors, warnings, externalRefs, stats } = result;
  console.log(`站点静态检查 (${SITE_URL})`);
  console.log(`  目录: ${distDir}`);
  if (stats.htmlFiles !== undefined) {
    console.log(`  产物: ${stats.files} 个文件，${stats.htmlFiles} 个 HTML，必需双语路由 ${stats.requiredRoutes} 个，sitemap URL ${stats.sitemapUrls} 个`);
  }
  console.log('');

  if (errors.length) {
    console.log(`错误 (${errors.length}):`);
    for (const e of errors) console.log(`  [FAIL] ${e.file}  ${e.message}`);
    console.log('');
  }
  if (warnings.length) {
    console.log(`提示 (${warnings.length}, 不影响退出码):`);
    for (const w of warnings) console.log(`  [WARN] ${w.file}  ${w.message}`);
    console.log('');
  }

  console.log(`外链列表（不重复，共 ${externalRefs.length} 个；仅加 --external 才联网检测）:`);
  for (const ext of externalRefs) {
    console.log(`  ${ext.url}  (引用页面: ${ext.sources.length} 个，如 ${ext.sources[0]})`);
  }
  console.log('');

  if (externalResult) {
    console.log(`外链联网检测: 可访问 ${externalResult.ok.length}，疑似失效 ${externalResult.broken.length}，不确定 ${externalResult.uncertain.length}`);
    if (externalResult.broken.length) {
      console.log('疑似失效外链:');
      for (const r of externalResult.broken) console.log(`  [BROKEN] ${r.status ?? ''} ${r.url}  ${r.reason}  (引用: ${r.sources.slice(0, 3).join(', ')})`);
    }
    if (externalResult.uncertain.length) {
      console.log('不确定外链（超时/重试后仍未确认、WAF 或 5xx/429，不计入失败退出码）:');
      for (const r of externalResult.uncertain) console.log(`  [UNCERTAIN] ${r.status ?? '-'} ${r.url}  ${r.reason}  (引用: ${r.sources.slice(0, 3).join(', ')})`);
    }
    console.log('');
  }

  console.log(errors.length ? `静态检查未通过：${errors.length} 个错误，退出码 1。` : `静态检查通过：0 个错误，${warnings.length} 条提示。`);
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`参数错误: ${err.message}\n用法: node scripts/verify.mjs [--dist <dir>] [--external] [--json]`);
    process.exitCode = 2;
    return;
  }
  if (opts.help) {
    console.log('用法: node scripts/verify.mjs [选项]\n\n选项:\n  --dist <dir>  指定构建产物目录（默认项目根目录下 dist/）\n  --external    额外联网逐个检测外链（默认仅输出不重复外链列表）\n  --json        以 JSON 格式输出结果（便于 CI 消费）\n  -h, --help    显示帮助');
    return;
  }

  try {
    checkNodeVersion();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  let result;
  try {
    result = verifySite(opts.distDir);
  } catch (err) {
    console.error(`校验脚本执行异常: ${err.stack || err.message}`);
    process.exitCode = 2;
    return;
  }

  let externalResult = null;
  if (opts.external && result.externalRefs.length) {
    externalResult = await checkExternalLinks(result.externalRefs);
  }

  if (opts.json) {
    console.log(JSON.stringify({
      ok: result.errors.length === 0,
      distDir: opts.distDir,
      stats: result.stats,
      errors: result.errors,
      warnings: result.warnings,
      externalLinks: result.externalRefs,
      externalCheck: externalResult,
    }, null, 2));
  } else {
    printReport(result, opts.distDir, externalResult);
  }

  // Exit non-zero on any static error (or CI consumers checking broken external links explicitly).
  process.exitCode = result.errors.length ? 1 : 0;
}

const isDirectRun = (() => {
  try {
    return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  main().catch((err) => {
    console.error(`未捕获异常: ${err.stack || err.message}`);
    process.exitCode = 2;
  });
}

export { verifySite, checkExternalLinks, parseSrcset };
