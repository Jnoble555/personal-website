# Weekly running updates

The public `running/training.json` contains approved aggregates only. The current
cohort is empty. Keep private drafts, CSVs and notes **outside the website
directory**, for example in `Documents/Private Running/`. No account connection,
API, package installation or HTML editing is required. Commands use Python's
standard library and never commit, push or deploy.

## One-time setup

From the repository root in PowerShell:

```powershell
$trainingDraft = Join-Path $env:USERPROFILE 'Documents/Private Running/training-draft.json'
python -B _qa/manage-running.py --draft $trainingDraft init
```

Initialization copies the public cohort structure into a private draft and never
overwrites an existing draft. Its `private_notes` map stays in that file. Future
weeks and planned mileage are still personal data: approve them before publishing.

## Each week

Enter your actual, verified weekly aggregates when prompted. These prompts do not
collect or infer activities. Dates are `YYYY-MM-DD`; the week starts Monday. The
snapshot date must be at least the following Monday to mark a week completed.
Enter `null` for any unknown measurement, rather than zero.

```powershell
$trainingWeek = Read-Host 'Monday week start (YYYY-MM-DD)'
$trainingSnapshot = Read-Host 'Snapshot date (YYYY-MM-DD)'
$trainingPlan = Read-Host 'Planned running miles, or null'
$trainingRecorded = Read-Host 'Recorded running miles, or null'
$trainingLongest = Read-Host 'Longest run in miles, or null'
$trainingRuns = Read-Host 'Number of runs, or null'
python -B _qa/manage-running.py --draft $trainingDraft --as-of $trainingSnapshot add --week $trainingWeek --status completed --planned-miles $trainingPlan --recorded-miles $trainingRecorded --longest-run-miles $trainingLongest --runs $trainingRuns
python -B _qa/manage-running.py --draft $trainingDraft validate
python -B _qa/manage-running.py --draft $trainingDraft metrics
```

Use `update` instead of `add` for an existing week, providing only the fields you
want to change. Explicit `null` clears a field; omitted flags preserve it:

```powershell
python -B _qa/manage-running.py --draft $trainingDraft --as-of $trainingSnapshot update --week $trainingWeek --recorded-miles $trainingRecorded
```

Optional flags are `--cross-training-minutes`, `--elevation-gain-ft`, and
`--note "private text"`. Notes are stored privately and never rendered, printed
by the metrics command, or copied into public JSON/HTML. Labels and source links
are public metadata; do not put private notes in them.

Status meanings:

- `completed`: the calendar week has ended. Available aggregate fields can be
  recorded; an unknown measurement can still be `null`.
- `missing`: a closed week without recorded observations. Plans may be known;
  all recorded fields must be `null`.
- `upcoming`: a future or currently open week not yet closed at the snapshot.
  Only planned mileage may be supplied; all recorded fields remain `null`.

Include every week between the first and last. Add explicit missing/upcoming
weeks instead of silently skipping calendar time. For such weeks, `add` defaults
all measurement fields to `null` unless provided. When changing a completed week
to missing/upcoming, explicitly clear its recorded fields; the tool never silently
discards observations. The snapshot date is supplied explicitly and does not drift
with the server clock.

## Review and approve selected public aggregates

First inspect the sanitized JSON and generated HTML diff. This excludes notes:

```powershell
python -B _qa/manage-running.py --draft $trainingDraft --source '/running/#training-method' review
```

Replace the source with another approved site-relative or HTTPS methodology link
if appropriate. Review dates, statuses, fields, source and calculations. When the
selected aggregates have publication approval, apply them locally:

```powershell
python -B _qa/manage-running.py --draft $trainingDraft --source '/running/#training-method' apply --approve-publication
python -B _qa/update-running.py --check
git diff -- running/training.json running/index.html
```

`apply` strips the private notes map, rejects synthetic fixtures, preserves the
historical cohort exactly and regenerates the page before writing the two public
files. It requires explicit approval and does not run Git. Both contents are
validated before writing; the two writes are not a filesystem transaction. A
failed write can leave the HTML stale, which `--check` detects. Ordinary approved
JSON edits can also be rendered with `python -B _qa/update-running.py`.

