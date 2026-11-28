"""Static dashboard markup from validated weekly aggregates; never render notes."""
import html

from running_data import analytics


def esc(value):
    return html.escape(str(value), quote=True)


def value(number, suffix=' mi'):
    return 'Unavailable' if number is None else f'{number:,.1f}{suffix}'


def cell(number):
    return '<td>Unknown</td>' if number is None else f'<td data-value="{number:g}">{number:,.1f}</td>'


def chart(name, title, columns, rows, description):
    headings = ''.join(f'<th scope="col">{esc(label)}</th>' for _, label in columns)
    body = '\n'.join('<tr><th scope="row">' + esc(w['week']) + '</th><td>' + esc(w['status']) + '</td>'
                     + ''.join(cell(w.get(key)) for key, _ in columns) + '</tr>' for w in rows)
    keys = ','.join(key for key, _ in columns)
    available = any(w.get(key) is not None for w in rows for key, _ in columns)
    return f'''<section class="training-view" data-training-view="{name}" aria-labelledby="{name}-title">
<h3 id="{name}-title">{esc(title)}</h3><p>{esc(description)}</p>
<figure class="training-figure" data-training-chart data-columns="{keys}">
<figcaption>{esc(title)} · miles</figcaption><div class="training-plot" aria-hidden="true"></div>
<p class="case-note training-chart-fallback">{'The table contains all plotted values. JavaScript adds the chart and keyboard inspector.' if available else 'Not enough approved observations for this chart yet. Unknown values remain unknown.'}</p>
<div class="training-table-scroll" role="region" aria-label="{esc(title)} data" tabindex="0"><table class="case-table" data-training-table>
<caption>{esc(title)} — Monday week starts; unknown is not zero</caption><thead><tr><th scope="col">Week of</th><th scope="col">Status</th>{headings}</tr></thead><tbody>{body}</tbody></table></div></figure></section>'''


