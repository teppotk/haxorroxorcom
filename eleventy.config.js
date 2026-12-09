import { HtmlBasePlugin } from '@11ty/eleventy';
import fs from 'node:fs';

const site = JSON.parse(fs.readFileSync('site/_data/site.json', 'utf8'));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const tagSlug = (t) => encodeURIComponent(String(t).trim().toLowerCase().replace(/\s+/g, '-'));

export default function (eleventyConfig) {
  // Run with --pathprefix=/haxorroxorcom/ for the github.io project URL; the plugin
  // rewrites every root-relative URL in the output (including those in Markdown).
  eleventyConfig.addPlugin(HtmlBasePlugin);

  eleventyConfig.addPassthroughCopy({ 'content/media': 'media' });
  eleventyConfig.addPassthroughCopy({ 'site/assets': 'assets' });
  eleventyConfig.addPassthroughCopy({
    'node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2': 'assets/fonts/schibsted-grotesk-latin.woff2',
    'node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-ext-wght-normal.woff2': 'assets/fonts/schibsted-grotesk-latin-ext.woff2',
    // display face with weight, width and optical-size axes
    'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2': 'assets/fonts/bricolage-grotesque-latin.woff2',
    'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-ext-standard-normal.woff2': 'assets/fonts/bricolage-grotesque-latin-ext.woff2',
  });
  eleventyConfig.addWatchTarget('site/assets');

  const byDateDesc = (a, b) => b.date - a.date;
  eleventyConfig.addCollection('posts', (api) => api.getFilteredByTag('post').sort(byDateDesc));

  // One entry per podcast episode: Tumblr had separate audio and photo posts for
  // HRP 001 and 002, so keep the one with a cover photo.
  eleventyConfig.addCollection('episodes', (api) => {
    const best = new Map();
    for (const p of api.getFilteredByTag('post')) {
      const n = p.data.episode;
      if (!n) continue;
      const cur = best.get(n);
      if (!cur || (!cur.data.photos?.length && p.data.photos?.length)) best.set(n, p);
    }
    return [...best.values()].sort((a, b) => b.data.episode - a.data.episode);
  });

  eleventyConfig.addCollection('tagList', (api) => {
    const tags = new Map();
    for (const p of api.getFilteredByTag('post')) {
      for (const t of p.data.tags || []) {
        if (t === 'post') continue;
        const k = tagSlug(t);
        if (!tags.has(k)) tags.set(k, { slug: k, name: String(t).toLowerCase(), posts: [] });
        tags.get(k).posts.push(p);
      }
    }
    return [...tags.values()].map((t) => ({ ...t, posts: t.posts.sort(byDateDesc) }));
  });

  // Old Tumblr URLs that need a static redirect page: the short /post/<id>/ form of every
  // post, and the theme's /facebook, /itunes, ... shortcuts (site.json).
  eleventyConfig.addCollection('redirects', (api) => [
    ...Object.entries(site.redirects).map(([from, to]) => ({ from, to })),
    ...api.getFilteredByTag('post').map((p) => ({ from: `/post/${p.data.tumblr_id}/`, to: p.url })),
  ]);

  eleventyConfig.addFilter('tagSlug', tagSlug);
  eleventyConfig.addFilter('bySlug', (posts, slug) => posts.find((p) => p.data.slug === slug));
  eleventyConfig.addFilter('longDate', (d) => { d = new Date(d); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; });
  eleventyConfig.addFilter('isoDate', (d) => new Date(d).toISOString());
  eleventyConfig.addFilter('year', (d) => new Date(d).getUTCFullYear());
  eleventyConfig.addFilter('pad', (n, w = 3) => String(n).padStart(w, '0'));
  eleventyConfig.addFilter('groupByYear', (posts) => {
    const out = [];
    for (const p of posts) {
      const y = new Date(p.date).getUTCFullYear();
      if (!out.length || out.at(-1).year !== y) out.push({ year: y, posts: [] });
      out.at(-1).posts.push(p);
    }
    return out;
  });
  // The picture that represents a post: its photo, else the first image in its body, else a video poster.
  eleventyConfig.addFilter('cover', (p) => {
    const d = p.data;
    if (d.photos?.length) return d.photos[0].src;
    const m = /!\[[^\]]*\]\((\/media\/[^)\s]+)\)/.exec(p.rawInput || '');
    if (m) return m[1];
    return d.embeds?.find((e) => e.poster)?.poster;
  });
  // A short plain-text summary from the Markdown source.
  eleventyConfig.addFilter('summary', (p, max = 150) => {
    const text = (p.rawInput || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_#>`]/g, '')
      .split(/\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim())
      .find((s) => s.length > 40 && !/^https?:/.test(s)) || '';
    return text.length > max ? text.slice(0, text.lastIndexOf(' ', max)) + '…' : text;
  });
  // Seconds from "01:02:03" for the audio player's duration label.
  eleventyConfig.addFilter('durationLabel', (s) => {
    if (!s) return '';
    const parts = String(s).split(':').map(Number);
    const [h, m] = parts.length === 3 ? parts : [0, parts[0]];
    return `${h * 60 + m} min`;
  });

  return {
    // Input is the repo root so that content/ (posts and pages) and site/pages/ (generated
    // listing pages) both build; .eleventyignore keeps everything else out.
    dir: { input: '.', includes: 'site/_includes', data: 'site/_data', output: '_site' },
    markdownTemplateEngine: false,
    htmlTemplateEngine: 'njk',
  };
}