After a data update, preview `/running/` and run `npm test` and
`npm run test:python` before making your own reviewed commit. No automatic
publication is configured. If changing only a private note, do not apply a public
update.

## Optional weekly CSV import

Keep CSVs in the private directory. Use these exact required headers:

```csv
week,status,planned_miles,recorded_miles,longest_run_miles,runs
```

Optional columns: `cross_training_minutes`, `elevation_gain_ft`, `notes`.
Blank numeric cells mean unknown. Notes enter only the private map. Imports add
new weeks; duplicates and existing-week overwrites fail. Raw activity/GPS export
headers are rejected.

```powershell
$trainingCsv = Join-Path $env:USERPROFILE 'Documents/Private Running/weekly-aggregates.csv'
python -B _qa/manage-running.py --draft $trainingDraft --as-of $trainingSnapshot import-csv --csv $trainingCsv
```

## Preview without approving or publishing

```powershell
python -B _qa/running-preview.py --port 8002 --draft $trainingDraft
```

Open `http://127.0.0.1:8002/running/`. This loopback-only development server
renders the draft in memory, labels it unapproved, suppresses notes, disables
directory listing. Do not tunnel it or
expose it publicly. No draft content is copied into the website. A portable HTML
review file can alternatively be generated **outside** the site with the `preview
--html` command; shared assets need the local preview server.

For an invented demonstration only:

```powershell
python -B _qa/running-preview.py --port 8002 --synthetic
```

This uses `_qa/fixtures/running.synthetic.json`; it never changes the approved
JSON or page. The synthetic marker is required, public rendering rejects it,
and `apply` refuses to convert it into approved data. Test previews are noindex.
Never copy their generated HTML into the production page.

## Schema and calculation definitions

Schema version 2 preserves historical `{week, miles}` records unchanged. Current
weeks require `week`, `status`, `planned_miles`, `recorded_miles`,
`longest_run_miles`, and `runs`; numeric fields can explicitly be `null`.
Optional fields retain their own units. Monday dates must be unique, sorted and
contiguous. Run counts must be whole numbers; longest run cannot exceed known
weekly mileage. Numeric validation limits are entry-error guards, not training
recommendations: at most 500 miles per weekly distance field, 100 runs,
10,080 cross-training minutes or 200,000 elevation feet. At most 260 weeks are
accepted. Unknown fields fail instead of entering public artifacts.

- **Recorded subtotal / mean:** sum of known completed weekly mileage / number
  of such weeks; verified zeroes count. Coverage states how many closed weeks
  have known records. The subtotal does not claim to be a complete build total.
- **Longest run:** maximum of known completed longest-run fields, with coverage.
  Weekly mileage cannot supply a missing longest-run measurement.
- **Adherence:** sum recorded / sum planned × 100 across completed weeks with
  both values known. Zero-plan pairs remain included; if the overall denominator
  is zero the result is unavailable. Values over 100% are retained. Upcoming and
  unpaired weeks are excluded; this is not a fitness or quality score.
- **Cumulative mileage:** separate sums from the first listed week, stopping
  each series at its first unknown observation. Recorded mileage also stops at
  upcoming weeks; planned mileage may continue into future weeks. Compare only
  positions where both series are known. The known subtotal can exceed the last
  unbroken cumulative point after a missing week; these are different measures.
- **Rolling mean:** arithmetic mean of four consecutive completed, observed
  calendar weeks. Zero is included; one missing value makes the window unknown.
- **Consistency:** number of observed completed weeks with positive running
  mileage / number of observed completed weeks. Missing weeks are excluded and
  their coverage is disclosed separately. This does not claim a daily streak.
- **Historical comparison:** matching first windows of at least four contiguous
  completed observed weeks, limited to the shorter available cohort. Both must
  declare `monday-sunday-running-training-only`. No cross-training minutes become
  miles, no missing week becomes zero, and no incomplete period is compared with
  a full build. Equal length does not imply equivalent proximity to a race.

Private notes, individual activities, GPS, Strava integrations, injury/readiness
scores and race predictions are outside this dashboard. No new dependency is used.
