const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { JSDOM } = require('jsdom');
const assert = require('node:assert/strict');
const cache = process.env.IMDB_CACHE_DIR || '/tmp/imdb-top500-cache';
const charts = [
  { type: 'Movie', key: 'movies', url: 'https://www.imdb.com/chart/top/' },
  { type: 'TV', key: 'tv', url: 'https://www.imdb.com/chart/toptv/' },
];
fs.mkdirSync(cache, { recursive: true });
const sources = [];
const titles = charts.flatMap(chart => {
  const file = path.join(cache, chart.key + '.html');
  const readerUrl = 'https://r.jina.ai/' + chart.url;
  if (!fs.existsSync(file) || process.argv.includes('--refresh')) {
    const html = execFileSync('curl', ['-f', '-L', '--connect-timeout', '15', '--max-time', '60', '-sS', '-H', 'X-Return-Format: html', readerUrl], { encoding: 'utf8', maxBuffer: 20e6 });
    // Do not replace a working snapshot with an error/challenge response.
    assert(html.includes('__NEXT_DATA__'), 'IMDb metadata not present');
    fs.writeFileSync(file, html);
  }
  const retrievedAt = fs.statSync(file).mtime.toISOString();
  const dom = new JSDOM(fs.readFileSync(file, 'utf8'));
  const script = dom.window.document.querySelector('#__NEXT_DATA__');
  assert(script, 'Missing chart data');
  const edges = JSON.parse(script.textContent).props.pageProps.pageData.chartTitles.edges;
  dom.window.close();
  assert.equal(edges.length, 250, 'Each chart must contain exactly 250 titles');
  assert.deepEqual(edges.map(e => e.currentRank), Array.from({ length: 250 }, (_, i) => i + 1));
  sources.push({ chart: chart.type, url: chart.url, retrieval_url: readerUrl, retrieved_at: retrievedAt, count: edges.length });
  return edges.map(({ currentRank, node: n }) => {
    assert(/^tt\d+$/.test(n.id));
    assert(Number.isFinite(n.ratingsSummary.aggregateRating));
    assert(Number.isInteger(n.ratingsSummary.voteCount) && n.ratingsSummary.voteCount > 0);
    return {
      imdb_id: n.id, url: `https://www.imdb.com/title/${n.id}/`, title: n.titleText.text,
      original_title: n.originalTitleText?.text ?? null,
      type: chart.type, title_type: n.titleType.id, title_type_label: n.titleType.text,
      chart_rank: currentRank, chart_url: chart.url, retrieved_at: retrievedAt,
      year: n.releaseYear?.year ?? null, end_year: n.releaseYear?.endYear ?? null,
      release_date: n.releaseDate ? { year: n.releaseDate.year ?? null, month: n.releaseDate.month ?? null, day: n.releaseDate.day ?? null } : null,
      score: n.ratingsSummary.aggregateRating, scored_by: n.ratingsSummary.voteCount,
      runtime_seconds: n.runtime?.seconds ?? null, original_runtime_seconds: n.originalRuntime?.seconds ?? null,
      certificate: n.certificate?.rating ?? null,
      genres: (n.titleGenres?.genres || []).map(g => g.genre.text),
      synopsis: n.plot?.plotText?.plainText ?? null,
      image_url: n.primaryImage?.url ?? null,
      image: n.primaryImage ? { id: n.primaryImage.id, width: n.primaryImage.width, height: n.primaryImage.height, caption: n.primaryImage.caption?.plainText ?? null } : null,
      trailer_url: n.latestTrailer?.id ? `https://www.imdb.com/video/${n.latestTrailer.id}/` : null,
      production_status: n.productionStatus?.currentProductionStage?.text ?? null,
      series: n.series ?? null,
    };
  });
});
assert.equal(titles.length, 500);
assert.equal(new Set(titles.map(t => t.imdb_id)).size, 500);
const metadata = {
  schema_version: 1, generated_at: new Date().toISOString(), count: titles.length, sources,
  notes: [
    'IMDb chart HTML retrieved via Jina Reader; the reader may cache pages. Retrieval time is not an IMDb publication timestamp.',
    'Movie and TV chart ranks are separate and must not be treated as one IMDb ranking.',
    'Scores and exact vote counts come from embedded chart metadata. Missing fields are null; no detail-page enrichment was performed.',
  ],
};
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, 'franchise-groups.json'), 'utf8'));
const byId = new Map(titles.map(t => [t.imdb_id, t]));
const assigned = new Set();
const grouped = rules.groups.map(rule => {
  const entries = rule.imdb_ids.map(id => {
    assert(byId.has(id), `Unknown grouped ID ${id}`);
    assert(!assigned.has(id), `Overlapping group for ${id}`);
    assigned.add(id);
    return byId.get(id);
  });
  return { id: rule.id, name: rule.name, grouping_reason: rule.reason, entries };
});
for (const t of titles) if (!assigned.has(t.imdb_id)) grouped.push({ id: t.imdb_id, name: t.title, grouping_reason: 'Standalone chart entry', entries: [t] });
const franchises = grouped.map(g => {
  const totalVotes = g.entries.reduce((sum, t) => sum + t.scored_by, 0);
  const weightedScore = g.entries.reduce((sum, t) => sum + t.score * t.scored_by, 0) / totalVotes;
  return {
    franchise_id: g.id, name: g.name, grouping_reason: g.grouping_reason,
    title_ids: g.entries.map(t => t.imdb_id), title_count: g.entries.length,
    types: [...new Set(g.entries.map(t => t.type))],
    weighted_score: Math.round(weightedScore * 100) / 100,
    total_rating_votes: totalVotes,
    titles: g.entries.toSorted((a, b) => a.year - b.year || a.imdb_id.localeCompare(b.imdb_id)),
  };
}).sort((a, b) => b.weighted_score - a.weighted_score || b.total_rating_votes - a.total_rating_votes || a.franchise_id.localeCompare(b.franchise_id));
assert.equal(franchises.flatMap(g => g.title_ids).length, 500);
fs.writeFileSync(path.join(__dirname, 'titles.json'), JSON.stringify({ metadata, titles }, null, 2) + '\n');
fs.writeFileSync(path.join(__dirname, 'franchises.json'), JSON.stringify({ metadata: { ...metadata, franchise_count: franchises.length, grouping_method: rules.method, weighted_score_formula: 'sum(score * scored_by) / sum(scored_by), rounded to two decimals', weighting_note: 'Only the 500 chart entries contribute. Votes across titles are not unique people; alternate versions may overlap. This combined ranking is not an official IMDb chart.' }, franchises }, null, 2) + '\n');
console.log(JSON.stringify({ titles: titles.length, movies: titles.filter(t => t.type === 'Movie').length, tv: titles.filter(t => t.type === 'TV').length, franchises: franchises.length, combined: franchises.filter(g => g.title_count > 1).length, missingPosters: titles.filter(t => !t.image_url).length, missingPlots: titles.filter(t => !t.synopsis).length }));
