"""Maintain private weekly aggregate drafts; publish only by explicit local approval."""
import argparse
import copy
import csv
import difflib
import importlib.util
import json
from pathlib import Path

from running_data import CORE, OPTIONAL, analytics, validate, date

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'running/training.json'
PAGE = ROOT / 'running/index.html'
spec = importlib.util.spec_from_file_location('update_running', ROOT / '_qa/update-running.py')
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)


def outside(path):
    path = Path(path).resolve()
    if path == ROOT or path.is_relative_to(ROOT):
        raise ValueError('Private drafts, notes and preview HTML must stay outside the website directory')
    return path


def encoded(data):
    return json.dumps(data, indent=2, allow_nan=False) + '\n'


def quantity(text):
    if text.strip().lower() in ('', 'null', 'unknown'):
        return None
    return float(text)


def approved(data, source):
    if data['current']['data_kind'] == 'synthetic':
        raise ValueError('Synthetic fixtures cannot become approved training updates')
    result = {k: copy.deepcopy(data[k]) for k in ['schema_version', 'historical', 'current']}
    original = json.loads(PUBLIC.read_text(encoding='utf-8'))
    if result['historical'] != original['historical']:
        raise ValueError('This workflow preserves the published historical cohort')
    result['current']['data_kind'] = 'approved'
    result['current']['source'] = source or result['current']['source']
    validate(result)
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--draft', required=True, type=Path, help='Private JSON path outside the website checkout')
    parser.add_argument('--as-of', help='Snapshot date, YYYY-MM-DD; update when closing a week')
    parser.add_argument('--source', help='Public source/methodology link for approved aggregates')
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('init')
    for name in ['add', 'update']:
        command = commands.add_parser(name)
        command.add_argument('--week', required=True)
        command.add_argument('--status', choices=['completed', 'upcoming', 'missing'], required=name == 'add')
        for field in sorted(CORE - {'week', 'status'} | OPTIONAL):
            command.add_argument('--' + field.replace('_', '-'), type=quantity, default=argparse.SUPPRESS)
        command.add_argument('--note', default=argparse.SUPPRESS, help='Private note; never included in a public artifact')
    command = commands.add_parser('import-csv')
    command.add_argument('--csv', type=Path, required=True, help='Weekly aggregate CSV; no raw activity imports')
    for name in ['validate', 'metrics', 'review']:
        commands.add_parser(name)
    command = commands.add_parser('preview')
    command.add_argument('--html', type=Path, required=True, help='Private output outside the website tree')
    command = commands.add_parser('apply')
    command.add_argument('--approve-publication', action='store_true', help='Confirm the selected aggregates and public source are approved')
    args = parser.parse_args(argv)
    draft = outside(args.draft)
    if args.command == 'init':
        if draft.exists():
            raise ValueError('Draft already exists; init never overwrites it')
        data = json.loads(PUBLIC.read_text(encoding='utf-8'))
        data['current']['data_kind'] = 'draft'
        data['private_notes'] = {}
    else:
        data = json.loads(draft.read_text(encoding='utf-8'))
    if args.as_of:
        date(args.as_of)
        data['current']['as_of'] = args.as_of
    if args.source:
        data['current']['source'] = args.source
    weeks = data['current']['weeks']
    if args.command in {'add', 'update'}:
        date(args.week)
        matches = [w for w in weeks if w['week'] == args.week]
        if (args.command == 'add' and matches) or (args.command == 'update' and not matches):
            raise ValueError('Use update for an existing week, add for a new one')
        week = matches[0] if matches else {**dict.fromkeys(CORE - {'week', 'status'}), 'week': args.week}
        for field in CORE - {'week'} | OPTIONAL:
            if hasattr(args, field) and getattr(args, field) is not None:
                week[field] = getattr(args, field)
            elif field != 'status' and hasattr(args, field):
                week[field] = None
        if not matches:
            weeks.append(week)
        if hasattr(args, 'note'):
            data.setdefault('private_notes', {})[args.week] = args.note
        weeks.sort(key=lambda w: w['week'])
    if args.command == 'import-csv':
        with args.csv.open(encoding='utf-8-sig', newline='') as stream:
            reader = csv.DictReader(stream)
            fields = reader.fieldnames or []
            if len(fields) != len(set(fields)) or not CORE <= set(fields) or set(fields) - CORE - OPTIONAL - {'notes'}:
                raise ValueError('CSV must use the documented weekly aggregate headers only')
            imported = list(reader)
        if len(imported) > 260:
            raise ValueError('Import at most 260 weekly rows')
        existing = {w['week'] for w in weeks}
        for row in imported:
            if None in row or any(value is None for value in row.values()):
                raise ValueError('CSV rows must match the headers; leave unknown values empty')
            if row['week'] in existing:
                raise ValueError('CSV imports cannot overwrite existing weeks; use update')
            existing.add(row['week'])
            record = {k: row[k] if k in {'week', 'status'} else quantity(row[k]) for k in CORE | OPTIONAL if k in row}
            if row.get('notes'):
                data.setdefault('private_notes', {})[row['week']] = row['notes']
            weeks.append(record)
        weeks.sort(key=lambda w: w['week'])
    validate(data, private=True)
    if args.command in {'init', 'add', 'update', 'import-csv'}:
        if data['current']['data_kind'] != 'draft':
            raise ValueError('Edit draft data only; synthetic fixtures remain fixtures')
        draft.parent.mkdir(parents=True, exist_ok=True)
        draft.write_text(encoded(data), encoding='utf-8')
        print('Validated private draft saved. Public data and HTML are unchanged.')
    elif args.command == 'validate':
        print('Private draft is valid. Nothing published.')
    elif args.command == 'metrics':
        metrics = analytics(data)
        metrics.pop('series')
        print(encoded(metrics), end='')
    elif args.command == 'preview':
        destination = outside(args.html)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(renderer.render(data, private=True), encoding='utf-8')
        print('Private preview HTML generated; use running-preview.py to serve it with shared assets.')
    elif args.command in {'review', 'apply'}:
        candidate = approved(data, args.source)
        outputs = [(PUBLIC, encoded(candidate)), (PAGE, renderer.render(candidate))]
        if args.command == 'apply' and not args.approve_publication:
            raise ValueError('Apply requires --approve-publication after reviewing selected public aggregates')
        for path, new in outputs:
            if args.command == 'review':
                print(''.join(difflib.unified_diff(path.read_text(encoding='utf-8').splitlines(True), new.splitlines(True),
                                                 fromfile=str(path), tofile=str(path) + ' (proposed)')), end='')
            else:
                path.write_text(new, encoding='utf-8')
        if args.command == 'apply':
            print('Updated approved aggregate JSON and Running HTML locally. Review Git diff; no commit, push or publication was performed.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as error:
        raise SystemExit(f'Training update stopped: {error}')
