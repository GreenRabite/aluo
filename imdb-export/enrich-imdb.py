"""Audit missing metadata and optionally fill exact-IMDb-ID matches from TVmaze."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import subprocess
import threading
import time

ROOT = Path(__file__).resolve().parent
CACHE = Path(os.environ.get('IMDB_ENRICHMENT_CACHE', '/tmp/imdb-title-cache'))
# Verified same production: IMDb classifies this documentary as a movie; TMDB as TV.
TMDB_TYPE_OVERRIDES = {'tt1113829': 'tv'}
FIELDS = ('image_url', 'synopsis', 'certificate', 'trailer_url', 'release_date', 'runtime_seconds', 'year', 'genres')

class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts = []
    def handle_data(self, data):
        self.parts.append(data)
    def handle_endtag(self, tag):
        if tag in ('p', 'div', 'br'): self.parts.append(' ')

def plain_text(value):
    parser = PlainText(); parser.feed(value or '')
    return ' '.join(''.join(parser.parts).split()) or None

def write_json(path, value):
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(path)

def apply_enrichment(title, records):
    record = records.get(title['imdb_id'])
    if not record: return
    provenance = title.get('field_sources') or {}
    title['field_sources'] = provenance
    for field, value in record['fields'].items():
        if field not in ('image_url', 'synopsis', 'release_date'): continue
        if not title.get(field) and value:
            title[field] = value
            provenance[field] = record.get('field_sources', {}).get(field, record['source'])

def audit_and_apply(records):
    titles_path = ROOT / 'titles.json'
    data = json.loads(titles_path.read_text())
    grouped = json.loads((ROOT / 'franchises.json').read_text())
    for title in data['titles']: apply_enrichment(title, records)
    by_id = {title['imdb_id']: title for title in data['titles']}
    assert len(by_id) == len(data['titles']) == data['metadata']['count']
    report_groups = []
    for group in grouped['franchises']:
        group['titles'] = [by_id[title['imdb_id']] for title in group['titles']]
        missing = [{'imdb_id': title['imdb_id'], 'title': title['title'], 'type': title['type'],
                    'url': title['url'], 'missing_fields': [field for field in FIELDS if not title.get(field)]}
                   for title in group['titles'] if any(not title.get(field) for field in FIELDS)]
        if missing:
            report_groups.append({'franchise_id': group['franchise_id'], 'name': group['name'],
                                  'has_cover': any(title.get('image_url') for title in group['titles']),
                                  'has_synopsis': any(title.get('synopsis') for title in group['titles']),
                                  'titles': missing})
    used_providers = {source['provider'] for title in data['titles']
                      for source in (title.get('field_sources') or {}).values()}
    for metadata in (data['metadata'], grouped['metadata']):
        metadata['coverage'] = {field: sum(bool(title.get(field)) for title in data['titles']) for field in FIELDS}
        metadata['metadata_audited_at'] = datetime.now(timezone.utc).isoformat()
        sources = metadata.setdefault('enrichment_sources', [])
        for provider, url, license_name in (
            ('TVmaze', 'https://www.tvmaze.com/api', 'CC BY-SA'),
            ('TMDB', 'https://www.themoviedb.org', 'TMDB API terms')):
            if provider in used_providers and not any(source.get('provider') == provider for source in sources):
                sources.append({'provider': provider, 'url': url, 'license': license_name, 'match_method': 'exact IMDb ID'})
    report = {'generated_at': datetime.now(timezone.utc).isoformat(),
              'title_count': len(by_id), 'franchise_count': len(grouped['franchises']),
              'missing_by_type': {kind: {field: sum(not title.get(field) for title in data['titles'] if title['type'] == kind)
                                         for field in FIELDS} for kind in ('Movie', 'TV')},
              'groups_without_cover': sum(not any(title.get('image_url') for title in group['titles']) for group in grouped['franchises']),
              'groups_without_synopsis': sum(not any(title.get('synopsis') for title in group['titles']) for group in grouped['franchises']),
              'notes': ['Missing optional fields are not necessarily errors or applicable to every title.',
                        'Only posters, plots, and available release dates are enriched automatically; existing fields and ratings are preserved.',
                        'No fuzzy name matching is used. Remaining missing values require another verified source.'],
              'groups': report_groups}
    write_json(titles_path, data)
    write_json(ROOT / 'franchises.json', grouped)
    write_json(ROOT / 'missing-metadata.json', report)
    print(json.dumps({key: value for key, value in report.items() if key not in ('groups', 'notes')}), flush=True)

request_lock = threading.Lock()
last_request = 0.0

def page(number, refresh):
    global last_request
    cached = CACHE / f'tvmaze-page-{number}.json'
    if cached.exists() and not refresh:
        return number, json.loads(cached.read_text()), cached.stat().st_mtime
    url = f'https://api.tvmaze.com/shows?page={number}'
    temporary = cached.with_suffix('.download')
    for attempt in range(4):
        with request_lock:
            time.sleep(max(0, 0.7 - (time.monotonic() - last_request)))
            last_request = time.monotonic()
        result = subprocess.run(['curl', '-LsS', '--max-time', '35', '-A', 'RabiteMetadataAudit/1.0',
                                 '-w', '%{http_code}', url, '-o', str(temporary)], capture_output=True, text=True)
        if result.returncode == 0 and result.stdout == '404':
            temporary.unlink(missing_ok=True)
            return number, None, time.time()
        if result.returncode == 0 and result.stdout == '200':
            value = json.loads(temporary.read_text())
            assert isinstance(value, list), 'Unexpected TVmaze response'
            temporary.replace(cached)
            return number, value, cached.stat().st_mtime
        time.sleep(2 ** attempt)
    raise RuntimeError(f'TVmaze page {number} failed ({result.stdout}); cached progress is safe')

def tmdb_request(route, cache_name, key, refresh=False):
    global last_request
    cached = CACHE / cache_name
    if cached.exists() and not refresh:
        return json.loads(cached.read_text()), cached.stat().st_mtime
    separator = '&' if '?' in route else '?'
    url = f'https://api.themoviedb.org/3/{route}{separator}api_key={key}'
    temporary = cached.with_suffix('.download')
    for attempt in range(4):
        with request_lock:
            time.sleep(max(0, 0.1 - (time.monotonic() - last_request)))
            last_request = time.monotonic()
        # Credentials go to curl via stdin, never process arguments or cached URLs.
        result = subprocess.run(['curl', '-LsS', '--compressed', '--max-time', '25',
                                 '-w', '%{http_code}', '-K', '-', '-o', str(temporary)],
                                input='url = "' + url + '"\n', capture_output=True, text=True)
        if result.returncode == 0 and result.stdout == '200':
            value = json.loads(temporary.read_text())
            temporary.replace(cached)
            return value, cached.stat().st_mtime
        temporary.unlink(missing_ok=True)
        if result.stdout in ('401', '403'):
            raise RuntimeError(f'TMDB authentication/permission error ({result.stdout})')
        time.sleep(2 ** attempt)
    raise RuntimeError(f'TMDB request failed ({result.stdout}); cached progress is safe')

def fetch_tmdb(records, refresh):
    key = os.environ.get('TMDB_API_KEY', '')
    if not key or not key.isalnum():
        raise RuntimeError('Set TMDB_API_KEY in the process environment; do not put credentials in JSON files')
    configuration, _ = tmdb_request('configuration', 'tmdb-configuration.json', key, refresh)
    images = configuration['images']
    base_url = images['secure_base_url']
    assert base_url.startswith('https://')
    size = 'w780' if 'w780' in images['poster_sizes'] else 'original'
    titles = json.loads((ROOT / 'titles.json').read_text())['titles']
    # Prioritize covers/plots, including the title that prompted this audit.
    wanted = [title for title in titles if not title.get('image_url') or not title.get('synopsis')]
    wanted.sort(key=lambda title: (title['imdb_id'] != 'tt7450814', title['selection_rank']))
    unresolved = []
    def fetch(title):
        imdb_id = title['imdb_id']
        response, timestamp = tmdb_request(f'find/{imdb_id}?external_source=imdb_id&language=en-US',
                                          f'tmdb-{imdb_id}.json', key, refresh)
        provider_type = TMDB_TYPE_OVERRIDES.get(imdb_id, 'movie' if title['type'] == 'Movie' else 'tv')
        matches = response.get(provider_type + '_results', [])
        if len(matches) != 1:
            return title, None, timestamp
        return title, {**matches[0], '_provider_type': provider_type}, timestamp
    with ThreadPoolExecutor(max_workers=8) as pool:
        for start in range(0, len(wanted), 32):
            results = list(pool.map(fetch, wanted[start:start + 32]))
            for title, match, timestamp in results:
                imdb_id = title['imdb_id']
                if not match:
                    unresolved.append(imdb_id); continue
                kind = match['_provider_type']
                source = {'provider': 'TMDB', 'url': f"https://www.themoviedb.org/{kind}/{match['id']}",
                          'api_url': f'https://api.themoviedb.org/3/find/{imdb_id}',
                          'retrieved_at': datetime.fromtimestamp(timestamp, timezone.utc).isoformat(),
                          'license': 'TMDB API terms', 'matched_imdb_id': imdb_id}
                fields = {'image_url': base_url + size + match['poster_path'] if match.get('poster_path') else None,
                          'synopsis': plain_text(match.get('overview'))}
                date = match.get('release_date') or match.get('first_air_date')
                if date and imdb_id not in TMDB_TYPE_OVERRIDES:
                    try:
                        parsed = datetime.strptime(date, '%Y-%m-%d')
                        fields['release_date'] = {'year': parsed.year, 'month': parsed.month, 'day': parsed.day}
                    except ValueError:
                        pass
                record = records.setdefault(imdb_id, {'fields': {}, 'source': source})
                field_sources = record.setdefault('field_sources', {})
                for field, value in fields.items():
                    if value and not title.get(field):
                        record['fields'][field] = value
                        field_sources[field] = source
                if not fields.get('image_url') or not fields.get('synopsis'):
                    unresolved.append(imdb_id)
            write_json(ROOT / 'enrichment.json', records)
            print(f'TMDB checked {min(start+32,len(wanted))}/{len(wanted)} titles; {len(unresolved)} incomplete or unmatched', flush=True)
    write_json(ROOT / 'tmdb-unresolved.json', {'imdb_ids': unresolved,
               'note': 'No unique exact-ID result, or provider lacks a poster or English overview. See missing-metadata.json for actual remaining fields.'})

def fetch_tvmaze_missing(records, refresh=False):
    titles = json.loads((ROOT / 'titles.json').read_text())['titles']
    wanted = [title for title in titles if title['type'] == 'TV' and (not title.get('image_url') or not title.get('synopsis'))]
    for title in wanted:
        imdb_id = title['imdb_id']
        cached = CACHE / f'tvmaze-lookup-{imdb_id}.json'
        if cached.exists() and not refresh:
            show = json.loads(cached.read_text())
        else:
            time.sleep(0.7)
            temporary = cached.with_suffix('.download')
            result = subprocess.run(['curl', '-LsS', '--compressed', '--max-time', '25', '--retry', '2',
                                     '-w', '%{http_code}', f'https://api.tvmaze.com/lookup/shows?imdb={imdb_id}',
                                     '-o', str(temporary)], capture_output=True, text=True)
            if result.returncode == 0 and result.stdout == '404':
                show = None
                temporary.unlink(missing_ok=True)
            elif result.returncode == 0 and result.stdout == '200':
                show = json.loads(temporary.read_text())
                temporary.unlink(missing_ok=True)
            else:
                temporary.unlink(missing_ok=True)
                raise RuntimeError(f'TVmaze lookup failed ({result.stdout})')
            write_json(cached, show)
        if not show or (show.get('externals') or {}).get('imdb') != imdb_id: continue
        source = {'provider': 'TVmaze', 'url': show['url'], 'api_url': f"https://api.tvmaze.com/shows/{show['id']}",
                  'retrieved_at': datetime.fromtimestamp(cached.stat().st_mtime, timezone.utc).isoformat(),
                  'license': 'CC BY-SA', 'matched_imdb_id': imdb_id}
        fields = {'image_url': (show.get('image') or {}).get('original'), 'synopsis': plain_text(show.get('summary'))}
        record = records.setdefault(imdb_id, {'fields': {}, 'source': source})
        for field, value in fields.items():
            if value and not title.get(field):
                record['fields'][field] = value
                record.setdefault('field_sources', {})[field] = source
        write_json(ROOT / 'enrichment.json', records)
    print(f'Checked {len(wanted)} remaining TV titles by exact IMDb ID', flush=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch-tvmaze', action='store_true')
    parser.add_argument('--fetch-tvmaze-missing', action='store_true', help='Look up only remaining TV gaps by IMDb ID')
    parser.add_argument('--fetch-tmdb', action='store_true', help='Requires TMDB_API_KEY in the process environment')
    parser.add_argument('--refresh', action='store_true', help='Refresh cached provider pages')
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    target = ROOT / 'enrichment.json'
    records = json.loads(target.read_text()) if target.exists() else {}
    if args.fetch_tvmaze:
        titles = json.loads((ROOT / 'titles.json').read_text())['titles']
        wanted = {title['imdb_id'] for title in titles if title['type'] == 'TV' and (not title.get('image_url') or not title.get('synopsis'))}
        with ThreadPoolExecutor(max_workers=4) as pool:
            for start in range(0, 1000, 4):
                results = list(pool.map(lambda number: page(number, args.refresh), range(start, start + 4)))
                ended = False
                for number, shows, timestamp in sorted(results):
                    if shows is None:
                        ended = True; break
                    for show in shows:
                        imdb_id = (show.get('externals') or {}).get('imdb')
                        if imdb_id not in wanted: continue
                        fields = {'image_url': (show.get('image') or {}).get('original'),
                                  'synopsis': plain_text(show.get('summary'))}
                        if not any(fields.values()): continue
                        # Reject an ambiguous provider mapping rather than choosing by name.
                        previous = records.get(imdb_id)
                        if previous and previous['source']['url'] != show['url']:
                            raise ValueError(f'Ambiguous IMDb mapping for {imdb_id}')
                        records[imdb_id] = {'fields': fields, 'source': {'provider': 'TVmaze', 'url': show['url'],
                            'api_url': f"https://api.tvmaze.com/shows/{show['id']}",
                            'retrieved_at': datetime.fromtimestamp(timestamp, timezone.utc).isoformat(),
                            'license': 'CC BY-SA', 'matched_imdb_id': imdb_id}}
                write_json(target, records)
                if start % 20 == 0: print(f'TVmaze pages through {start+3}: {len(records)} exact matches cached', flush=True)
                if ended: break
            else: raise RuntimeError('TVmaze index exceeded safety limit; audit not marked complete')
    if args.fetch_tmdb:
        fetch_tmdb(records, args.refresh)
    if args.fetch_tvmaze_missing:
        fetch_tvmaze_missing(records, args.refresh)
    audit_and_apply(records)

if __name__ == '__main__':
    main()
