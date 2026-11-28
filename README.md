# Jack Noble’s portfolio

This static portfolio presents Jack’s work in product, data, and AI. The homepage links to the UltraTrain and Championship DNA case studies. The public project samples under `projects/` run independently with Python’s standard library. [Live portfolio](https://jacknoble.org/)

The standalone `/running/` page reuses the published UltraTrain weekly and split tables and the shared chart renderer. Its summaries use the 19 rounded weekly values, totaling 295.1 miles, and retain the published rounded 295-mile baseline. The Umstead goal date is April 3, 2027. The countdown uses calendar days in America/New_York, refreshes each minute and when the tab becomes visible, and shows dated goal text with scripting disabled.

## Update approved running data

`running/training.json` schema version 2 preserves the historical JFK `{week, miles}` records and keeps the current Umstead cohort empty until approved aggregates are supplied. The dashboard supports planned/recorded mileage, longest run, run count, optional cross-training minutes and elevation feet, and explicit completed/upcoming/missing states. Static tables and summaries remain available without JavaScript.

Use the [weekly update guide](running/UPDATE-GUIDE.md) for exact private-draft, add/update, CSV import, validation, metrics, preview, review and approved-apply commands. Notes stay in an external private draft and are never copied into public JSON or HTML. Synthetic fixtures render only through a separate loopback preview and cannot be applied as actual training. Nothing automatically commits or publishes an update.

Calculations disclose observation coverage, preserve unknowns, compare only paired completed weeks for adherence, stop cumulative series at gaps, require four adjacent observed weeks for rolling means, and restrict historical comparisons to compatible equal-length completed windows. Native responsive SVG charts use the same table-backed inspector approach as the shared renderer; no chart library or backend service is introduced. `python -B _qa/update-running.py --check` verifies the approved data and generated page agree.

## Project Lab applications

The Basketball SQL Explorer at `/lab/basketball-sql-explorer/` executes one SELECT or WITH query in a fresh Web Worker. SQLite query-only mode plus a SQLite-parsed subquery wrapper prevent database writes and multiple statements. Initialization is limited to 15 seconds and execution to 2 seconds. Output is capped at 200 rows, 30 columns and 64,000 characters, with 2,000-character cell truncation and binary byte-count placeholders. CSV exports use the displayed values and prefix formula-like strings and headers with an apostrophe. SQL.js represents SQLite numeric values as JavaScript numbers, so very large integers can lose precision.

The disposable `sample.sqlite` has the same four-column `championship_teams` schema and five CSV records as the Python sample. Rebuild it with `python -B _qa/build-basketball-db.py` after any approved source correction, and rerun browser parity tests. It contains no 330-team-season database or non-champion records. Six examples demonstrate SELECT, WHERE, sorting, calculated win percentage, aggregate functions and grouping by games played.

SQL.js **1.17.0** is vendored unmodified from the official npm distribution in `assets/vendor/sqljs-1.17.0/`. The reviewed package was downloaded with scripts disabled; its archive SHA-1 matches `35abd41694e3e5688f729bf9ae5671dacc0f95c7`. JavaScript is **63,692 bytes**, WebAssembly **688,280 bytes**, and the SQLite fixture **8,192 bytes** (uncompressed). The worker loads these assets exclusively on the explorer page. The distribution's [MIT license](assets/vendor/sqljs-1.17.0/LICENSE) and [AUTHORS](assets/vendor/sqljs-1.17.0/AUTHORS) accompany it. Preserve both when redistributing. Web Workers and WebAssembly are required. Queries remain in tab memory and run without external services. [Pinned distribution](https://www.npmjs.com/package/sql.js/v/1.17.0) · [SQL.js browser documentation](https://sql.js.org/documentation/)

`/lab/` lists working applications and labels future concepts. The Training Log Matcher lives at `/lab/training-log-matcher/`, with its own form, reset action, results, and method notes. Inputs are held in tab memory, with no upload, storage, or transmission. To add an application, give it a standalone directory and reuse the shared header, case introduction, input/result cards, native controls, error/status messages, provenance, and no-script explanation. Add a launch card only after its behavior is verified.

The matcher translates `projects/ultratrain/sample.py`'s same-date and before-04:00 overnight predicates into `logic.js`. Form defaults normalize the approved CSV's raw meters to miles and elapsed seconds to minutes. Tests compare browser totals and overnight flags with the actual Python command. Matched/unmatched classifications explain those predicates and do not assign workouts one-to-one. The browser rejects invalid fields while the Python reader skips invalid activity rows. Distance similarity, weekly rollups, and the private dashboard pipeline are outside this demo.

Reviewed Simon Willison's standalone tool pattern and used independent HTML/JavaScript plus shared site CSS. Papa Parse's local CSV interface was considered; editable fixed-schema fields cover this demo without a CSV parser. Chart.js was evaluated and the result explanations fit native tables and text. No third-party runtime code was added. [Tools Guide](https://github.com/simonw/tools/blob/main/TOOLS_GUIDE.md) · [Papa Parse documentation](https://www.papaparse.com/docs) · [Chart.js accessibility](https://www.chartjs.org/docs/latest/general/accessibility.html)

## Preview locally

For the exact production file set and Pages activation procedure, see [Publishing the portfolio](RELEASE.md).

Run this from the repository root with Python 3 installed, then open `http://127.0.0.1:8000/`.

```sh
python -B -m http.server 8000 --bind 127.0.0.1
```

The production site uses GitHub Pages and the `jacknoble.org` custom domain. The three legacy pages retain their redirects. The QA workflow runs independently of Pages.

## Run quality checks

Install Node.js 24 and Python 3.14, then run the following commands from the root. On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm exec -- playwright install --only-shell chromium
npm test
npm run test:python
```

- Playwright starts and stops its static server on port 4174, synthetic Running dashboard on 4176. The checks cover key routes, redirect aliases, anchors, the résumé PDF, referenced assets, basic SEO metadata, console errors, keyboard entry, reduced motion, and case studies. Automated axe checks cover first-party content with optional external assets unavailable.
- The suite tests 320, 390, 768, 1024, and 1440 CSS pixels. The 200% reflow scenario uses a 720px viewport at a device pixel ratio of 2 to reproduce the CSS space available in a 1440px window. Use desktop browser zoom and keyboard testing when reviewing visual changes.
- The Python checks run the UltraTrain tests, public Championship DNA SQL sample, and standard-library training validation, calculation and private update-workflow tests. Pull requests run both suites and retain Playwright failure evidence for seven days.
- The lockfile pins Playwright and Lighthouse under Apache-2.0 and the axe integration under MPL-2.0. These packages run as development tools. [Playwright](https://github.com/microsoft/playwright/tree/v1.65.1), [axe integration](https://github.com/dequelabs/axe-core-npm/tree/v4.14.0/packages/playwright), [Lighthouse](https://github.com/GoogleChrome/lighthouse/tree/v13.6.0)

### Lighthouse baseline

With Chrome installed, start a separate local server and leave it running.

```sh
python -B -m http.server 4175 --bind 127.0.0.1
```

Run the following from another terminal. Add `-- /ultratrain.html` or `-- /celtics.html` to audit a case study.

```sh
npm run lighthouse
```

The command saves mobile and desktop HTML and JSON reports to the ignored `qa-artifacts/lighthouse/` folder. Compare runs using the same Chrome version and a similar network environment. These lab reports have no pass/fail score threshold. When auditing the Celtics case, use the initial page load with Tableau inactive for a repeatable measurement.

## Repository layout

| Path | Purpose |
| --- | --- |
| `index.html`, `ultratrain.html`, `celtics.html` | Homepage and current case studies |
| `styles.css`, `assets/` | Shared styles and public assets |
| `case-studies.css`, `assets/case-charts.js` | Shared case-study layouts and progressive chart enhancement |
| `projects/` | Runnable project samples and their data fixtures |
| `_qa/`, `.github/workflows/quality.yml` | Local validation and PR checks |

The three existing alias files remain beside the public pages. Keep public data fixtures separate from private research exports. If future work revises the original Celtics preprocessing scripts in the root, organize them under the project alongside documented input provenance and reproducible commands.

## Case-study data and chart patterns

The HTML tables define each chart's labels, values, and highlight. Add a labeled table and its optional chart container inside a chart view, then use native radios for any additional views. Keep every table and the supporting interpretation reachable with scripts disabled. Use real dates, units, cohort definitions, and source links, and check any change against the original published figures.

- **UltraTrain** uses the 19 published pre-JFK 50 weekly totals and five previously published approximate elapsed-pace values. The separate Python example uses synthetic CSV fixtures. Run the documented command from the [sample README](projects/ultratrain/README.md) to verify the example output.
- **Championship DNA** uses the historical first and second scoring margins and the 2023–24 first and second margins already stated in the published case. The [five-team SQLite sample](projects/championship-dna/README.md) calculates regular-season win percentage and has its own CSV and sources. Tableau loads only on request. Keep a direct workbook link and the first-party findings and tables alongside it.

Chart.js was the first library evaluated. Its canvas interaction options are useful for larger or multi-series charts, which still need an accessible HTML alternative. For the current small datasets, native selects, direct bar labels, and table-backed charts give visitors the same evidence with less code to deliver and maintain. Plotly's larger interactive bundles and Motion's animation runtime are deferred until an experiment needs them. The case layouts use ordinary CSS grids inspired by the reviewed Magic UI pipeline. The reproducibility links follow the standalone, documented examples reviewed in Simon Willison's Tools Guide. [Chart.js accessibility](https://www.chartjs.org/docs/latest/general/accessibility.html) · [Plotly bundles](https://github.com/plotly/plotly.js/blob/main/dist/README.md) · [Motion](https://motion.dev/docs/animate) · [Magic UI Animated Beam](https://magicui.design/docs/components/animated-beam) · [Tools Guide](https://github.com/simonw/tools/blob/main/TOOLS_GUIDE.md)

## Third-party assets and implementation references

The public pages locally serve three unmodified Latin WOFF2 files from the Fontsource 5.3.0 distributions. Each uses the SIL Open Font License 1.1. Its copyright and license text are included with the font in `assets/fonts/`.

| Asset | Source | Notice |
| --- | --- | --- |
| Inter Variable, normal | [Fontsource Inter 5.3.0](https://www.npmjs.com/package/@fontsource-variable/inter/v/5.3.0) | [Inter OFL](assets/fonts/Inter-OFL.txt) |
| Literata 400, normal | [Fontsource Literata 5.3.0](https://www.npmjs.com/package/@fontsource/literata/v/5.3.0) | [Literata OFL](assets/fonts/Literata-OFL.txt) |
| IBM Plex Mono 500, normal | [Fontsource IBM Plex Mono 5.3.0](https://www.npmjs.com/package/@fontsource/ibm-plex-mono/v/5.3.0) | [IBM Plex Mono OFL](assets/fonts/IBM-Plex-Mono-OFL.txt) |

The case-study disclosure uses the unmodified [Lucide 0.468.0 ChevronDown SVG](https://github.com/lucide-icons/lucide/blob/f12b0de177fbc2a6795e99be065887e72b237123/icons/chevron-down.svg). The [Lucide ISC notice](assets/icons/Lucide-LICENSE.txt) and [Feather MIT notice](assets/icons/Feather-LICENSE.txt) accompany the local asset.

The homepage adapts the patterns below using original markup and CSS. The approved Figma frames are the visual reference. The charts use published UltraTrain and Championship DNA values.

| Reference | Implemented or evaluated pattern |
| --- | --- |
| [Brittany Chiang’s featured component](https://github.com/bchiang7/v4/blob/main/src/components/sections/featured.js) | Project artifact, short description, methods, and explicit case link in one card. The layout and links use native HTML and CSS. |
| [Anna Barto’s product case](https://www.annabarto.com/airtable-app) | Evidence appears early, with findings and methods explained in the linked case studies. |
| [Magic UI Bento Grid](https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/bento-grid.tsx) | Use a CSS Grid container for paired cards with independently sized figures. The approved hybrid uses equal column tracks. |
| [Jonathan Ruiz’s style guide](https://www.jonathanruiz.net/styleguide) | Keep short navigation labels and use text treatments for hover and current destinations. |
| [Motion animation API](https://motion.dev/docs/animate) | Use short CSS color transitions for controls and suppress transitions on reduced motion. A library becomes useful if a future interaction requires coordinated motion. |
| [Simon Willison’s Tools Guide](https://github.com/simonw/tools/blob/main/TOOLS_GUIDE.md) | Link Lab previews to independently documented, reproducible Python and SQL examples. |
| [Lucide ArrowUpRight](https://github.com/lucide-icons/lucide/blob/main/icons/arrow-up-right.svg) | Evaluated as a local SVG candidate. The approved homepage uses explicit text labels for its actions. |
