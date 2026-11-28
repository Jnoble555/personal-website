"""Weekly aggregate validation and analytics. Standard library only; no activity data."""
import datetime as dt
import math
from urllib.parse import urlsplit

CORE = {'week', 'status', 'planned_miles', 'recorded_miles', 'longest_run_miles', 'runs'}
OPTIONAL = {'cross_training_minutes', 'elevation_gain_ft'}
RECORDED = ['recorded_miles', 'longest_run_miles', 'runs', *sorted(OPTIONAL)]
BOUNDS = {'planned_miles': 500, 'recorded_miles': 500, 'longest_run_miles': 500,
          'runs': 100, 'cross_training_minutes': 10080, 'elevation_gain_ft': 200000}
BASIS = 'monday-sunday-running-training-only'


def date(value):
    if not isinstance(value, str):
        raise ValueError('Dates must be ISO YYYY-MM-DD strings')
    result = dt.date.fromisoformat(value)
    if result.isoformat() != value:
        raise ValueError('Use ISO YYYY-MM-DD dates')
    return result


def ordered(weeks):
    if any(not isinstance(week, dict) or 'week' not in week for week in weeks):
        raise ValueError('Each week must be an object with a week start date')
    dates = [date(w['week']) for w in weeks]
    if any(day.weekday() != 0 for day in dates) or dates != sorted(set(dates)):
        raise ValueError('Week starts must be unique Monday dates in ascending order')
    if any((right - left).days != 7 for left, right in zip(dates, dates[1:])):
        raise ValueError('Include every week; represent unavailable closed weeks explicitly as missing')
    return dates


def numeric(value, key, maximum):
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or not math.isfinite(value) or not 0 <= value <= maximum):
        raise ValueError(f'{key} must be finite, nonnegative and at most {maximum}')
    if key == 'runs' and not float(value).is_integer():
        raise ValueError('runs must be a whole number')


def source_ok(source):
    if not isinstance(source, str) or '\\' in source or any(c.isspace() for c in source):
        return False
    parts = urlsplit(source)
    return (source.startswith('/') and not source.startswith('//') and not parts.netloc
            or parts.scheme == 'https' and bool(parts.netloc))


def validate(data, private=False):
    if not isinstance(data, dict):
        raise ValueError('Training data must be a JSON object')
    allowed_root = {'schema_version', 'historical', 'current'} | ({'private_notes'} if private else set())
    if set(data) - allowed_root or not {'historical', 'current'} <= set(data):
        raise ValueError('Unexpected root fields; private notes cannot enter public data')
    if data.get('schema_version', 2) != 2:
        raise ValueError('Unsupported training schema version')
    history, current = data['historical'], data['current']
    for cohort in [history, current]:
        if not isinstance(cohort, dict):
            raise ValueError('Cohorts must be JSON objects')
        if not isinstance(cohort.get('label'), str) or not cohort['label'].strip():
            raise ValueError('Each cohort needs a label')
        if not isinstance(cohort.get('weeks'), list) or len(cohort['weeks']) > 260:
            raise ValueError('Use a list of at most 260 weekly aggregates')
        ordered(cohort['weeks'])
    if set(history) - {'label', 'source', 'weeks', 'comparison_basis'} or not history['weeks']:
        raise ValueError('Preserve the historical cohort and its supported fields')
    if not source_ok(history.get('source')):
        raise ValueError('Historical source must be a site-relative or HTTPS link')
    for week in history['weeks']:
        if set(week) != {'week', 'miles'}:
            raise ValueError('Historical weeks keep the existing week/miles schema')
        numeric(week['miles'], 'miles', 500)
    if set(current) - {'label', 'source', 'weeks', 'data_kind', 'as_of', 'comparison_basis'}:
        raise ValueError('Unapproved current fields; keep notes in the private draft only')
    kind = current.get('data_kind', 'approved' if not current['weeks'] else None)
    if kind not in ({'approved', 'draft', 'synthetic'} if private else {'approved'}):
        raise ValueError('Only approved aggregates may render the public page; synthetic/draft data stays private')
    if current.get('comparison_basis') not in (None, BASIS):
        raise ValueError('Unsupported comparison definition')
    as_of = date(current['as_of']) if current.get('as_of') else None
    if current['weeks'] and as_of is None:
        raise ValueError('Populated data needs an explicit as_of snapshot date')
    if current['weeks'] and not private and not source_ok(current.get('source')):
        raise ValueError('Approved weeks need a public methodology/source link')
    for week in current['weeks']:
        if not CORE <= set(week) or set(week) - CORE - OPTIONAL:
            raise ValueError('Week fields must match the aggregate schema; use null for unknown values')
        if week['status'] not in {'completed', 'upcoming', 'missing'}:
            raise ValueError('Use completed, upcoming or missing status')
        closed = date(week['week']) + dt.timedelta(days=7) <= as_of
        if closed == (week['status'] == 'upcoming'):
            raise ValueError('Completed/missing weeks must have ended by as_of; upcoming includes the open week')
        for key in BOUNDS:
            value = week.get(key)
            if value is not None:
                numeric(value, key, BOUNDS[key])
        if week['status'] != 'completed' and any(week.get(key) is not None for key in RECORDED):
            raise ValueError('Upcoming/missing weeks cannot claim recorded observations')
        total, longest, runs = (week.get(k) for k in ['recorded_miles', 'longest_run_miles', 'runs'])
        if total is not None and longest is not None and longest > total:
            raise ValueError('Longest run cannot exceed weekly mileage')
        if runs == 0 and (total is not None and total > 0 or longest is not None and longest > 0):
            raise ValueError('Positive running distance conflicts with zero runs')
        if total == 0 and runs is not None and runs > 0:
            raise ValueError('Positive run count conflicts with zero running mileage')
    notes = data.get('private_notes', {})
    if not isinstance(notes, dict) or set(notes) - {w['week'] for w in current['weeks']}:
        raise ValueError('Private notes must refer to existing weeks')
    if any(not isinstance(note, str) or len(note) > 2000 for note in notes.values()):
        raise ValueError('Private notes must be text of at most 2,000 characters')
    return data


