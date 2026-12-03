# IMDb movies and TV catalog

`titles.json` currently contains 1,493 movies and 1,304 TV series/miniseries after filtering the existing snapshot to at least 20,000 votes. `franchises.json` groups those same 2,797 entries and sorts them by vote-weighted score. `franchise-groups.json` stores explicit IMDb ID memberships for related titles. Unmatched titles remain standalone.

## Selection

This is a custom ranked selection from IMDb's official non-commercial datasets, **not an official IMDb Top 2000 chart**:

- Movies: `titleType = movie`.
- TV: `titleType = tvSeries` or `tvMiniSeries`; individual episodes are excluded.
- At least 20,000 rating votes; adult titles excluded.
- A full dataset rebuild selects up to 2,000 per category by rating descending, then vote count descending, then IMDb ID ascending.
- Documentary and animated movies/series are eligible when they meet those criteria.

`selection_rank` is the title's position within its Movie or TV selection. Any `chart_rank`/`chart_url` retained from the previous export is a historical Top 250 rank, not the new catalog rank. The page labels the new rank as “Catalog rank.” Dataset retrieval dates and SHA-256 hashes are recorded in metadata.

## Metadata and coverage

Every title includes its IMDb ID/link, primary/original title, format, selection rank, rating, exact vote count, and available years, runtime, and genres from `title.basics.tsv.gz` and `title.ratings.tsv.gz`.

Posters, plots, certificates, trailers, release dates, and other chart enrichment are preserved from the previous 500-title snapshot. The downloadable datasets do not provide those fields. The enrichment pass supplements missing posters and plots from TMDB and TVmaze; unsupported titles still have null values. `metadata.coverage` reports actual field coverage and `missing-metadata.json` lists remaining gaps.

`enrichment_retrieved_at` records the older IMDb chart enrichment snapshot separately from rating retrieval time. `field_sources` records provenance and retrieval time for each newly supplied field. Descriptions of the old cached Jina Reader retrieval remain in `enrichment_sources`.

Dataset documentation: https://data.imdb.com/non-commercial-datasets/

IMDb makes these datasets available for personal/non-commercial use under its linked terms.

## Grouping

Membership is explicit by IMDb ID and editorially reviewed. Sequels, spin-offs, remakes, and alternate adaptations can share a group across continuities and formats. Similar names, shared genres, historical subjects, or shared creators alone do not establish a group. The rules file retains 166 franchise definitions; only titles meeting the current threshold contribute. This is a conservative grouping pass, not an exhaustive IMDb relationship graph; additional relationships can be added to the rules file.

Only selected catalog members contribute. A franchise can be incomplete because other installments fall below the selection cutoff. Separate IMDb listings for alternate presentations remain separate and may overlap in content and voters. On future refreshes, rule IDs outside the selection are skipped and reported in `inactive_group_ids`; unrelated new titles are never assigned by fuzzy matching.

`weighted_score = sum(title.score * title.scored_by) / sum(title.scored_by)`

Scores are rounded to two decimals and sorted descending, with total votes and ID as tie-breakers. Votes across titles are not unique people. This combined score uses IMDb's already-rounded title ratings and is not an official IMDb franchise rating.

## Refresh and view

Requires Python 3.11+, curl, and the project's Node dependencies:

```sh
node imdb-export/export-imdb.cjs --refresh
npm run build
```

Without `--refresh`, the exporter reuses `/tmp/imdb-top4000-cache` (override with `IMDB_CACHE_DIR`). The two compressed datasets are downloaded once, then streamed to avoid loading the whole title catalog into memory. Existing `titles.json` supplies optional enrichment; preserve it when refreshing to retain posters and plots.

The exporter validates counts and non-overlapping membership before replacing either output. Run `npm start`, then open http://localhost:3000/movies. Search covers the entire grouped catalog; format filters preserve full-franchise scores. Initial rendering and infinite scrolling show 100 entries at a time.

## Missing-field audit and enrichment

