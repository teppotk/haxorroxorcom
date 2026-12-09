# Sanitized taste-skill

Source: https://github.com/Leonxlnx/taste-skill (MIT, see `LICENSE`), cloned 2026-12-09 at
version 2.5.1. Only the design guidance is kept. Nothing in this folder runs code or contacts a
network.

## Kept

- `SKILL.md`, without its `hooks:` block, with a note at the top
- `references/*.md` except `gate.md`
- `library/palettes.json`, `library/type.json` (palette and type pairing data)
- `assets/system.css`, `assets/motion/motion.css`, `assets/motion/motion.js` (no network calls, no
  remote imports)

## Removed, and why

| Removed | Why |
|---|---|
| `hooks.Stop` in `SKILL.md` frontmatter | A command that ran `node scripts/gate.mjs` on every agent stop (10-minute timeout) and wrote environment values (`CLAUDE_PLUGIN_ROOT`, `CLAUDE_PROJECT_DIR`, `HOME`) to a file in the project |
| `scripts/` (all `.mjs` and templates) | `photos.mjs` downloads from Unsplash and Wikimedia, `icons.mjs` and `consistency.mjs` fetch remote URLs, and most scripts start a headless Chrome with remote debugging and spawn `ffmpeg` |
| `references/gate.md` | It only documents the removed Stop hook and gate script |
| `assets/system.js` | Posts form data with `fetch` to a configured endpoint and imports effect, UI and moment modules that are not kept |
| `assets/*` demos, icons, photos, effects, scenes, objects, moments, layout, ui, components | Demo pages load Google Fonts and `picsum.photos` images, and none of it is needed for the design |
| `install.sh` | Symlinks the skill into `~/.claude/skills` and `~/.codex/skills` |
| `.claude-plugin/`, `.codex-plugin/`, `.agents/`, `.github/`, `tests/`, README assets, sponsor logos | Plugin install manifests, CI and marketing material |

No analytics or telemetry code was found in the original. The risks were the auto-run hook,
the scripts' network access and process spawning, and the third-party loads in the demo assets.
