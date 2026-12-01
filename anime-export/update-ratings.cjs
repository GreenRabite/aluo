const fs = require('node:fs');
const path = require('node:path');
const { weightedRating } = require('./weighted-rating.cjs');

const franchisesPath = path.join(__dirname, 'franchises.json');
const detailsPath = path.join(__dirname, '../src/data/anime-details.json');
const data = JSON.parse(fs.readFileSync(franchisesPath, 'utf8'));
const details = JSON.parse(fs.readFileSync(detailsPath, 'utf8'));
const byId = new Map(data.franchises.map(franchise => {
  Object.assign(franchise, weightedRating(franchise.anime));
  return [franchise.franchise_id, franchise];
}));
for (const [title, entry] of Object.entries(details)) {
  const franchise = byId.get(entry.franchise_id);
  if (!franchise) throw new Error(`No franchise mapping for ${title}`);
  entry.weighted_score = franchise.weighted_score;
  entry.total_rating_votes = franchise.total_rating_votes;
}
data.franchises.sort((a, b) =>
  (b.weighted_score ?? -1) - (a.weighted_score ?? -1) || a.best_rank - b.best_rank
);
fs.writeFileSync(franchisesPath, JSON.stringify(data, null, 2) + '\n');
fs.writeFileSync(detailsPath, JSON.stringify(details, null, 2) + '\n');
console.log(`Updated ${data.franchises.length} franchises and ${Object.keys(details).length} index entries.`);
