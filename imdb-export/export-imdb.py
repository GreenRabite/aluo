"""Build a reproducible 4,000-title catalog from IMDb's non-commercial datasets."""
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent
CACHE = Path(os.environ.get('IMDB_CACHE_DIR', '/tmp/imdb-top4000-cache'))
MIN_VOTES = 20000
PER_TYPE = 2000
CACHE.mkdir(parents=True, exist_ok=True)

def iso(timestamp):
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat()

def nullable(value):
    return None if value == '\\N' else value

def number(value):
    return int(value) if value != '\\N' else None

sources = []
for filename in ('title.ratings.tsv.gz', 'title.basics.tsv.gz'):
    target = CACHE / filename
    url = 'https://datasets.imdbws.com/' + filename
    if '--refresh' in sys.argv or not target.exists():
        temporary = target.with_suffix('.download')
        subprocess.run(['curl', '-fL', '--retry', '2', '--max-time', '300', '-sS', url, '-o', str(temporary)], check=True)
        # Validate the complete compressed response before replacing the cache.
        with gzip.open(temporary, 'rb') as stream:
            while stream.read(1024 * 1024):
                pass
        temporary.replace(target)
    with target.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    sources.append({'url': url, 'retrieved_at': iso(target.stat().st_mtime), 'sha256': digest})

with gzip.open(CACHE / 'title.ratings.tsv.gz', 'rt') as stream:
    ratings = {row['tconst']: (float(row['averageRating']), int(row['numVotes']))
               for row in csv.DictReader(stream, delimiter='\t') if int(row['numVotes']) >= MIN_VOTES}
eligible = {'Movie': [], 'TV': []}
with gzip.open(CACHE / 'title.basics.tsv.gz', 'rt') as stream:
    for row in csv.DictReader(stream, delimiter='\t', quoting=csv.QUOTE_NONE):
        if row['tconst'] not in ratings or row['isAdult'] != '0':
            continue
        if row['titleType'] not in ('movie', 'tvSeries', 'tvMiniSeries'):
            continue
        row['score'], row['votes'] = ratings[row['tconst']]
        eligible['Movie' if row['titleType'] == 'movie' else 'TV'].append(row)

# Keep previously retrieved, source-attributed poster/plot enrichment. Dataset
# rating, vote count, title, year, runtime, and genre fields always take precedence.
previous_file = ROOT / 'titles.json'
previous = json.loads(previous_file.read_text()) if previous_file.exists() else {'titles': [], 'metadata': {}}
previous_by_id = {title['imdb_id']: title for title in previous['titles']}
enrichment_sources = previous['metadata'].get('enrichment_sources',
    [source for source in previous['metadata'].get('sources', []) if 'retrieval_url' in source])
titles = []
for kind, rows in eligible.items():
    rows.sort(key=lambda row: (-row['score'], -row['votes'], row['tconst']))
    assert rows, f'No qualifying {kind} titles'
    for rank, row in enumerate(rows[:PER_TYPE], 1):
        old = previous_by_id.get(row['tconst'], {})
        title = {key: old.get(key) for key in (
            'release_date', 'original_runtime_seconds', 'certificate', 'synopsis',
            'image_url', 'image', 'trailer_url', 'production_status', 'series',
            'chart_rank', 'chart_url', 'field_sources')}
        title.update({
            'imdb_id': row['tconst'], 'url': f"https://www.imdb.com/title/{row['tconst']}/",
            'title': row['primaryTitle'], 'original_title': row['originalTitle'],
            'type': kind, 'title_type': row['titleType'],
            'title_type_label': {'movie': 'Movie', 'tvSeries': 'TV Series', 'tvMiniSeries': 'TV Mini Series'}[row['titleType']],
            'selection_rank': rank, 'year': number(row['startYear']), 'end_year': number(row['endYear']),
            'score': row['score'], 'scored_by': row['votes'],
            'runtime_seconds': number(row['runtimeMinutes']) * 60 if number(row['runtimeMinutes']) is not None else None,
            'genres': row['genres'].split(',') if nullable(row['genres']) else [],
            'retrieved_at': sources[0]['retrieved_at'],
            'enrichment_retrieved_at': old.get('enrichment_retrieved_at', old.get('retrieved_at')),
        })
        titles.append(title)