def analytics(data):
    weeks = data['current']['weeks']
    observed = [w for w in weeks if w['status'] == 'completed' and w['recorded_miles'] is not None]
    closed = [w for w in weeks if w['status'] != 'upcoming']
    pairs = [w for w in observed if w['planned_miles'] is not None]
    total = sum(w['recorded_miles'] for w in observed)
    plan = sum(w['planned_miles'] for w in pairs)
    paired_recorded = sum(w['recorded_miles'] for w in pairs)
    longest = [w['longest_run_miles'] for w in weeks if w['status'] == 'completed' and w['longest_run_miles'] is not None]
    series, recorded_sum, planned_sum, record_complete, plan_complete = [], 0, 0, True, True
    for i, week in enumerate(weeks):
        recorded = week['recorded_miles'] if week['status'] == 'completed' else None
        planned = week['planned_miles']
        record_complete &= recorded is not None
        plan_complete &= planned is not None
        if recorded is not None:
            recorded_sum += recorded
        if planned is not None:
            planned_sum += planned
        window = weeks[max(0, i - 3):i + 1]
        rolling = (sum(w['recorded_miles'] for w in window) / 4 if len(window) == 4
                   and all(w['status'] == 'completed' and w['recorded_miles'] is not None for w in window) else None)
        series.append({**week, 'cumulative_recorded': recorded_sum if record_complete else None,
                       'cumulative_planned': planned_sum if plan_complete else None,
                       'rolling_four': rolling})
    prefix = []
    for week in weeks:
        if week['status'] != 'completed' or week['recorded_miles'] is None:
            break
        prefix.append(week['recorded_miles'])
    length = min(len(prefix), len(data['historical']['weeks']))
    comparison = None
    if (length >= 4 and data['historical'].get('comparison_basis') == BASIS
            and data['current'].get('comparison_basis') == BASIS):
        historical = [w['miles'] for w in data['historical']['weeks'][:length]]
        comparison = {'weeks': length, 'current': sum(prefix[:length]), 'historical': sum(historical)}
    return {'observed_weeks': len(observed), 'closed_weeks': len(closed),
            'known_recorded_total': total if observed else None,
            'weekly_average': total / len(observed) if observed else None,
            'longest_run': max(longest) if longest else None, 'longest_weeks': len(longest),
            'paired_weeks': len(pairs), 'paired_planned': plan, 'paired_recorded': paired_recorded,
            'adherence_pct': 100 * paired_recorded / plan if plan > 0 else None,
            'running_weeks': sum(w['recorded_miles'] > 0 for w in observed),
            'series': series, 'comparison': comparison}
