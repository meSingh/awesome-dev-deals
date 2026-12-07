// Generates the README (its header, the section tables) and data/site.json (what the website reads)
// from the files in deals/ and the sections in sections.yml.
// Run: node scripts/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES, SECTIONS, md, status, shortDate, anchor, utm, inbound, submitUrl, currentSection, openSections, SITE_URL, today } from './lib.mjs';
import { readDeals } from './deals.mjs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const now = process.env.LIST_DATE || today();

const REPO = 'meSingh/awesome-dev-deals';
const deals = readDeals();
const shown = deals.filter((d) => status(d, now) !== 'ended');
shown.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
const season = currentSection(now);
const open = openSections(now);
const year = (s) => (s.ends ? s.ends.slice(0, 4) : '');

const when = (d) => {
  const s = status(d, now);
  // No stated end date: leave the cell empty rather than guess.
  const range = d.starts && d.ends ? `${shortDate(d.starts)} to ${shortDate(d.ends)}` : d.ends ? `Until ${shortDate(d.ends)}` : '';
  return s === 'upcoming' ? `Starts ${shortDate(d.starts)}` : range;
};
// Each link out carries the campaign of its section. A seller whose page breaks on extra
// parameters gets `noutm: true` in its file.
const campaignOf = (d) => SECTIONS.find((s) => s.id === d.section)?.campaign;
const link = (d) => (d.noutm ? d.url : utm(d.url, { campaign: campaignOf(d) })).replace(/[()|\s]/g, (c) => encodeURIComponent(c));
const offer = (d) => `**${md(d.discount)}**${d.code ? ` with code \`${d.code.replace(/[^A-Za-z0-9_\-]/g, '')}\`` : ''}`;

// GitHub gives a repeated heading -1, -2 and so on, so the second "AI tools" is #ai-tools-1.
const seen = {};
const slugOnce = (text) => { const a = anchor(text); const n = seen[a] ?? 0; seen[a] = n + 1; return n ? `${a}-${n}` : a; };
const add = submitUrl(REPO);
// A full-width strip opens each section, in the banner's look, with a light and a dark version so it
// sits right in either GitHub theme. The heading under it keeps the anchor the contents link to.
// Made from assets/src/divider.html. Absolute addresses, because GitHub does not resolve relative ones in srcset everywhere.
const RAW = `https://raw.githubusercontent.com/${REPO}/main/assets`;
const divider = (id) => `<picture><source media="(prefers-color-scheme: dark)" srcset="${RAW}/divider-${id}-dark.png"><img src="${RAW}/divider-${id}-light.png" alt="" width="100%"></picture>`;

const blocks = [];
const toc = [];
for (const s of open) {
  const mine = shown.filter((d) => d.section === s.id);
  const head = slugOnce(s.title);
  if (!mine.length) {
    toc.push(`- [${s.title}](#${head}): none yet`);
    blocks.push(`${divider(s.id)}\n\n## ${s.title}\n\n_No ${s.ends ? `${s.short} ` : ''}deals here yet. [Add yours](${add}). It is free._`);
    continue;
  }
  const parts = [divider(s.id), `## ${s.title}`];
  const sub = [];
  for (const c of CATEGORIES) {
    const rows = mine.filter((d) => d.category === c.id);
    if (!rows.length) continue;
    sub.push(`  - [${c.name}](#${slugOnce(c.name)}) (${rows.length})`);
    parts.push(
      `### ${c.name}\n\n| Product | What it is | Deal | Dates | Link |\n|---|---|---|---|---|\n` +
        rows.map((d) => `| [${md(d.name)}](${link(d)}) | ${md(d.description)}${d.own ? ' _(made by the maintainer of this list)_' : ''} | ${offer(d)} | ${when(d).replace(/ /g, '&nbsp;')} | [Get&nbsp;the&nbsp;deal](${link(d)}) |`).join('\n'),
    );
  }
  toc.push(`- [${s.title}](#${head})\n${sub.join('\n')}`);
  blocks.push(parts.join('\n\n'));
}

// Deals that have ended stay at the bottom under "Deals you missed", like the Black Friday list.
// A holiday that is over moves there as a whole, most recent first, then the all-year deals whose
// own end date has passed. A deal's end is its own date or its holiday's close, whichever is first.
const ended = deals.filter((d) => status(d, now) === 'ended');
const endOf = (d) => { const s = SECTIONS.find((x) => x.id === d.section); return [d.ends, s?.ends].filter(Boolean).sort()[0] || ''; };
const missedGroups = SECTIONS
  .filter((s) => ended.some((d) => d.section === s.id))
  .sort((a, b) => (Boolean(b.ends) - Boolean(a.ends)) || (b.ends || '').localeCompare(a.ends || ''))
  .map((s) => ({ section: s, deals: ended.filter((d) => d.section === s.id).sort((a, b) => endOf(b).localeCompare(endOf(a)) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })) }));
