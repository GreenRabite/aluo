// Filter the current snapshot without adding new titles or fetching metadata.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const minimumVotes = 20000;
const catalog = read('titles.json');
const grouped = read('franchises.json');
const previousCount = catalog.titles.length;
catalog.titles = catalog.titles.filter(title => title.scored_by >= minimumVotes);
for (const type of ['Movie', 'TV']) {
  catalog.titles.filter(title => title.type === type)
    .sort((a, b) => b.score - a.score || b.scored_by - a.scored_by || a.imdb_id.localeCompare(b.imdb_id))
    .forEach((title, index) => { title.selection_rank = index + 1; });
}
const byId = new Map(catalog.titles.map(title => [title.imdb_id, title]));
grouped.franchises = grouped.franchises.flatMap(group => {
  const titles = group.titles.filter(title => byId.has(title.imdb_id)).map(title => byId.get(title.imdb_id));
  if (!titles.length) return [];
  const votes = titles.reduce((sum, title) => sum + title.scored_by, 0);
  return [{ ...group, titles, title_ids: titles.map(title => title.imdb_id), title_count: titles.length,
    types: [...new Set(titles.map(title => title.type))].sort(), total_rating_votes: votes,
    weighted_score: Math.round(titles.reduce((sum, title) => sum + title.score * title.scored_by, 0) / votes * 100) / 100 }];
}).sort((a, b) => b.weighted_score - a.weighted_score || b.total_rating_votes - a.total_rating_votes || a.franchise_id.localeCompare(b.franchise_id));
const counts = Object.fromEntries(['Movie', 'TV'].map(type => [type, catalog.titles.filter(title => title.type === type).length]));
const rules = read('franchise-groups.json');
for (const metadata of [catalog.metadata, grouped.metadata]) {
  metadata.generated_at = new Date().toISOString();
  metadata.count = catalog.titles.length;
  metadata.selection.minimum_votes = minimumVotes;
  metadata.selection.mode = 'Filter existing snapshot; no backfill';
  metadata.selection.selected_counts = counts;
  // Eligibility totals from the earlier 10k selection no longer describe this filter.
  delete metadata.selection.eligible_counts;
  if (previousCount !== catalog.titles.length) metadata.selection.count_before_filter = previousCount;
}
grouped.metadata.franchise_count = grouped.franchises.length;
grouped.metadata.inactive_group_ids = rules.groups.flatMap(group => group.imdb_ids).filter(id => !byId.has(id));
assert.equal(new Set(grouped.franchises.flatMap(group => group.title_ids)).size, catalog.titles.length);
for (const [name, data] of [['titles.json', catalog], ['franchises.json', grouped]]) {
  const destination = path.join(__dirname, name);
  fs.writeFileSync(destination + '.tmp', JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(destination + '.tmp', destination);
}
execFileSync('python3', [path.join(__dirname, 'enrich-imdb.py')], { stdio: 'inherit' });
console.log(JSON.stringify({ minimumVotes, counts, titles: catalog.titles.length, franchises: grouped.franchises.length }));
