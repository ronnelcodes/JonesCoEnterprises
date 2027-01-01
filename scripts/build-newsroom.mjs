// Builds the newsroom from content/newsroom/*.md. No packages needed.
// Run from the project folder: node scripts/build-newsroom.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const SITE = 'https://jonesycoent.com';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const safeUrl = u => /^(https?:\/\/|\/|#|mailto:)/.test(u) ? u : '#';
const noon = d => new Date((d.length === 7 ? d + '-01' : d) + 'T12:00:00Z');
const longDate = d => noon(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', ...(d.length === 7 ? {} : { day: 'numeric' }), timeZone: 'UTC' });

function readStory(file) {
  const raw = readFileSync(`content/newsroom/${file}`, 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: the details at the top must sit between two --- lines.`);
  const s = { slug: slugify(file.replace(/\.md$/, '')) };
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) s[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1');
  }
  if (s.published !== 'true') return null;
  for (const key of ['title', 'date', 'category', 'summary']) if (!s[key]) throw new Error(`${file}: "${key}" is missing.`);
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(s.date) || isNaN(new Date(s.date))) throw new Error(`${file}: the date must look like 2026-12-31, or 2026-12 for a month only.`);
  s.body = m[2].trim();
  s.minutes = Math.max(1, Math.round(s.body.split(/\s+/).length / 220));
  return s;
}

const inline = t => esc(t)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => `<a href="${safeUrl(url)}"${/^http/.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>');

const body = text => text.split(/\n{2,}/).map(block => {
  const b = block.trim();
  if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
  if (/^- /.test(b)) return `<ul>${b.split(/\n(?=- )/).map(l => `<li>${inline(l.slice(2).replace(/\n\s*/g, ' '))}</li>`).join('')}</ul>`;
  return `<p>${inline(b.replace(/\n/g, ' '))}</p>`;
}).join('\n');

function photo(s, sizes, eager) {
  if (!s.image) return '';
  const style = s.image_position ? ` style="object-position:${esc(s.image_position)}"` : '';
  const cls = ['closeted-hearts', 'borrowed-for-the-holidays'].includes(s.image) ? ' class="book"' : s.image.endsWith('-letter') ? ' class="letter"' : '';
  const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  const src = s.image.includes('/') ? `src="${safeUrl(s.image)}"`
    : `src="/assets/images/photos/${esc(s.image)}-1800.webp" srcset="/assets/images/photos/${esc(s.image)}-800.webp 800w, /assets/images/photos/${esc(s.image)}-1800.webp 1800w" sizes="${sizes}"`;
  if (!s.image.includes('/') && !existsSync(`assets/images/photos/${s.image}-1800.webp`)) throw new Error(`${s.slug}: no photo named "${s.image}" in assets/images/photos.`);
  return `<img ${src} alt="${esc(s.image_alt || '')}"${cls}${style} ${load} decoding="async">`;
}
const url = s => `/newsroom/${s.slug}/`;
const meta = s => `<p class="news-meta"><time datetime="${s.date}">${longDate(s.date)}</time><span>${esc(s.category)}</span></p>`;
const card = s => `<article class="news-card" data-division-group="${slugify(s.category)}"><a href="${url(s)}">${photo(s, '(max-width:640px) 100vw, 33vw')}<h3>${esc(s.title)}</h3></a>${meta(s)}<p>${esc(s.summary)}</p></article>`;
const feature = list => `<div class="feature"><article class="feature-lead"><a class="cover" href="${url(list[0])}">${photo(list[0], '(max-width:1000px) 100vw, 62vw', true)}<h3>${esc(list[0].title)}</h3></a>${meta(list[0])}<p>${esc(list[0].summary)}</p></article>
<ul class="stories">${list.slice(1, 5).map(s => `<li><a href="${url(s)}"><h3>${esc(s.title)}</h3></a>${meta(s)}</li>`).join('\n')}</ul></div>`;

const template = readFileSync('scripts/newsroom-template.html', 'utf8');
const page = v => template.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] ?? '');
const imageUrl = s => !s.image ? SITE + '/assets/images/photos/share.jpg' : s.image.startsWith('/') ? SITE + s.image : /^https?:/.test(s.image) ? s.image : `${SITE}/assets/images/photos/${s.image}-1800.webp`;

const all = readdirSync('content/newsroom').filter(f => f.endsWith('.md') && f !== 'README.md').map(readStory).filter(Boolean)
  .sort((a, b) => b.date.localeCompare(a.date) || (b.featured === 'true') - (a.featured === 'true') || a.slug.localeCompare(b.slug));
if (!all.length) throw new Error('No published stories found.');
const lead = all.find(s => s.featured === 'true') || all[0];
const ordered = [lead, ...all.filter(s => s !== lead)];
const categories = [...new Set(all.map(s => s.category))].sort();

rmSync('newsroom', { recursive: true, force: true });
mkdirSync('newsroom', { recursive: true });

writeFileSync('newsroom/index.html', page({
  title: 'Newsroom | JonesyCo Enterprises', description: 'Company updates and stories from the JonesyCo Enterprises brands in books, photography, travel, home fragrance, and community.',
  canonical: `${SITE}/newsroom/`, type: 'website', image: `${SITE}/assets/images/photos/share.jpg`, current: ' aria-current="page"',
  main: `<section class="page-hero"><div class="wrap"><div class="grid"><h1>Newsroom</h1><p class="lede">Company updates and stories from the people, places, and work behind the JonesyCo brands.</p></div></div></section>
<section class="section news-top"><div class="wrap">${feature(ordered)}</div></section>
<section class="section pearl"><div class="wrap"><div class="section-title"><h2>All stories</h2></div>
<div class="filters" role="group" aria-label="Filter stories by topic"><button class="filter" type="button" data-filter="all" aria-pressed="true">All</button>${categories.map(c => `<button class="filter" type="button" data-filter="${slugify(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>
<div class="news-grid">${all.map(card).join('\n')}</div></div></section>
<div class="news-gap"></div>
<section class="wrap"><div class="closing on-dark"><div><h2>Writing about JonesyCo?</h2><p>For interviews, photos, or facts about the company or any of its brands, choose Media on the contact form or email office@jonesycoent.com.</p></div><a class="button light" href="/contact/">Contact us</a></div></section>`
}));

for (const s of all) {
  const more = ordered.filter(x => x !== s).sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
  const outside = /^http/.test(s.link || '');
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: s.title, datePublished: s.date, description: s.summary, image: imageUrl(s), author: { '@type': 'Organization', name: 'JonesyCo Enterprises' }, publisher: { '@type': 'Organization', '@id': SITE + '/#organization', name: 'JonesyCo Enterprises', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/assets/images/favicon-512x512.png' } }, mainEntityOfPage: SITE + url(s) }).replace(/</g, '\\u003c');
  mkdirSync(`newsroom/${s.slug}`, { recursive: true });
  writeFileSync(`newsroom/${s.slug}/index.html`, page({
    title: `${esc(s.title)} | JonesyCo Newsroom`, description: esc(s.summary), canonical: SITE + url(s), type: 'article', image: imageUrl(s), current: '',
    extra: `<script type="application/ld+json">${ld}</script>`,
    main: `<article class="story"><div class="wrap"><header><a class="link" href="/newsroom/">Newsroom</a><h1>${esc(s.title)}</h1><p class="lede">${esc(s.summary)}</p><p class="news-meta"><time datetime="${s.date}">${longDate(s.date)}</time><span>${esc(s.category)}</span><span>${s.minutes} min read</span></p></header>
<figure>${photo(s, '(max-width:1400px) 94vw, 1360px', true)}</figure>
<div class="story-grid"><aside>${s.brand ? `<h2>About this story</h2><p>${esc(s.brand)}</p>` : ''}<p><a href="/contact/">Media contact</a></p></aside><div class="prose">${body(s.body)}
${s.link ? `<div class="actions"><a class="button" href="${safeUrl(s.link)}"${outside ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(s.link_text || 'Learn more')}</a></div>` : ''}</div></div></div></article>
${more.length ? `<section class="section pearl"><div class="wrap"><div class="section-title"><h2>More from the newsroom</h2><a class="link" href="/newsroom/">See all stories</a></div><div class="news-grid">${more.map(card).join('\n')}</div></div></section>` : ''}`,
  }).replace('class="footer on-dark"', more.length ? 'class="footer on-dark flush"' : 'class="footer on-dark"'));
}

// Feed for news readers
writeFileSync('newsroom/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>JonesyCo Newsroom</title><link>${SITE}/newsroom/</link><description>News from JonesyCo Enterprises</description>
${all.slice(0, 30).map(s => `<item><title>${esc(s.title)}</title><link>${SITE}${url(s)}</link><guid>${SITE}${url(s)}</guid><pubDate>${noon(s.date).toUTCString()}</pubDate><description>${esc(s.summary)}</description></item>`).join('\n')}
</channel></rss>
`);

// Latest stories on the homepage, between the two NEWSROOM markers
const home = readFileSync('index.html', 'utf8');
const marked = /<!-- NEWSROOM START -->[\s\S]*?<!-- NEWSROOM END -->/;
if (!marked.test(home)) throw new Error('index.html is missing its NEWSROOM markers.');
writeFileSync('index.html', home.replace(marked, () => `<!-- NEWSROOM START -->${feature(ordered).replace('fetchpriority="high"', 'loading="lazy"')}<!-- NEWSROOM END -->`));

// Sitemap
const map = readFileSync('sitemap.xml', 'utf8').replace(/ *<url><loc>[^<]*\/newsroom\/[^<]*<\/loc><\/url>\n/g, '');
writeFileSync('sitemap.xml', map.replace('</urlset>', [`${SITE}/newsroom/`, ...all.map(s => SITE + url(s))].map(u => `  <url><loc>${u}</loc></url>\n`).join('') + '</urlset>'));
console.log(`Built ${all.length} stories.`);
