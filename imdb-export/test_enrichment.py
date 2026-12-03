"""Run with: python3 -m unittest discover -s imdb-export -p 'test_*.py'."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('enrichment', Path(__file__).with_name('enrich-imdb.py'))
enrichment = importlib.util.module_from_spec(spec)
spec.loader.exec_module(enrichment)

class EnrichmentTests(unittest.TestCase):
    def test_existing_fields_and_ratings_survive(self):
        source = {'provider': 'TMDB', 'matched_imdb_id': 'tt1'}
        records = {'tt1': {'fields': {'image_url': 'https://example.com/poster.jpg', 'synopsis': 'Replacement'}, 'source': source}}
        title = {'imdb_id': 'tt1', 'image_url': None, 'synopsis': 'Original', 'score': 9.1, 'scored_by': 50000, 'field_sources': None}
        enrichment.apply_enrichment(title, records)
        self.assertEqual(title['synopsis'], 'Original')
        self.assertEqual((title['score'], title['scored_by']), (9.1, 50000))
        self.assertEqual(title['field_sources'], {'image_url': source})
        self.assertEqual(title['image_url'], 'https://example.com/poster.jpg')

    def test_html_summary_becomes_plain_text(self):
        self.assertEqual(enrichment.plain_text('<p>A &amp; B.</p><p><b>Second</b> line.</p>'), 'A & B. Second line.')
        self.assertIsNone(enrichment.plain_text(None))

    def test_tmdb_requires_unique_expected_type_and_records_provenance(self):
        titles = [{'imdb_id': f'tt{i}', 'type': 'Movie', 'selection_rank': i, 'image_url': None, 'synopsis': None} for i in range(1, 4)]
        titles.append({'imdb_id': 'tt1113829', 'type': 'Movie', 'selection_rank': 4, 'image_url': None, 'synopsis': None})
        responses = {
            'tt1113829': {'tv_results': [{'id': 43107, 'poster_path': '/verified.jpg', 'overview': 'Documentary', 'first_air_date': '2011-11-12'}]},
            'tt1': {'movie_results': [{'id': 101, 'poster_path': '/poster.jpg', 'overview': 'Verified plot', 'release_date': '2020-02-03'}]},
            'tt2': {'movie_results': [{'id': 102}, {'id': 103}]},
            'tt3': {'movie_results': [], 'tv_results': [{'id': 104, 'poster_path': '/wrong.jpg', 'overview': 'Wrong format'}]},
        }
        def fake_request(route, *_args):
            if route == 'configuration':
                return {'images': {'secure_base_url': 'https://image.tmdb.org/t/p/', 'poster_sizes': ['w780']}}, 0
            return responses[route.split('/')[1].split('?')[0]], 0
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'titles.json').write_text(json.dumps({'titles': titles}))
            with patch.object(enrichment, 'ROOT', root), patch.object(enrichment, 'tmdb_request', fake_request), patch.dict('os.environ', {'TMDB_API_KEY': 'fakekey'}):
                records = {}
                enrichment.fetch_tmdb(records, False)
            self.assertEqual(set(records), {'tt1', 'tt1113829'})
            self.assertNotIn('release_date', records['tt1113829']['fields'])
            self.assertEqual(records['tt1113829']['source']['url'], 'https://www.themoviedb.org/tv/43107')
            self.assertEqual(records['tt1']['fields']['release_date'], {'year': 2020, 'month': 2, 'day': 3})
            self.assertEqual(records['tt1']['field_sources']['synopsis']['matched_imdb_id'], 'tt1')
            self.assertEqual(json.loads((root / 'tmdb-unresolved.json').read_text())['imdb_ids'], ['tt2', 'tt3'])
            self.assertNotIn('fakekey', (root / 'enrichment.json').read_text())

if __name__ == '__main__':
    unittest.main()
