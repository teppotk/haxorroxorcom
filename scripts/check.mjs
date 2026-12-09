// Check the built site in _site/ (run `npm run build` first):
//  - every internal href/src resolves to a file in _site
//  - nothing loads from another host at page load (scripts, styles, images, iframes, fonts)
//  - no Tumblr hotlinks or redirect wrappers are left
// Exits 1 on any failure. Assumes the build used the default path prefix "/".

import fs from 'node:fs/promises';
import path from 'node:path';

const SITE = path.resolve('_site');
const files = (await fs.readdir(SITE, { recursive: true })).filter((f) => f.endsWith('.html') || f.endsWith('.css'));
const problems = [];
const exists = async (p) => fs.access(p).then(() => true, () => false);

async function resolves(url, from) {
  const clean = decodeURIComponent(url.split(/[?#]/)[0]);
  if (!clean) return true;
  const abs = clean.startsWith('/') ? path.join(SITE, clean) : path.resolve(path.dirname(path.join(SITE, from)), clean);
  return (await exists(abs)) && (!(await fs.stat(abs)).isDirectory() || exists(path.join(abs, 'index.html')));
}

for (const f of files) {
  const text = await fs.readFile(path.join(SITE, f), 'utf8');
  if (/tumblr\.com|t\.umblr\.com|href\.li/.test(text)) problems.push(`${f}: Tumblr URL left in the page`);
  if (f.endsWith('.css')) {
    for (const [, u] of text.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (/^(data:|#)/.test(u)) continue;
      if (/^https?:/.test(u)) problems.push(`${f}: loads ${u} from another host`);
      else if (!(await resolves(u, f))) problems.push(`${f}: missing ${u}`);
    }
    continue;
  }
  // things the browser fetches on load must be local
  for (const [whole, tag] of text.matchAll(/<(script|img|iframe|link|source|video|audio)\b[^>]*>/g)) {
    if (tag === 'link' && /rel="canonical"/.test(whole)) continue;
    const u = /\s(?:src|href)="([^"]+)"/.exec(whole)?.[1];
    if (u && /^https?:\/\//.test(u)) problems.push(`${f}: <${tag}> loads ${u} from another host`);
  }
  for (const [, u] of text.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|#|data:)/.test(u)) continue;
    if (!(await resolves(u, f))) problems.push(`${f}: broken link ${u}`);
  }
}

const pages = files.filter((f) => f.endsWith('.html')).length;
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in ${pages} pages`);
  process.exit(1);
}
console.log(`ok: ${pages} pages, all internal links resolve, nothing loads from another host`);
