# MyAnimeList top 1,000 export

- `anime.json`: full metadata for the first 1,000 entries of the All Anime ranking.
- `franchises.json`: the same full records grouped using explicit MAL relationships.
- `franchise-overrides.json`: reviewed franchise labels and merges, with explicit MAL anime IDs.
- `export-mal.cjs`: resumable collector; run `node anime-export/export-mal.cjs` from this repository. Uses the existing `jsdom` dependency and `curl`.

Each record contains its source URL and retrieval timestamp. Ranking-page values are retained separately in `ranking_snapshot`; page caches can differ in age, so ranking and detail scores can differ. This is a collection over time, not an atomic snapshot. Missing scalar fields use null; absent list fields use empty arrays. Dates and durations retain MAL's display text. Videos and music are those exposed on the main detail page.

Franchise groups are connected components of sequel, prequel, parent/side/full story, summary, alternative version/setting, spin-off and adaptation links. A shared related work outside the top 1,000 may connect selected entries. Other and Character links are excluded to avoid joining incidental associations. Reviewed explicit franchise overrides supplement the graph for known splits, including Fate, Gundam, Lupin III, Pretty Cure, Macross, BanG Dream!, Uma Musume, IDOLiSH7, and Gintama. These curated connections are labeled in each group's evidence. Group names use a reviewed label when available; otherwise multi-entry groups use a linked source manga when available, and singletons use their anime title. These are inferred labels and groups, not official franchise identifiers; incomplete relationship paths can split a franchise and alternative settings can combine continuities. Unselected related works are references, not fully fetched records.

The collector caches pages with their retrieval timestamps under `/tmp/mal-top1000-cache`. Reruns reuse that snapshot. For a fresh collection, use a new cache directory in the script. Requests are paced globally, with up to three outstanding workers. `metadata.complete` and `metadata.errors` report any missing records.

## Weighted franchise scores

`weighted_score` is `sum(score * scored_by) / sum(scored_by)`, rounded to two decimals. `total_rating_votes` is the denominator, not a unique-person count. Only entries in this top-1,000 snapshot contribute; invalid scores and missing/nonpositive vote counts are excluded. No eligible votes produces a null score.

The anime index stores stable `franchise_id` mappings and compact rating fields in `src/data/anime-details.json`. After regenerating the export, run `node anime-export/update-ratings.cjs` to refresh both the franchise scores and index data. The page displays the weighted score and vote count sorted by weighted score, highest first. The franchise JSON uses the same descending score order. Ties retain original rank order and missing scores sort last.

The anime page imports `franchises.json` in `getStaticProps` and renders every exported franchise. Only compact list fields are sent to the browser. Existing titles, local covers, and excerpts are reused by franchise ID where available; other entries use the export’s name and representative anime metadata. Scores and original ranks always come from the export. Rebuild the site after refreshing the export.
