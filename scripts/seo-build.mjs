// Runs on every Netlify deploy (see netlify.toml). It puts the site's real address into the
// canonical links, Open Graph tags, robots.txt and sitemap.xml.
// The address comes from SITE_URL if you set it, otherwise from Netlify's URL variable,
// which is your custom domain once you add one in Netlify (Domain management).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const site = (process.env.SITE_URL || process.env.URL || '').replace(/\/+$/, '');
if (!site) {
  console.warn('seo-build: no SITE_URL or URL set - leaving placeholders. Set SITE_URL to your domain, e.g. https://helpdesk.example.gov.za');
  process.exit(0);
}

// Pages people may find through search. Everything behind the login is left out on purpose.
const PUBLIC_PAGES = [
  ['/', '1.0', 'monthly'],
  ['/register.html', '0.6', 'yearly'],
  ['/forgot.html', '0.3', 'yearly'],
  ['/privacy.html', '0.4', 'yearly'],
  ['/terms.html', '0.4', 'yearly'],
];

let changed = 0;
for (const f of readdirSync(PUBLIC).filter((n) => n.endsWith('.html'))) {
  const p = join(PUBLIC, f);
  const s = readFileSync(p, 'utf8');
  const out = s.replaceAll('__SITE_URL__', site);
  if (out !== s) { writeFileSync(p, out); changed++; }
}

const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(PUBLIC, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map(([u, pr, cf]) => `  <url><loc>${site}${u}</loc><lastmod>${today}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(PUBLIC, 'robots.txt'), readFileSync(join(PUBLIC, 'robots.txt'), 'utf8').replaceAll('__SITE_URL__', site));
console.log(`seo-build: ${site} written into ${changed} pages, sitemap.xml and robots.txt`);
