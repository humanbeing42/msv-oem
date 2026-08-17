/* ============================================================
   Markdown viewer — static site builder
   ------------------------------------------------------------
   node build.mjs          build docs/ from content/
   node build.mjs --sync   re-copy the markdown out of the
                           research folder first, then build

   Renders the markdown as written. Nothing is rewritten,
   summarised or added. Every page is self-contained HTML
   (CSS inlined) so the folder works from file:// as well as
   from a web server.
   ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'docs');
const SOURCE = path.resolve(ROOT, '..', 'Populated', 'OEM_Research_Files_Populated_2026-08-15');

const SITE_TITLE = 'Massive — OEM Partnership Assignment';
const SITE_SUB = 'Answers and supporting research';

/* ---------- OEMs, in the order the documents use them ------ */

const OEMS = [
  { id: 'tvs',   name: 'TVS Motor Company', aliases: ['TVS_Motor_Company'] },
  { id: 'vida',  name: 'Hero VIDA',         aliases: ['Hero_VIDA'] },
  { id: 'river', name: 'River Mobility',    aliases: ['River_Mobility', 'River'] },
  { id: 'kia',   name: 'Kia India',         aliases: ['Kia_India'] },
  { id: 'bmw',   name: 'BMW India',         aliases: ['BMW_India'] },
];

const DOC_TYPES = [
  { match: '_Strategic_Fit',                  slug: 'strategic-fit',      title: 'Strategic Fit' },
  { match: '_Research_File',                  slug: 'base-research',      title: 'Base Research File' },
  { match: '_Deep_Dive_Research_Dossier',     slug: 'deep-dive-dossier',  title: 'Deep-Dive Research Dossier' },
  { match: '_Charging_Gap_Diagnosis',         slug: 'gap-diagnosis',      title: 'Charging Gap Diagnosis' },
  { match: '_Problem_Ownership_Map',          slug: 'problem-ownership',  title: 'Problem Ownership Map' },
  { match: '_Massive_Partnership_Hypothesis', slug: 'hypothesis',         title: 'Partnership Hypothesis' },
  { match: '_Contact_Longlist_Task10',        slug: 'contact-longlist',   title: 'Contact Longlist' },
  { match: '_Contact_Validation_Task11',      slug: 'contact-validation', title: 'Contact Validation' },
  { match: '_Final_Two_Contacts_Task12',      slug: 'final-two',          title: 'Final Two Contacts' },
];

/* Process documents, kept alongside the project rather than in the research folder. */
const PROJECT_ROOT = path.resolve(ROOT, '..');
const LOGBOOK = [
  { name: 'logbook.md',   src: 'Shaurya_Logbook_Massive_OEM_Assignment_Process.md', title: 'Project Logbook',      levels: [1] },
  { name: 'task-list.md', src: 'Massive OEM Assignment — Actionable Task List.md',  title: 'Actionable Task List', levels: [2] },
  { name: 'glossary.md',  src: 'EV_Industry_Glossary.md',                           title: 'EV Industry Glossary', levels: [1], keepTitle: true },
];

/* ---------- helpers ---------------------------------------- */

const esc = (s) => String(s).replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mkdir = (d) => fs.mkdirSync(d, { recursive: true });
const write = (f, s) => { mkdir(path.dirname(f)); fs.writeFileSync(f, s); };
const read = (f) => fs.readFileSync(f, 'utf8');
const exists = (f) => fs.existsSync(f);

const slug = (s) => String(s).toLowerCase()
  .replace(/[^\w\s-]/g, ' ').trim().replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'section';

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

marked.setOptions({ gfm: true, breaks: false });

function md2html(src) {
  return marked.parse(src)
    .replace(/<table>/g, '<div class="tablewrap"><table>')
    .replace(/<\/table>/g, '</table></div>');
}

