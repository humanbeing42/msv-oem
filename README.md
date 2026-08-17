# Markdown viewer — Massive OEM assignment

A plain viewer for the markdown answers. Documentation-style layout: sidebar
table of contents on the left, the rendered markdown on the right, sections
collapsible.

The markdown is rendered exactly as written. Nothing is rewritten, summarised
or added.

## Pages

| Page | Contents |
|---|---|
| `index.html` | Contents |
| `part-1-strategic-fit.html` | The five strategic-fit documents, one collapsible section each |
| `part-2-contacts.html` | The Part 2 contacts document, split into its own sections |
| `part-3-ranking.html` | The Part 3 ranking document |
| `research/*.html` | 40 supporting documents — dossiers, gap diagnosis, contact longlists, validation |
| `research/logbook-*.html` | Project logbook, actionable task list, EV industry glossary |

Every page is **self-contained**: the CSS is inlined and there are no external
fonts, scripts or requests. Any single `.html` file can be copied out on its own
and it will still render. They open by double-clicking — no server, no internet.

## Build

```bash
npm install
npm run build     # rebuild docs/ from content/
npm run sync      # re-copy markdown from ../Populated/... first, then build
npm run serve     # preview at http://localhost:4321
```

Edit the markdown in `content/`, then rebuild. `docs/` is generated — never edit
it by hand.

```
content/           markdown (source of truth)
  answer/          Part 2 and Part 3
  research/<oem>/  nine documents per OEM, including strategic-fit (Part 1)
  logbook/         logbook, task list and glossary (synced from the project root)
assets/docs.css    the stylesheet, inlined into every page at build time
build.mjs          the generator
docs/              generated site
```

## Sharing

The document contains contact information, so choose deliberately.

**Private — send the folder.** Zip `docs/` and send it. The recipient unzips
and opens `index.html`. Nothing is published anywhere.

```powershell
Compress-Archive -Path docs\* -DestinationPath Massive-OEM-Answers.zip -Force
```

**Public link — GitHub Pages.** Anything pushed to a public repository is
readable by anyone who finds it, and Pages sites can be indexed by search
engines. Only do this if you are comfortable with the contact names being
public. (The pages carry `noindex`, which discourages but does not prevent
indexing.)

Published at **https://humanbeing42.github.io/msv-oem/** from
`https://github.com/humanbeing42/msv-oem` (Settings → Pages → Deploy from a
branch → `main` / `/docs`).

To update the live site after editing markdown in `content/`:

```bash
npm run build
git add -A && git commit -m "update" && git push
```

The site is unlisted, not protected: every page carries a `noindex` meta tag and
`docs/robots.txt` disallows crawlers, but anyone with the URL can read it.

Pages from a *private* repository requires a paid GitHub plan. If you need a
private link rather than a private file, Netlify or Cloudflare Pages with
password protection is the usual route — also paid.

**PDF.** Open any page and press Ctrl+P. Collapsed sections are expanded
automatically before printing, so nothing is lost.
