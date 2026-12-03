# IMDb movies and TV snapshot

`titles.json` contains 250 movies and 250 TV titles from IMDb's separate Top 250 charts. `franchises.json` contains the same 500 titles in 453 groups, sorted by vote-weighted score. There are 34 multi-title groups; all other entries stand alone.

Each title includes its IMDb ID/link, chart rank, title and original title, type, release year/date, end year, rating, exact rating vote count, runtime, certificate, genres, plot, poster URL/dimensions/caption, trailer link, and available production/series metadata. Unavailable fields are null. The export uses chart metadata rather than scraping individual title pages; it does not include cast or credits.

IMDb blocked direct requests in this environment, so the embedded `__NEXT_DATA__` from both chart pages was retrieved through Jina Reader. The reader may cache pages. Source URLs and retrieval times are recorded in both files; they are not publication timestamps or a guarantee of simultaneous live rankings.

## Grouping and scores

`franchise-groups.json` records explicit IMDb ID memberships and reasons. Sequels, spin-offs, remakes, and alternate adaptations can share a group across continuities or formats. Shared casts, directors, genres, or similar names alone do not create a group. Only entries actually present on the two charts are included, so a franchise may be incomplete. Membership is editorial and can be adjusted in the rules file.

`weighted_score = sum(title.score * title.scored_by) / sum(title.scored_by)`

Scores are rounded to two decimals and groups are sorted descending, with total votes and then ID as tie-breakers. A score of 9.0 from five votes and 8.4 from four votes produces 8.73. IMDb's supplied title scores are already rounded and use IMDb's own rating methodology; this calculation is an additional combined score, not an official IMDb ranking. Votes are title-level totals, not unique people across a franchise. Alternate presentations, including Dragon Ball's separate IMDb listings and compilation films, may have overlapping voters/content.

The `/movies` page uses this grouped export. Its format filter selects groups containing that format and preserves the whole group's score. The popups retain each title's original Movie or TV chart rank, rating, and votes. The cover opens a carousel of posters from all chart titles in the group.

## Refresh

From the repository root, with dependencies installed and Node 20+:

```sh
node imdb-export/export-imdb.cjs --refresh
```

Without `--refresh`, the exporter reuses `/tmp/imdb-top500-cache` (override with `IMDB_CACHE_DIR`). It verifies 250 sequential ranks per chart, 500 unique IMDb IDs, valid scores/votes, and non-overlapping group membership. If a grouped title leaves a chart, update its explicit membership before rerunning. Run `npm run build` after regenerating to rebuild the static page.

Start the local app with `npm start`, then open http://localhost:3000/movies.