def render_current(data, private=False):
    cohort = data['current']
    weeks = cohort['weeks']
    kind = cohort.get('data_kind', 'approved')
    heading = 'Umstead training dashboard'
    label = ('Synthetic demonstration / invented weekly aggregates' if kind == 'synthetic'
             else 'Local draft / unapproved aggregates' if kind == 'draft' else 'Current preparation / approved aggregates')
    intro = f'''<section class="case-section training-dashboard" aria-labelledby="current-title"><div class="wrap">
<p class="technical-label">{esc(label)}</p><h2 class="case-heading" id="current-title">{heading}</h2>
<p>{esc(cohort['label'])}. Planned and recorded running stay separate; unknown observations never become zero.</p>'''
    if not weeks:
        return intro + '''<div class="training-empty"><p class="technical-label">Awaiting approved training updates</p><h3>A clear starting line.</h3><p>No current training weeks have been published. The historical JFK series below remains a separate record.</p>
<div class="case-grid case-grid--three"><article class="case-card"><h3>Volume &amp; consistency</h3><p>Cumulative mileage, known-week averages and running-week coverage will appear with approved completed weeks.</p></article><article class="case-card"><h3>Plan &amp; progress</h3><p>Paired planned and recorded weeks will enable adherence and comparable cumulative series.</p></article><article class="case-card"><h3>Trends &amp; context</h3><p>Four complete adjacent weeks enable rolling averages. Compatible matched windows enable historical comparisons.</p></article></div>
<a href="#training-method">Read the calculation definitions</a></div></div></section>'''
    stats = analytics(data)
    metrics = [
        ('Known recorded subtotal', value(stats['known_recorded_total']), 'known-total'),
        ('Average per observed completed week', value(stats['weekly_average']), 'average'),
        ('Longest reported training run', value(stats['longest_run']), 'longest'),
        ('Plan adherence on paired completed weeks', value(stats['adherence_pct'], '%'), 'adherence'),
    ]
    summary = '<dl class="case-metrics running-metrics">' + ''.join(
        f'<div><dt>{esc(label)}</dt><dd data-training-summary="{key}">{esc(text)}</dd></div>'
        for label, text, key in metrics) + '</dl>'
    coverage = f'''<p class="case-note">Snapshot: <time datetime="{cohort['as_of']}">{cohort['as_of']}</time>.
Recorded mileage is known in {stats['observed_weeks']} of {stats['closed_weeks']} closed weeks.
Longest-run data covers {stats['longest_weeks']} completed weeks. Adherence uses {stats['paired_weeks']} paired completed weeks
({value(stats['paired_recorded'])} recorded / {value(stats['paired_planned'])} planned); a zero planned denominator is undefined.</p>'''
    source = f'<p><a href="{esc(cohort["source"])}">Approved aggregate source / methodology</a></p>' if not private else '<p class="training-preview-note">Local preview only. These aggregates are not approved public training updates.</p>'
    controls = '''<div data-training-switcher><fieldset class="case-chart-controls" data-training-controls hidden><legend>Current training chart</legend>
<label><input type="radio" name="training-view" value="weekly" checked> <span>Weekly plan &amp; record</span></label>
<label><input type="radio" name="training-view" value="cumulative"> <span>Cumulative mileage</span></label>
<label><input type="radio" name="training-view" value="rolling"> <span>Four-week average</span></label></fieldset>'''
    charts = chart('weekly', 'Planned versus recorded weekly mileage', [('planned_miles', 'Planned'), ('recorded_miles', 'Recorded')], stats['series'],
                   'Upcoming weeks show plans only. Missing records are gaps, not rest weeks.')
    charts += chart('cumulative', 'Cumulative planned versus recorded mileage', [('cumulative_planned', 'Cumulative planned'), ('cumulative_recorded', 'Cumulative recorded')], stats['series'],
                    'Each series starts at the first listed week and stops at its first unknown value. Recorded totals stop at an unobserved or upcoming week; future plans can continue. Compare only dates where both series are known.')
    charts += chart('rolling', 'Four-week rolling recorded average', [('rolling_four', 'Four-week average')], stats['series'],
                    'Four adjacent completed weeks with known running mileage are required. Verified zero-mile weeks count; gaps and upcoming weeks do not.')
    consistency = f'''<article class="case-card training-consistency"><h3>Weekly training consistency</h3>
<p>{stats['running_weeks']} of {stats['observed_weeks']} observed completed weeks contain running mileage greater than zero. Unknown closed weeks are excluded from that fraction and reported in coverage above.</p><ol class="training-week-strip">'''
    for week in weeks:
        state = ('upcoming' if week['status'] == 'upcoming' else 'unknown' if week['recorded_miles'] is None
                 else 'running' if week['recorded_miles'] > 0 else 'zero')
        consistency += f'<li data-state="{state}"><time datetime="{week["week"]}">{week["week"]}</time><span>{esc(state)}</span></li>'
    consistency += '</ol></article>'
    comp = stats['comparison']
    comparison = ('<article class="case-card"><h3>Matched historical window</h3>' +
                  (f'<p>First {comp["weeks"]} contiguous completed, observed weeks in each cohort: current {value(comp["current"])}, JFK {value(comp["historical"])}. Equal-length calendar windows; not a comparison of full builds or equivalent race-relative stages.</p>' if comp else
                   '<p>Unavailable until at least four contiguous completed, observed weeks begin the current cohort and both cohorts declare compatible Monday–Sunday, running-only, training-only definitions. No incomplete build is compared with the full JFK build.</p>') + '</article>')
    details = '<details class="case-disclosure"><summary>Inspect run count, longest run and optional training aggregates</summary><div class="training-table-scroll" role="region" aria-label="Additional weekly aggregates" tabindex="0"><table class="case-table"><caption>Recorded running and optional cross-training; unknown fields are not zero</caption><thead><tr><th scope="col">Week of</th><th scope="col">Longest run (mi)</th><th scope="col">Runs</th><th scope="col">Cross-training (min)</th><th scope="col">Elevation gain (ft)</th></tr></thead><tbody>'
    for week in weeks:
        details += '<tr><th scope="row">' + week['week'] + '</th>' + ''.join(cell(week.get(k)) for k in ['longest_run_miles', 'runs', 'cross_training_minutes', 'elevation_gain_ft']) + '</tr>'
    details += '</tbody></table></div></details>'
    return intro + summary + coverage + source + controls + charts + '</div><div class="case-grid case-grid--two">' + consistency + comparison + '</div>' + details + '<a href="#training-method">Calculation definitions and limitations</a></div></section>'
