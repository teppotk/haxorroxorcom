# haxorroxor.com

Haxor & Roxor, a groovy house and techno DJ duo from Helsinki, Finland: the blog and the Haxor & Roxor Podcast (HRP 001 to 013, 2011 to 2024), moved off Tumblr into Markdown and rebuilt as a static site with [Eleventy](https://www.11ty.dev/), published with GitHub Pages.

```bash
npm ci
npm start          # local preview
npm run build && npm run check
```

- Posts: `content/posts/*.md`, images in `content/media/`
- Pages: `content/pages/*.md`
- Design: `site/`
- Scraper: `scripts/scrape.mjs` (re-run it only to pick up new Tumblr posts)

Episode audio plays from SoundCloud and loads only when you press Play. The site loads nothing from other hosts until then: no analytics, no embeds, self-hosted fonts.