/** Normalise a block of markdown so its top heading level renders as h3. */
function normaliseHeadings(md) {
  const levels = [...md.matchAll(/^(#{1,6})\s+\S/gm)].map((m) => m[1].length);
  if (!levels.length) return md;
  const shift = 3 - Math.min(...levels);
  if (shift === 0) return md;
  return md.replace(/^(#{1,6})(\s+\S)/gm, (_, h, rest) => '#'.repeat(Math.min(6, Math.max(1, h.length + shift))) + rest);
}

/** Strip a leading `# Title` and hand it back separately. */
function takeTitle(md, fallback) {
  const m = md.match(/^\s*#\s+(.+?)\s*$/m);
  if (m && md.slice(0, m.index).trim() === '') {
    return { title: m[1].replace(/\*\*/g, '').trim(), body: md.slice(m.index + m[0].length) };
  }
  return { title: fallback, body: md };
}

/**
 * Cut a markdown document into collapsible sections at the given
 * heading levels. Returns { title, sections: [{id, title, md}] }.
 */
function cut(md, levels, fallbackTitle, keepTitle) {
  const t = keepTitle ? { title: fallbackTitle, body: md } : takeTitle(md, fallbackTitle);
  const pattern = new RegExp(`^(#{${Math.min(...levels)},${Math.max(...levels)}})\\s+(.+)$`, 'gm');
  const marks = [];
  let m;
  while ((m = pattern.exec(t.body))) {
    if (levels.includes(m[1].length)) marks.push({ index: m.index, end: m.index + m[0].length, title: m[2].replace(/\*\*/g, '').trim() });
  }
  if (!marks.length) return { title: t.title, sections: [{ id: 'document', title: t.title, md: t.body }] };

  const used = new Set();
  const sections = marks.map((mk, i) => {
    const body = t.body.slice(mk.end, i + 1 < marks.length ? marks[i + 1].index : t.body.length);
    let id = slug(mk.title);
    while (used.has(id)) id += '-x';
    used.add(id);
    return { id, title: mk.title, md: body };
  });

  const lead = t.body.slice(0, marks[0].index).trim();
  if (lead) sections.unshift({ id: 'intro', title: 'Introduction', md: lead });
  return { title: t.title, sections };
}

/* ---------- 1. sync ---------------------------------------- */

function sync() {
  if (!exists(SOURCE)) { console.error(`! source folder missing: ${SOURCE}\n  building from existing content/`); return; }
  fs.rmSync(CONTENT, { recursive: true, force: true });
  const files = walk(SOURCE);
  const origins = {};
  const rel = (f) => path.relative(SOURCE, f).replace(/\\/g, '/');
  let n = 0;

  for (const f of files) {
    if (!f.endsWith('.md')) continue;
    const base = path.basename(f);
    const oem = OEMS.find((o) => o.aliases.some((a) => base.startsWith(a + '_')));
    if (!oem) continue;
    const type = DOC_TYPES.find((t) => base.includes(t.match));
    if (!type) continue;
    const dest = `research/${oem.id}/${type.slug}.md`;
    write(path.join(CONTENT, dest), fs.readFileSync(f));
    origins[dest] = rel(f); n++;
  }

  for (const [name, needle] of [['part-02-contacts.md', 'Part_02_OEM_Contacts'], ['part-03-priority.md', 'Part_03_Overall_Priority']]) {
    const src = files.find((f) => f.includes(needle));
    if (src) { write(path.join(CONTENT, 'answer', name), fs.readFileSync(src)); origins[`answer/${name}`] = rel(src); n++; }
  }

  for (const d of LOGBOOK) {
    const src = path.join(PROJECT_ROOT, d.src);
    if (exists(src)) { write(path.join(CONTENT, 'logbook', d.name), fs.readFileSync(src)); origins[`logbook/${d.name}`] = d.src; n++; }
    else console.error(`  ! logbook file not found: ${d.src}`);
  }

  const xlsx = files.find((f) => f.endsWith('.xlsx'));
  if (xlsx) { write(path.join(CONTENT, 'files', path.basename(xlsx)), fs.readFileSync(xlsx)); n++; }

  write(path.join(CONTENT, 'origins.json'), JSON.stringify(origins, null, 2));
  console.log(`  synced ${n} files into content/`);
}

/* ---------- 2. page shell ---------------------------------- */

const CSS = read(path.join(ROOT, 'assets', 'docs.css'));

const FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0f7a52"/><path d="M18.4 5 9 18h5.6L13.2 27 23 13.4h-5.7z" fill="#fff"/></svg>'
);

const SCRIPT = `
(function(){
  var page = document.querySelector('.page'); if(!page) return;
  function all(){ return page.querySelectorAll('details.sec'); }
  var ex = document.getElementById('expandAll'), co = document.getElementById('collapseAll');
  if(ex) ex.onclick = function(){ all().forEach(function(d){ d.open = true; }); };
  if(co) co.onclick = function(){ all().forEach(function(d){ d.open = false; }); };
  // a link to a collapsed section should open it
  function openHash(){
    var h = location.hash.slice(1); if(!h) return;
    var el = document.getElementById(h); if(!el) return;
    if(el.tagName === 'DETAILS') el.open = true;
    var p = el.closest && el.closest('details'); while(p){ p.open = true; p = p.parentElement.closest('details'); }
    el.scrollIntoView();
  }
  window.addEventListener('hashchange', openHash); openHash();
  // never print a collapsed section
  var pre = [];
  window.addEventListener('beforeprint', function(){
    pre = []; all().forEach(function(d){ pre.push(d.open); d.open = true; });
  });
  window.addEventListener('afterprint', function(){
    all().forEach(function(d,i){ if(pre.length) d.open = pre[i]; });
  });
})();`;

/* nav is an array of { href, title, current, children:[{href,title,on}], subgroups:[...] } */
function renderNav(nav, depth) {
  const up = '../'.repeat(depth);
  const item = (g) => {
    const kids = (g.children || []).map((c) => `<li><a href="${up}${c.href}"${c.on ? ' class="on"' : ''}>${esc(c.title)}</a></li>`).join('');
    const subs = (g.subgroups || []).map((s) => `
        <details class="sub"${s.open ? ' open' : ''}>
          <summary><span class="chev"></span><span class="lbl">${esc(s.title)}</span></summary>
          <ul>${s.children.map((c) => `<li><a href="${up}${c.href}"${c.on ? ' class="on"' : ''}>${esc(c.title)}</a></li>`).join('')}</ul>
        </details>`).join('');
    return `
      <details class="group${g.current ? ' current' : ''}"${g.open ? ' open' : ''}>
        <summary><span class="chev"></span><span class="lbl">${g.href ? `<a href="${up}${g.href}" style="color:inherit">${esc(g.title)}</a>` : esc(g.title)}</span></summary>
        ${kids ? `<ul>${kids}</ul>` : ''}${subs}
      </details>`;
  };
  return `<nav class="nav">${nav.map(item).join('')}</nav>`;
}

function shell({ title, heading, eyebrow, source, nav, depth, sectionsHtml, sectionCount, intro }) {
  const up = '../'.repeat(depth);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="${FAVICON}">
<style>${CSS}</style>
</head>
<body>
<input type="checkbox" id="menu" class="menutoggle" hidden>
<div class="menubar"><label for="menu">☰&nbsp; Contents</label><span class="now">${esc(heading)}</span></div>
<div class="layout">
  <aside class="sidebar">
    <div class="brand"><a href="${up}index.html"><span class="t">${esc(SITE_TITLE)}</span><span class="s">${esc(SITE_SUB)}</span></a></div>
    ${renderNav(nav, depth)}
    <p class="navnote">Rendered from the original markdown files. Nothing has been edited or summarised.</p>
  </aside>
  <main class="main">
    <div class="page">
      <header class="pagehead">
        ${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}
        <h1>${esc(heading)}</h1>
        ${source ? `<p class="src">${esc(source)}</p>` : ''}
      </header>
      ${intro || ''}
      ${sectionCount ? `<div class="toolbar">
        <button type="button" id="expandAll">Expand all</button>
        <button type="button" id="collapseAll">Collapse all</button>
        <span class="count">${sectionCount} section${sectionCount === 1 ? '' : 's'} &middot; Ctrl+P to save as PDF</span>
      </div>` : ''}
      ${sectionsHtml || ''}
    </div>
  </main>
</div>
<script>${SCRIPT}</script>
</body>
</html>`;
}

function renderSections(sections, openFirstOnly) {
  return sections.map((s, i) => `
      <details class="sec" id="${s.id}"${!openFirstOnly || i === 0 ? ' open' : ''}>
        <summary><span class="chev"></span><h2>${esc(s.title)}</h2></summary>
        <div class="secbody prose">${md2html(normaliseHeadings(s.md))}</div>
      </details>`).join('');
}

/* ---------- 3. assemble the pages -------------------------- */

console.log('markdown viewer');
if (process.argv.includes('--sync')) sync();

const origins = exists(path.join(CONTENT, 'origins.json')) ? JSON.parse(read(path.join(CONTENT, 'origins.json'))) : {};
const originOf = (k) => origins[k] || k;

/* --- Part 1: the five strategic-fit documents, one section each --- */
function buildPart1() {
  const sections = [];
  const sources = [];
  for (const o of OEMS) {
    const f = path.join(CONTENT, 'research', o.id, 'strategic-fit.md');
    if (!exists(f)) continue;
    const t = takeTitle(read(f), o.name);
    sections.push({ id: o.id, title: t.title, md: t.body, navTitle: o.name });
    sources.push(originOf(`research/${o.id}/strategic-fit.md`));
  }
  return { sections, source: `${sources.length} files · ${sources.map((s) => path.basename(s)).join(' · ')}` };
}

/* --- Part 2 and Part 3: rendered straight from their own file --- */
function buildCutPage(file, levels, fallback) {
  const key = `answer/${path.basename(file)}`;
  const c = cut(read(path.join(CONTENT, file)), levels, fallback);
  return { ...c, source: path.basename(originOf(key)) };
}

const P1 = buildPart1();
const P2 = exists(path.join(CONTENT, 'answer/part-02-contacts.md')) ? buildCutPage('answer/part-02-contacts.md', [1], 'Part 2') : null;
const P3 = exists(path.join(CONTENT, 'answer/part-03-priority.md')) ? buildCutPage('answer/part-03-priority.md', [1, 2], 'Part 3') : null;

const PARTS = [
  { href: 'part-1-strategic-fit.html', short: 'Part 1', title: 'Part 1 — Strategic Fit', desc: 'Why a relationship with each of the five OEMs makes sense for Massive.', sections: P1.sections, source: P1.source, navTitles: true },
  { href: 'part-2-contacts.html',      short: 'Part 2', title: 'Part 2 — Contacts, Ranked', desc: 'Two people to contact at each OEM, ranked, with the angle to open on.', sections: P2 ? P2.sections : [], source: P2 ? P2.source : '' },
  { href: 'part-3-ranking.html',       short: 'Part 3', title: 'Part 3 — Overall Priority', desc: 'Which relationship to pursue first, across all five.', sections: P3 ? P3.sections : [], source: P3 ? P3.source : '' },
];

/* --- research appendix --- */
const RESEARCH = OEMS.map((o) => ({
  ...o,
  docs: DOC_TYPES
    .filter((t) => t.slug !== 'strategic-fit' && exists(path.join(CONTENT, 'research', o.id, `${t.slug}.md`)))
    .map((t) => ({ ...t, href: `research/${o.id}-${t.slug}.html`, file: path.join(CONTENT, 'research', o.id, `${t.slug}.md`), key: `research/${o.id}/${t.slug}.md` })),
})).filter((o) => o.docs.length);

const LOGBOOK_DOCS = LOGBOOK
  .filter((d) => exists(path.join(CONTENT, 'logbook', d.name)))
  .map((d) => ({ ...d, href: `research/logbook-${d.name.replace(/\.md$/, '')}.html`, file: path.join(CONTENT, 'logbook', d.name), key: `logbook/${d.name}` }));

/* --- the sidebar, rebuilt per page so the current item highlights --- */
function navFor(currentHref, currentSection) {
  const groups = PARTS.map((p) => ({
    href: p.href,
    title: p.title,
    current: currentHref === p.href,
    open: currentHref === p.href,
    children: p.sections.map((s) => ({
      href: `${p.href}#${s.id}`,
      title: s.navTitle || s.title,
      on: currentHref === p.href && currentSection === s.id,
    })),
  }));

  const inResearch = currentHref.startsWith('research/');
  groups.push({
    title: 'Research appendix',
    open: inResearch,
    current: inResearch,
    subgroups: [
      ...RESEARCH.map((o) => ({
        title: o.name,
        open: o.docs.some((d) => d.href === currentHref),
        children: o.docs.map((d) => ({ href: d.href, title: d.title, on: d.href === currentHref })),
      })),
      ...(LOGBOOK_DOCS.length ? [{
        title: 'Logbook',
        open: LOGBOOK_DOCS.some((d) => d.href === currentHref),
        children: LOGBOOK_DOCS.map((d) => ({ href: d.href, title: d.title, on: d.href === currentHref })),
      }] : []),
    ],
  });
  return groups;
}