`missing-metadata.json` lists missing fields per title within each franchise, plus field counts by Movie/TV and groups with no usable cover or synopsis. Optional fields such as trailers and certificates may not apply to every title.

```sh
# Audit and apply already-cached enrichment without network requests:
python3 imdb-export/enrich-imdb.py

# Fill missing TV posters and plots using TVmaze's public show index:
python3 imdb-export/enrich-imdb.py --fetch-tvmaze
```

Both fetchers match exact IMDb IDs, never fuzzy names. They only fill empty poster/plot fields (and available TMDB release dates) and does not modify IMDb ratings, votes, ranks, or franchise membership. It caches provider pages under `/tmp/imdb-title-cache` (`IMDB_ENRICHMENT_CACHE` overrides this), checkpoints matches in `enrichment.json`, limits request frequency, and retries transient errors. `--refresh` refetches cached provider pages. A rerun reuses the cache. Provider HTTP 404 marks the end of the index, not an individual missing-title error.

Each supplied field has source attribution in `field_sources`; the reusable enrichment records include the provider URL, retrieval time, exact matched IMDb ID, and license. TVmaze enrichment is provided under CC BY-SA, with attribution on the page. Source: https://www.tvmaze.com/api. Existing title summaries and artwork are preserved. The dataset exporter reapplies this cache and updates the audit on subsequent refreshes.

The public TVmaze index does not cover every TV title and is not a movie source. Remaining gaps stay null and are listed in the audit. TMDB is used for movies and remaining unsupported TV shows; unresolved gaps require another verified source. Do not put API credentials into these JSON files.

### TMDB enrichment

```sh
# Set TMDB_API_KEY privately in your shell, then:
python3 imdb-export/enrich-imdb.py --fetch-tmdb
```

The key is read only from the process environment and sent to curl via stdin. It is never stored in project files, cache filenames, provenance URLs, or browser props. Do not prefix it with `NEXT_PUBLIC_` or commit it. TMDB responses are cached by IMDb ID under the same enrichment cache directory. Its `/find/{imdb_id}` endpoint is used with `external_source=imdb_id`; a unique result of the expected Movie/TV type is required. No title-name guesses are made.

The importer uses bounded concurrency, retry/backoff, and checkpointed progress. Existing fields are preserved, including earlier TVmaze enrichment. `tmdb-unresolved.json` lists non-unique/unmatched results and results lacking a poster or English overview; the authoritative current missing-field report is `missing-metadata.json`.

TMDB source terms: https://www.themoviedb.org/api-terms-of-use. Documentation: https://developer.themoviedb.org/reference/find-by-id. The page credits TMDB with its approved logo and required notice; the unmodified logo in `public/images/tmdb-logo.svg` comes from https://www.themoviedb.org/about/logos-attribution. TMDB artwork/data is not covered by the TVmaze CC BY-SA attribution.

After a broader pass, `python3 imdb-export/enrich-imdb.py --fetch-tvmaze-missing` checks only the remaining TV gaps through TVmaze's exact-ID lookup endpoint. One reviewed format override is recorded in the importer for *George Harrison: Living in the Material World*: IMDb labels it Movie and TMDB labels the same production TV. Only its poster/summary are reused; the TV air date is not copied into the movie's release date.

Validate enrichment safeguards with `python3 -m unittest discover -s imdb-export -p 'test_*.py'`.

## Filter the existing snapshot

`node imdb-export/filter-imdb.cjs` removes titles with fewer than 20,000 votes from the current snapshot without backfilling new titles. It preserves enrichment, drops empty franchises, recalculates weighted scores and vote totals, updates per-format catalog ranks, and refreshes the missing-metadata report. This threshold applies to individual titles, not combined franchise vote totals.

A full `export-imdb.cjs` rebuild also uses the 20,000-vote minimum but selects up to 2,000 qualifying titles per format from the dataset, which may introduce titles not present in the filtered snapshot. Formats with fewer qualifying titles retain all available matches. Explicit franchise rules and cached enrichment are preserved.
