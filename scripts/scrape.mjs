// Scrape every post from the haxorroxor.com Tumblr into content/posts/*.md,
// download all images into content/media/<post id>/, and map podcast episodes
// to their SoundCloud audio from the podcast feed.
//
//   node scripts/scrape.mjs            # write posts that do not exist yet
//   node scripts/scrape.mjs --force    # overwrite existing post files too
//
// Posts are content: once scraped they may be edited by hand, so the default
// run never overwrites an existing .md file.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { fileURLToPath } from 'node:url';

const SITE = 'https://haxorroxor.com';
const FEED = 'http://feeds.feedburner.com/HaxorRoxorPodcast';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'content/posts');
const MEDIA_DIR = path.join(ROOT, 'content/media');
const COVERS_DIR = path.join(ROOT, 'content/podcast-covers');
const FORCE = process.argv.includes('--force');
const UA = 'Mozilla/5.0 (archive script)';

// Episode numbers that cannot be read from the slug or title.
const EPISODE_BY_SLUG = {
  'our-newest-podcast-is-recorded-live-at-m40-party': 12,
  'our-newest-podcast-was-recorded-live-at-vertigo': 13,
  'haxor-roxor-podcast-is-back-hrp-009-live-at': 9,
  'hr-001-house-by-roxor': 1,
  'haxor-hr-002-house-by-haxor': 2,
};

async function get(url, as = 'text') {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    }
  }
}

async function fetchPosts() {
  const posts = [];
  for (let start = 0; ; start += 50) {
    const js = await get(`${SITE}/api/read/json?num=50&start=${start}`);
    const data = JSON.parse(js.replace(/^var tumblr_api_read = /, '').replace(/;\s*$/, ''));
    posts.push(...data.posts);
    if (posts.length >= data['posts-total'] || !data.posts.length) return { blog: data.tumblelog, posts };
  }
}