expected_count = sum(min(PER_TYPE, len(rows)) for rows in eligible.values())
assert len(titles) == expected_count and len({title['imdb_id'] for title in titles}) == expected_count
rules = json.loads((ROOT / 'franchise-groups.json').read_text())
by_id = {title['imdb_id']: title for title in titles}
assigned = set()
groups = []
inactive = []
for rule in rules['groups']:
    members = []
    for title_id in rule['imdb_ids']:
        if title_id not in by_id:
            inactive.append(title_id)
            continue
        assert title_id not in assigned, f'Overlapping membership: {title_id}'
        assigned.add(title_id)
        members.append(by_id[title_id])
    if members:
        groups.append((rule['id'], rule['name'], rule['reason'], members))
for title in titles:
    if title['imdb_id'] not in assigned:
        groups.append((title['imdb_id'], title['title'], 'Standalone catalog entry', [title]))
franchises = []
for group_id, name, reason, members in groups:
    votes = sum(title['scored_by'] for title in members)
    score = sum(title['score'] * title['scored_by'] for title in members) / votes
    franchises.append({
        'franchise_id': group_id, 'name': name, 'grouping_reason': reason,
        'title_ids': [title['imdb_id'] for title in members], 'title_count': len(members),
        'types': sorted({title['type'] for title in members}),
        'weighted_score': round(score, 2), 'total_rating_votes': votes,
        'titles': sorted(members, key=lambda title: (title['year'] or 0, title['imdb_id'])),
    })
franchises.sort(key=lambda group: (-group['weighted_score'], -group['total_rating_votes'], group['franchise_id']))
assert len({title_id for group in franchises for title_id in group['title_ids']}) == expected_count
metadata = {
    'schema_version': 2, 'generated_at': datetime.now(timezone.utc).isoformat(), 'count': len(titles),
    'sources': sources, 'enrichment_sources': enrichment_sources,
    'selection': {'per_type': PER_TYPE, 'minimum_votes': MIN_VOTES, 'exclude_adult': True,
                  'movie_types': ['movie'], 'tv_types': ['tvSeries', 'tvMiniSeries'],
                  'sort': ['score descending', 'scored_by descending', 'imdb_id ascending'],
                  'eligible_counts': {kind: len(rows) for kind, rows in eligible.items()}},
    'coverage': {field: sum(title[field] is not None for title in titles)
                 for field in ('synopsis', 'image_url', 'certificate', 'trailer_url')},
    'notes': [
        'Custom selection from IMDb non-commercial datasets, not an official IMDb Top 2000 chart.',
        'selection_rank is separate within Movie and TV. chart_rank, when present, is a retained historical Top 250 chart rank.',
        'Ratings and exact votes are from the dataset snapshot. Posters, plots and other enrichment are retained from earlier retrievals; unavailable fields are null.',
        'Only selected titles contribute to franchise scores. Votes across titles are not unique people.',
    ],
}
outputs = {
    'titles.json': {'metadata': metadata, 'titles': titles},
    'franchises.json': {'metadata': {**metadata, 'franchise_count': len(franchises),
        'grouping_method': rules['method'], 'inactive_group_ids': inactive,
        'weighted_score_formula': 'sum(score * scored_by) / sum(scored_by), rounded to two decimals'}, 'franchises': franchises},
}
for filename, data in outputs.items():
    temporary = ROOT / (filename + '.tmp')
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(ROOT / filename)
print(json.dumps({'titles': len(titles), 'franchises': len(franchises),
                  'combined': sum(group['title_count'] > 1 for group in franchises),
                  'coverage': metadata['coverage'], 'inactive_group_ids': inactive}))

# Reapply cached, source-attributed enrichment and refresh the missing-field audit.
subprocess.run([sys.executable, str(ROOT / 'enrich-imdb.py')], check=True)
