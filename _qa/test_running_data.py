"""Synthetic-only tests; no public training records are modified."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from running_data import analytics, validate
from running_dashboard import render_current

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('manage_running', ROOT / '_qa/manage-running.py')
manager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manager)


def fixture():
    data = json.loads((ROOT / 'running/training.json').read_text())
    data['current'] = json.loads((ROOT / '_qa/fixtures/running.synthetic.json').read_text())
    return data


class TrainingTests(unittest.TestCase):
    def test_paired_adherence_and_known_week_statistics(self):
        data = fixture(); validate(data, private=True)
        result = analytics(data)
        self.assertEqual(result['known_recorded_total'], 121)
        self.assertAlmostEqual(result['weekly_average'], 121 / 6)
        self.assertEqual(result['longest_run'], 14)
        self.assertEqual((result['observed_weeks'], result['closed_weeks'], result['running_weeks']), (6, 7, 5))
        self.assertEqual(result['paired_weeks'], 5)
        self.assertAlmostEqual(result['adherence_pct'], 99 / 101 * 100)
        data['current']['weeks'][0]['recorded_miles'] = 30
        self.assertGreater(analytics(data)['adherence_pct'], 100)

    def test_missing_breaks_cumulative_and_rolling_without_becoming_zero(self):
        result = analytics(fixture())
        series = result['series']
        self.assertEqual([w['cumulative_recorded'] for w in series[:4]], [18, 42, 42, 74])
        self.assertTrue(all(w['cumulative_recorded'] is None for w in series[4:]))
        self.assertEqual(series[4]['cumulative_planned'], 103)
        self.assertIsNone(series[5]['cumulative_planned'])
        self.assertEqual(series[3]['rolling_four'], 18.5)
        self.assertTrue(all(w['rolling_four'] is None for w in series[4:]))
        self.assertEqual(series[2]['recorded_miles'], 0)

    def test_empty_upcoming_only_and_zero_denominators(self):
        data = fixture(); data['current']['weeks'] = []
        stats = analytics(data)
        for key in ['adherence_pct', 'weekly_average', 'longest_run', 'known_recorded_total']:
            self.assertIsNone(stats[key])
        self.assertIn('No current training weeks have been published', render_current(data))
        data = fixture(); data['current']['weeks'] = [data['current']['weeks'][-1]]
        validate(data, private=True)
        self.assertIsNone(analytics(data)['known_recorded_total'])
        data = fixture(); data['current']['weeks'] = [data['current']['weeks'][2]]
        self.assertIsNone(analytics(data)['adherence_pct'])
        self.assertEqual(analytics(data)['weekly_average'], 0)

    def test_incomplete_completed_week_has_no_imputed_record(self):
        data = fixture(); week = data['current']['weeks'][0]
        week['recorded_miles'] = None
        validate(data, private=True)
        stats = analytics(data)
        self.assertEqual(stats['observed_weeks'], 5)
        self.assertTrue(all(w['cumulative_recorded'] is None for w in stats['series']))
        self.assertIsNone(stats['comparison'])

    def test_compatible_comparison_uses_matching_completed_prefix(self):
        data = fixture(); result = analytics(data)['comparison']
        self.assertEqual(result['weeks'], 4)
        self.assertEqual(result['current'], 74)
        self.assertAlmostEqual(result['historical'], 28.7)
        data['current']['comparison_basis'] = None
        self.assertIsNone(analytics(data)['comparison'])

    def test_invalid_dates_duplicates_gaps_statuses_and_numeric_fields(self):
        mutations = [
            lambda d: d['current']['weeks'][0].update(week='2024-01-02'),
            lambda d: d['current']['weeks'][0].update(week='20240101'),
            lambda d: d['current']['weeks'][1].update(week='2024-01-01'),
            lambda d: d['current']['weeks'].pop(1),
            lambda d: d['current']['weeks'][0].update(recorded_miles=-1),
            lambda d: d['current']['weeks'][0].update(recorded_miles=float('nan')),
            lambda d: d['current']['weeks'][0].update(runs=2.5),
            lambda d: d['current']['weeks'][0].update(planned_miles=True),
            lambda d: d['current']['weeks'][0].update(longest_run_miles=100),
            lambda d: d['current']['weeks'][0].update(runs=0),
            lambda d: d['current']['weeks'][-1].update(recorded_miles=1),
            lambda d: d['current']['weeks'][-1].update(status='completed'),
            lambda d: d['current']['weeks'][0].pop('planned_miles'),
            lambda d: d['current']['weeks'][0].update(gps='private'),
            lambda d: d['current']['weeks'][0].update(notes='private'),
            lambda d: d['current']['weeks'][0].update(elevation_gain_ft=float('inf')),
        ]
        for mutate in mutations:
            data = fixture(); mutate(data)
            with self.subTest(mutation=mutate), self.assertRaises(ValueError): validate(data, private=True)

    def test_publication_guard_rejects_synthetic_drafts_and_notes(self):
        for kind in ['synthetic', 'draft']:
            data = fixture(); data['current']['data_kind'] = kind
            with self.assertRaises(ValueError): validate(data)
        data = fixture(); data['current']['data_kind'] = 'approved'; data['current']['source'] = '/running/#training-method'
        data['private_notes'] = {}
        with self.assertRaises(ValueError): validate(data)
        with self.assertRaises(ValueError): manager.approved(fixture(), '/running/#training-method')
        with self.assertRaises(ValueError): manager.outside(ROOT / 'running/private.json')

    def test_private_notes_never_render_and_metadata_is_escaped(self):
        data = fixture(); data['private_notes'] = {'2024-01-01': 'DO NOT PUBLISH THIS NOTE'}
        data['current']['label'] = '<img src=x onerror=alert(1)>'
        validate(data, private=True)
        rendered = manager.renderer.render(data, private=True)
        self.assertNotIn('DO NOT PUBLISH', rendered)
        self.assertIn('&lt;img', rendered)
        self.assertNotIn('<img src=x', rendered)

    def test_local_workflow_reviews_then_applies_only_sanitized_data_in_temporary_files(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp); draft, public, page = (base / name for name in ['draft.json', 'public.json', 'page.html'])
            original = json.loads((ROOT / 'running/training.json').read_text())
            public.write_text(json.dumps(original)); page.write_text((ROOT / 'running/index.html').read_text(encoding='utf-8'), encoding='utf-8')
            with patch.object(manager, 'PUBLIC', public), patch.object(manager, 'PAGE', page):
                manager.main(['--draft', str(draft), 'init'])
                manager.main(['--draft', str(draft), '--as-of', '2024-01-08', 'add', '--week', '2024-01-01', '--status', 'completed', '--planned-miles', '20', '--recorded-miles', '18', '--longest-run-miles', '8', '--runs', '3', '--note', 'PRIVATE NOTE'])
                manager.main(['--draft', str(draft), 'update', '--week', '2024-01-01', '--recorded-miles', '19'])
                self.assertEqual(json.loads(draft.read_text())['current']['weeks'][0]['recorded_miles'], 19)
                with self.assertRaises(ValueError): manager.main(['--draft', str(draft), '--source', '/running/#training-method', 'apply'])
                self.assertEqual(json.loads(public.read_text()), original)
                manager.main(['--draft', str(draft), '--source', '/running/#training-method', 'apply', '--approve-publication'])
                published = json.loads(public.read_text())
                self.assertNotIn('private_notes', published)
                self.assertEqual(published['historical'], original['historical'])
                self.assertNotIn('PRIVATE NOTE', page.read_text(encoding='utf-8'))
                self.assertIn('19.0 mi', page.read_text(encoding='utf-8'))

    def test_csv_import_requires_aggregate_schema_and_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as temp:
            draft, source = Path(temp) / 'draft.json', Path(temp) / 'weeks.csv'
            manager.main(['--draft', str(draft), '--as-of', '2024-01-08', 'init'])
            source.write_text('week,status,planned_miles,recorded_miles,longest_run_miles,runs,notes\n2024-01-01,completed,20,18,8,3,PRIVATE CSV NOTE\n')
            manager.main(['--draft', str(draft), 'import-csv', '--csv', str(source)])
            data = json.loads(draft.read_text())
            self.assertEqual(data['private_notes']['2024-01-01'], 'PRIVATE CSV NOTE')
            with self.assertRaises(ValueError): manager.main(['--draft', str(draft), 'import-csv', '--csv', str(source)])
            source.write_text('week,latitude,longitude\n2024-01-08,1,2\n')
            with self.assertRaises(ValueError): manager.main(['--draft', str(draft), 'import-csv', '--csv', str(source)])


if __name__ == '__main__':
    unittest.main()