/* ---------- 4. write everything ---------------------------- */

// retries: on Windows a preview server or file indexer can briefly hold docs/
fs.rmSync(OUT, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 });
mkdir(OUT);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
// unlisted: keep the site out of search engines (every page also carries a noindex meta tag)
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

function buildAll() {
  // contents page
  const cards = PARTS.map((p) => `
      <li><a href="${p.href}"><span class="t">${esc(p.title)}</span><span class="d">${esc(p.desc)}</span></a></li>`).join('');
  const extra = `
      <li><a href="${RESEARCH[0] ? RESEARCH[0].docs[0].href : '#'}"><span class="t">Research appendix</span><span class="d">${RESEARCH.reduce((n, o) => n + o.docs.length, 0)} supporting documents — dossiers, gap diagnosis, contact longlists and validation. Optional reading.</span></a></li>
      ${LOGBOOK_DOCS.length ? `<li><a href="${LOGBOOK_DOCS[0].href}"><span class="t">Logbook</span><span class="d">${LOGBOOK_DOCS.map((d) => d.title).join(' · ')} — how the work was actually done.</span></a></li>` : ''}`;

  write(path.join(OUT, 'index.html'), shell({
    title: SITE_TITLE,
    heading: SITE_TITLE,
    eyebrow: 'Contents',
    nav: navFor('index.html'),
    depth: 0,
    intro: `<div class="prose"><p>${esc(SITE_SUB)}. The three answers are below; the research behind them is in the appendix.</p></div>
      <ul class="cards">${cards}${extra}</ul>`,
  }));

  // the three answer pages
  for (const p of PARTS) {
    if (!p.sections.length) continue;
    write(path.join(OUT, p.href), shell({
      title: `${p.title} — ${SITE_TITLE}`,
      heading: p.title,
      eyebrow: p.short,
      source: p.source,
      nav: navFor(p.href),
      depth: 0,
      sectionsHtml: renderSections(p.sections, p.sections.length > 3),
      sectionCount: p.sections.length,
    }));
  }

  // research appendix
  for (const o of RESEARCH) {
    for (const d of o.docs) {
      const c = cut(read(d.file), [1, 2], d.title);
      write(path.join(OUT, d.href), shell({
        title: `${o.name} — ${d.title}`,
        heading: c.title,
        eyebrow: `${o.name} · Research appendix`,
        source: path.basename(originOf(d.key)),
        nav: navFor(d.href),
        depth: 1,
        sectionsHtml: renderSections(c.sections, c.sections.length > 3),
        sectionCount: c.sections.length,
      }));
    }
  }
  for (const d of LOGBOOK_DOCS) {
    const c = cut(read(d.file), d.levels, d.title, d.keepTitle);
    write(path.join(OUT, d.href), shell({
      title: `${d.title} — ${SITE_TITLE}`,
      heading: c.title,
      eyebrow: 'Logbook · Research appendix',
      source: path.basename(originOf(d.key)),
      nav: navFor(d.href),
      depth: 1,
      sectionsHtml: renderSections(c.sections, c.sections.length > 3),
      sectionCount: c.sections.length,
    }));
  }

  // pass the spreadsheet through
  const filesDir = path.join(CONTENT, 'files');
  if (exists(filesDir)) for (const f of fs.readdirSync(filesDir)) write(path.join(OUT, 'files', f), fs.readFileSync(path.join(filesDir, f)));
}

buildAll();
console.log(`  built ${walk(OUT).filter((f) => f.endsWith('.html')).length} pages into docs/`);
