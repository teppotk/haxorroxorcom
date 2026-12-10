# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

The Haxor & Roxor site (a Helsinki house and techno DJ duo), moved off Tumblr: the haxorroxor.com Tumblr is scraped into Markdown, rebuilt with Eleventy in a new design, and published with GitHub Pages from `https://github.com/teppotk/haxorroxorcom.git`.

## Commands

```bash
npm ci                        # install (Node 22+)
npm run build                 # Eleventy -> _site/ (path prefix "/")
npm start                     # dev server with reload
npm run check                 # after a build: internal links resolve, nothing loads from another host, no Tumblr URLs
npm run scrape                # fetch posts that are not in content/posts yet
node scripts/scrape.mjs --force   # re-scrape and OVERWRITE every post file (loses hand edits)
npx eleventy --pathprefix=/haxorroxorcom/   # build as served at teppotk.github.io/haxorroxorcom/

# screenshots at 1440, 1024, 768 and 390 (real phone emulation, full page):
python3 -m http.server 8765 --bind 127.0.0.1 --directory _site &
node scripts/shoot.mjs <out-dir> http://127.0.0.1:8765/ http://127.0.0.1:8765/podcast/
```

There are no unit tests; `npm run check` plus screenshots are the verification. CI (`.github/workflows/pages.yml`) runs the check, then builds with the repository variable `PATH_PREFIX` (default `/haxorroxorcom/`) and deploys to Pages on every push to `main`.

## Architecture

- **Content is Markdown, always.** Every post is `content/posts/YYYY-MM-DD-<slug>.md`; static pages are `content/pages/*.md`. New content goes in as `.md` files too, never as HTML pages or JSON. Post front matter: `title`, `date`, `tumblr_id`, `slug`, `tumblr_type`, `tags`, and when present `episode`, `audio`, `duration`, `photos` (local src, width, height), `photo_link`, `embeds` (YouTube id plus local poster), `original_url`. Images live in `content/media/<tumblr_id>/` and are served at `/media/...`.
- **Content and design are separate.** `content/` is the data, `site/` is the design: `site/_includes/layouts` (base, post, page), `site/_includes/partials` (player, year-list), `site/pages` (home, podcast, archive, `/tagged/<tag>/`, redirect pages, 404), `site/assets` (one `site.css`, one `site.js`), `site/_data/site.json` (links, redirects). Eleventy's input is the repo root; `.eleventyignore` keeps `vendor/`, `scripts/` and docs out.
- **Old URLs keep working.** Posts are built at their Tumblr permalink `/post/<tumblr_id>/<slug>/`, set in `content/posts/posts.11tydata.js`. `eleventy.config.js` builds a `redirects` collection: a meta-refresh page for every short `/post/<id>/` URL, and the old theme shortcuts in `site.json` (`/mixes`, `/itunes`, `/podcastrss`, ...). `/tagged/<tag>/`, `/archive/`, `/contact/` and `/podcastinfo/` exist as on Tumblr.
- **Podcast audio** comes from the FeedBurner feed: `scrape.mjs` maps each post to its HRP episode number (from the slug, or `EPISODE_BY_SLUG` for slugs that don't carry it) and stores the direct `feeds.soundcloud.com` mp3, with the feed's podtrac tracking redirect stripped. The `episodes` collection keeps one post per episode number (HRP 001 and 002 had duplicate Tumblr posts). The old mp3 host `void.pp.fi` is dead, and `goo.gl` links are resolved at scrape time.
- **Path prefix.** Templates and Markdown use root-relative URLs (`/media/...`); `HtmlBasePlugin` rewrites them for `--pathprefix`. Don't hard-code `/haxorroxorcom/`, and don't pipe through `| url` as well (that doubles the prefix).

## Rules

- **No third-party requests on page load.** Fonts are self-hosted from `@fontsource-variable/schibsted-grotesk` and `@fontsource-variable/bricolage-grotesque` (copied at build in `eleventy.config.js`). Audio uses `<audio preload="none">` and contacts SoundCloud only on Play. YouTube is a local poster that loads `youtube-nocookie.com` only on a click. No analytics, embeds or CDN scripts. `npm run check` fails the build otherwise.
- **The design follows `vendor/taste-skill/`,** a sanitized copy of github.com/Leonxlnx/taste-skill (see its `SANITIZED.md` for what was removed and why). Use `SKILL.md` and `references/` as guidance only: its scripts, hook and remote assets were removed on purpose; never re-add them or install the upstream skill. Its structure and motion rules apply: one section per screen, equal edges, one button pair, the hero entrance, a hover layer and nothing that moves on scroll. The look deliberately overrides its defaults for a service page, because the owner wants "hot disco" (the first, newsprint version was rejected as too dull). That means a dark club ground (`#0c0a0f`), a hot pink accent, a pink-orange-yellow `--disco` gradient (never violet), Bricolage Grotesque condensed for display with Schibsted Grotesk for text, a turning glow behind the hero cover, an episode ticker, and EQ bars on the playing episode. All tokens are at the top of `site.css`, and every loop stops under reduced motion.
- **Copy voice: terse and confident.** Short statements, no explaining or selling. Owner-set copy: hero title "Haxor & Roxor" (with a hero label of the same name), subtitle "House DJ duo from Helsinki.", home sections "Listen to us in our Podcast." (with every subscription link under it, from `podcastApps` in `site.json`), "Studio." and "Blog.". No counts, episode numbers or year ranges in site copy (more content will come, and copy must not go stale); per-item data labels such as "HRP 013 · 2024" are fine. The owner rejected descriptive copy ("grooving house... from 3-deck studio sets to live nights...") as corny. Don't invent facts: site copy states only what the posts and feed say. This applies to site copy in `site/`; post text in `content/` is the original writing and stays as it is.
- **The ticker stays quiet:** a slim, muted line of genre words with pink dots, not a loud band (the owner asked for it to be toned down).

## Git and GitHub

Personal project: use the **teppotk** gh account and commit identity (`teppotk <7021277+teppotk@users.noreply.github.com>`). Check `gh auth status` and `git config user.email` before pushing.

## Still to do (as of 2026-12-09)

- Point haxorroxor.com's DNS at GitHub Pages, add the custom domain in the repo's Pages settings (a `CNAME` file in `site/assets` is not enough with the Actions deploy), and set the `PATH_PREFIX` variable to `/`.