// HRP number -> direct SoundCloud mp3 (the feed wraps each one in a podtrac tracking redirect; drop it)
async function fetchEpisodes() {
  const xml = await get(FEED);
  const $ = cheerio.load(xml, { xmlMode: true });
  const eps = {};
  $('item').each((_, el) => {
    const title = $(el).find('title').first().text();
    const m = /HRP\s*0*(\d+)/i.exec(title);
    const url = $(el).find('enclosure').attr('url');
    if (!m || !url) return;
    eps[+m[1]] = {
      title,
      audio: url.replace(/^https?:\/\/www\.podtrac\.com\/pts\/redirect\.mp3\//, 'https://'),
      bytes: +$(el).find('enclosure').attr('length') || undefined,
      duration: $(el).find('itunes\\:duration').text() || undefined,
    };
  });
  return eps;
}

function episodeOf(p) {
  if (EPISODE_BY_SLUG[p.slug]) return EPISODE_BY_SLUG[p.slug];
  const m = /^(?:hrp?)-?0*(\d{1,3})(?:-|$)/.exec(p.slug);
  return m ? +m[1] : undefined;
}

// Unwrap Tumblr's and href.li's outbound redirect wrappers.
function unwrap(href) {
  if (!href) return href;
  try {
    const u = new URL(href, SITE);
    if (u.hostname === 't.umblr.com' && u.searchParams.get('z')) return u.searchParams.get('z');
    if (u.hostname === 'href.li') return decodeURIComponent(u.search.slice(1));
    if (u.hostname === 'www.facebook.com' && u.pathname === '/l.php' && u.searchParams.get('u')) return u.searchParams.get('u');
  } catch {}
  return href;
}

const shortCache = new Map();
// goo.gl links: Google keeps only a read-only redirect, so store the real target.
async function resolveShort(href) {
  if (!/^https?:\/\/goo\.gl\//.test(href)) return href;
  if (shortCache.has(href)) return shortCache.get(href);
  let out = href;
  try {
    for (let hop = 0; hop < 5 && /^https?:\/\/goo\.gl\//.test(out); hop++) {
      const r = await fetch(out, { redirect: 'manual', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      const next = r.headers.get('location');
      if (!next) break;
      out = next;
    }
  } catch {}
  shortCache.set(href, out);
  return out;
}

const largest = (img) => {
  const set = (img.attr('srcset') || '').split(',').map((s) => s.trim().split(/\s+/)).filter((x) => x[0]);
  set.sort((a, b) => parseInt(b[1]) - parseInt(a[1]));
  return set[0]?.[0] || img.attr('src');
};

async function download(url, postId) {
  const ext = (path.extname(new URL(url).pathname) || '.jpg').toLowerCase();
  const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 10) + ext;
  const dir = path.join(MEDIA_DIR, postId);
  const file = path.join(dir, name);
  try { await fs.access(file); } catch {
    const buf = await get(url, 'buffer');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, buf);
  }
  return `/media/${postId}/${name}`;
}

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*', codeBlockStyle: 'fenced' });
td.keep(['iframe']);

async function cleanBody(html, p, ep) {
  const $ = cheerio.load(html || '', null, false);
  const embeds = [];
  $('iframe').each((_, el) => {
    const src = $(el).attr('src') || '';
    if (/soundcloud\.com/.test(src)) embeds.push({ kind: 'soundcloud', src });
    else if (/youtube/.test(src)) embeds.push({ kind: 'youtube', id: /embed\/([\w-]+)/.exec(src)?.[1] });
    $(el).remove();
  });
  for (const el of $('img').toArray()) {
    const img = $(el);
    const src = largest(img);
    try {
      img.replaceWith(`<img src="${await download(src, p.id)}" alt="">`);
    } catch (e) {
      console.warn(`  ${p.slug}: image gone, dropped (${src})`);
      img.remove();
    }
  }
  $('figure').each((_, el) => { $(el).replaceWith($(el).html()); });
  $('div.npf_row').each((_, el) => { $(el).replaceWith($(el).html()); });
  for (const el of $('a').toArray()) {
    const a = $(el);
    let href = await resolveShort(unwrap(a.attr('href')));
    // the old mp3 host is gone: point the download link at the episode's SoundCloud file
    if (/void\.pp\.fi\/.*\.mp3$/i.test(href) && ep) href = ep.audio;
    href = href?.replace(/^https?:\/\/(?:www\.)?haxorroxor\.com(?=\/)/, '');
    // links between posts: point at the post's current slug, whatever slug the link had
    const m = /^\/post\/(\d+)(?:\/[^?#]*)?$/.exec(href || '');
    if (m && slugById.has(m[1])) href = `/post/${m[1]}/${slugById.get(m[1])}/`;
    a.attr('href', href);
    // a link whose text is its own old URL shows the new one
    if (/^https?:\/\/\S+$/.test(a.text().trim()) && a.text().trim() !== href) a.text(href);
  }
  return { md: td.turndown($.html()).trim(), embeds };
}

// Returns { title, body }: photo, audio and video posts have no title field, so a short
// bold or plain first line of the caption becomes the title and leaves the body.
function titleFor(p, md, ep) {
  if (p['regular-title']) return { title: p['regular-title'], body: md };
  const lines = md.split('\n');
  const i = lines.findIndex((l) => l.trim() && !l.trim().startsWith('!['));
  const first = i < 0 ? '' : lines[i].replace(/[*_#>]/g, '').replace(/\\([\\`*_{}\[\]()#+\-.!])/g, '$1').trim();
  if (first && first.length <= 80 && !/https?:/.test(first)) {
    // a line that introduces what follows ("..., including:") stays in the body
    if (/(:|,? including)$/.test(first)) return { title: first.replace(/,?\s*including:?$|:$/, ''), body: md };
    const rest = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n').trim();
    return { title: first.replace(/[!:.]+$/, ''), body: rest };
  }
  if (ep) return { title: ep.title, body: md };
  return { title: p.slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()), body: md };
}

const yaml = (obj) => Object.entries(obj)
  .filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length))
  .map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');

const { blog, posts } = await fetchPosts();
const slugById = new Map(posts.map((p) => [p.id, p.slug]));
const episodes = await fetchEpisodes();
await fs.mkdir(POSTS_DIR, { recursive: true });
console.log(`${blog.title}: ${posts.length} posts, ${Object.keys(episodes).length} podcast episodes in the feed`);

let written = 0;
for (const p of posts) {
  const date = new Date(p['unix-timestamp'] * 1000).toISOString();
  const file = path.join(POSTS_DIR, `${date.slice(0, 10)}-${p.slug || p.id}.md`);
  if (!FORCE) { try { await fs.access(file); continue; } catch {} }

  const num = episodeOf(p);
  const ep = num ? episodes[num] : undefined;
  const bodyHtml = p['regular-body'] || p['photo-caption'] || p['video-caption'] || p['audio-caption'] || '';
  const { md, embeds } = await cleanBody(bodyHtml, p, ep);

  const photos = [];
  const list = p.photos?.length ? p.photos : (p['photo-url-1280'] ? [{ 'photo-url-1280': p['photo-url-1280'], width: p.width, height: p.height }] : []);
  for (const ph of list) photos.push({ src: await download(ph['photo-url-1280'], p.id), width: Math.min(ph.width || 0, 1280) || undefined, height: ph.width ? Math.round(Math.min(ph.width, 1280) * ph.height / ph.width) : undefined });

  // an episode whose cover was lost (HRP 008's lived on the dead mp3 host) takes it from the
  // owner-supplied covers in content/podcast-covers/ ("... cover 008 ....png")
  if (!photos.length && num && !/!\[/.test(md)) {
    const coverFile = (await fs.readdir(COVERS_DIR).catch(() => [])).find((f) => new RegExp(`cover 0*${num}\\b`).test(f));
    if (coverFile) {
      const dest = path.join(MEDIA_DIR, p.id, `cover-${String(num).padStart(3, '0')}${path.extname(coverFile).toLowerCase()}`);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.copyFile(path.join(COVERS_DIR, coverFile), dest);
      photos.push({ src: `/media/${p.id}/${path.basename(dest)}`, width: 1000, height: 1000 });
    }
  }

  if (p.type === 'video') {
    const id = /embed\/([\w-]+)/.exec(p['video-source'] || '')?.[1] || /v=([\w-]+)/.exec(p['video-source'] || '')?.[1];
    if (id) embeds.push({ kind: 'youtube', id });
  }
  // a local poster, so the page shows the video without asking YouTube until a click
  for (const e of embeds.filter((x) => x.kind === 'youtube' && x.id)) {
    try { e.poster = await download(`https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`, p.id); } catch {}
  }

  const { title, body } = titleFor(p, md, ep);
  const fm = {
    title,
    date,
    tumblr_id: p.id,
    slug: p.slug,
    tumblr_type: p.type,
    tags: p.tags,
    episode: ep ? num : undefined,
    audio: ep?.audio,
    duration: ep?.duration,
    photos,
    photo_link: p['photo-link-url'] && !/haxorroxor\.com\/post\//.test(p['photo-link-url']) ? unwrap(p['photo-link-url']) : undefined,
    embeds,
    original_url: p['url-with-slug'],
  };
  await fs.writeFile(file, `---\n${yaml(fm)}\n---\n\n${body}\n`);
  written++;
}
console.log(`wrote ${written} post files to content/posts (${FORCE ? 'forced' : 'existing files kept'})`);
