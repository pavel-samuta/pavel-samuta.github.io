import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = 'https://pavel-samuta.github.io';
const ROOT = process.cwd();
const SKIP = new Set(['.git', '.github', 'node_modules', 'assets', 'scripts']);
const pages = [];
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) visit(path.join(dir, entry.name));
    } else if (entry.name === 'index.html') {
      pages.push(path.join(dir, entry.name));
    }
  }
}
visit(ROOT);
const entries = [];
const errors = [];
for (const filename of pages.sort()) {
  const relative = path.relative(ROOT, filename).split(path.sep).join('/');
  const pathname = relative === 'index.html' ? '/' : '/' + relative.slice(0, -'index.html'.length);
  const address = BASE + pathname;
  const html = fs.readFileSync(filename, 'utf8');
  const robots = html.match(/<meta\s+name=["']robots["']\s+content=["']([^"']+)["']/i)?.[1] || '';
  if (/\bnoindex\b/i.test(robots)) continue;
  if (/<meta\s+http-equiv=["']refresh["']/i.test(html)) continue;
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
  if (!canonical) { errors.push('Missing canonical: ' + relative); continue; }
  if (canonical !== address) continue; // redirects and aliases must not go into sitemap
  let lastmod;
  try {
    lastmod = execFileSync('git', ['log', '-1', '--format=%cs', '--', relative], {encoding:'utf8'}).trim();
  } catch { lastmod = ''; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) {
    errors.push('Missing Git date: ' + relative);
    continue;
  }
  entries.push({ pathname, address, lastmod });
}
if (errors.length) throw Error(errors.join('\n'));
if (entries.length < 20) throw Error('Suspiciously short sitemap: ' + entries.length);
entries.sort((a,b) => a.pathname === '/' ? -1 : b.pathname === '/' ? 1 : a.pathname.localeCompare(b.pathname));
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  entries.map(({address,lastmod}) => '  <url><loc>' + address + '</loc><lastmod>' + lastmod + '</lastmod></url>').join('\n') +
  '\n</urlset>\n';
fs.writeFileSync('sitemap.xml', xml);
const check = fs.readFileSync('robots.txt','utf8');
if (!check.includes('Sitemap: '+BASE+'/sitemap.xml')) throw Error('robots.txt is missing sitemap directive');
const mustHave='/articles/import-substitution-industrial-knives-reverse-engineering/';
if (!entries.some(x=>x.pathname===mustHave)) throw Error('Missing priority article');
console.log('Generated sitemap with '+entries.length+' canonical, indexable HTML pages');