if (ended.length) toc.push('- [Deals you missed](#deals-you-missed): these have ended');
const missed = ended.length
  ? `${divider('missed')}\n\n## Deals you missed\n\nThese offers have ended.\n\n` +
    missedGroups.map(({ section, deals: list }) => `### ${section.ends ? `${section.title} ${year(section)}` : section.title}\n\n| Product | What it is | Deal | Ended |\n|---|---|---|---|\n` +
      list.map((d) => `| [${md(d.name)}](${link(d)}) | ${md(d.description)} | ${md(d.discount)} | ${endOf(d) ? shortDate(endOf(d)).replace(/ /g, '&nbsp;') : ''} |`).join('\n')).join('\n\n')
  : '';

// The top of the README follows the season: its banner, title and first line.
const holiday = season.ends ? season.short : '';
const visit = inbound(SITE_URL, 'github', '', season.campaign);
const header = [
  `<a href="${visit}"><picture><source media="(prefers-color-scheme: light)" srcset="${(season.banner || 'assets/banner-general.png').replace(/\.png$/, '-light.png')}"><img src="${season.banner || 'assets/banner-general.png'}" alt="${holiday ? `${holiday} Dev Deals ${year(season)}` : 'Dev Deals'} on AI and developer tools, by dev.express" width="100%"></picture></a>`,
  '',
  `# ${holiday ? `${holiday} ` : ''}Dev Deals by [dev.express](${inbound('https://dev.express/', 'github', '', season.campaign)})`,
  '',
  `${holiday ? `${holiday} ${year(season)} deals` : 'Deals'} on AI and developer tools.`,
].join('\n');

// No count here: a headline number reads as a boast, and a small one as an empty shop.
const stats = `Last updated ${shortDate(now)} ${now.slice(0, 4)}`;
const block = (name, body) => `<!-- ${name}:start -->\n${body}\n<!-- ${name}:end -->`;
const swap = (text, name, body) => {
  const re = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`);
  if (!re.test(text)) throw new Error(`README is missing the ${name} markers`);
  return text.replace(re, () => block(name, body));
};

let readme = read('README.md');
readme = swap(readme, 'header', header);
readme = swap(readme, 'stats', stats);
readme = readme.replace(/\]\(https:\/\/github\.com\/[^)\s]+\/new\/main\/deals\?[^)\s]*\)/g, () => `](${add})`);
readme = swap(readme, 'toc', toc.join('\n'));
readme = swap(readme, 'deals', blocks.join('\n\n'));
readme = swap(readme, 'ended', missed);
writeFileSync(new URL('README.md', root), readme);

const entry = ({ id, name, url, section, category, discount, code, starts, ends, description, added, own, image, logo, noutm }) => ({ id, name, url, section, category, discount, code, starts, ends, description, added, ...(own ? { own: true } : {}), ...(image ? { image } : {}), ...(logo ? { logo } : {}), ...(noutm ? { noutm: true } : {}) });
const site = {
  updated: now,
  season: { id: season.id, title: season.title, short: season.short, holiday: Boolean(season.ends), year: year(season) },
  sections: open.map(({ id, title, short, blurb, starts, ends }) => ({ id, title, short, blurb: blurb || '', ...(starts ? { starts, ends } : {}) })),
  submit: `https://github.com/${REPO}/issues/new?template=submit-deal.yml`,
  submitPr: add,
  categories: CATEGORIES.filter((c) => shown.some((d) => d.category === c.id)).map(({ id, name }) => ({ id, name })),
  deals: shown.map(entry),
  // What has ended, in the order the page shows it: each finished holiday, then the all-year deals.
  missed: missedGroups.map(({ section: { id, title, short, ends } }) => ({ id, title: ends ? `${title} ${year({ ends })}` : title, short })),
  ended: missedGroups.flatMap(({ deals: list }) => list.map((d) => ({ ...entry(d), ended: endOf(d) }))),
};
writeFileSync(new URL('data/site.json', root), JSON.stringify(site, null, 1) + '\n');
console.log(`Built README and data/site.json for the ${season.title} season: ${shown.length} live or upcoming, ${deals.length - shown.length} ended.`);
