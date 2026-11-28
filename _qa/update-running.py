"""Render approved weekly data into static HTML, including no-JavaScript fallbacks."""
import argparse
import datetime as dt
import json
from pathlib import Path

from running_data import validate as validate_data
from running_dashboard import render_current

ROOT = Path(__file__).resolve().parents[1]


def rows(weeks):
    peak = max(week["miles"] for week in weeks)
    result = []
    for week in weeks:
        date = dt.date.fromisoformat(week["week"])
        label = date.strftime("%b") + " " + str(date.day)
        highlight = " data-highlight" if week["miles"] == peak else ""
        result.append(f'<tr{highlight}><th scope="row">{label}</th><td data-value="{week["miles"]:g}">{week["miles"]:.1f}</td></tr>')
    return "\n".join(result)


def replace_block(page, name, content):
    start = f"<!-- {name}:start -->"
    end = f"<!-- {name}:end -->"
    if page.count(start) != 1 or page.count(end) != 1:
        raise ValueError("Expected one generated block for " + name)
    before, remaining = page.split(start)
    _, after = remaining.split(end)
    return before + start + "\n" + content + "\n" + end + after


def render(data=None, private=False):
    if data is None:
        data = json.loads((ROOT / "running/training.json").read_text(encoding="utf-8"))
    validate_data(data, private=private)
    history = data["historical"]["weeks"]
    if not history:
        raise ValueError("Keep the published historical baseline")
    values = [week["miles"] for week in history]
    total = sum(values)
    metrics = [
        ("weeks", "Weeks in the published series", str(len(values))),
        ("mean", "Mean weekly miles, including zeros", f"{total / len(values):.1f} mi"),
        ("peak", "Highest recorded week", f"{max(values):.1f} mi"),
        ("zero", "Weeks with zero recorded miles", str(values.count(0))),
    ]
    summary = '<dl class="case-metrics running-metrics">\n' + "\n".join(
        f'<div><dt>{label}</dt><dd data-summary="{key}">{value}</dd></div>' for key, label, value in metrics
    ) + '</dl>\n' + f'<p class="case-note">These summaries use the {len(values)} rounded weekly values below. The weekly series sums to {total:.1f} miles; the existing case reports the rounded training total as 295 miles.</p>'
    page = (ROOT / "running/index.html").read_text(encoding="utf-8")
    page = replace_block(page, "weekly-data", rows(history))
    page = replace_block(page, "weekly-summary", summary)
    page = replace_block(page, "current-training", render_current(data, private=private))
    if private:
        kind = data['current']['data_kind']
        text = ('Synthetic demonstration — invented weekly aggregates, not Jack’s actual training.'
                if kind == 'synthetic' else 'Local draft — unapproved training aggregates.')
        page = page.replace('<main id="main" tabindex="-1">', '<main id="main" tabindex="-1"><p class="wrap training-preview-note" role="note">' + text + '</p>', 1)
        page = page.replace('</head>', '<meta name="robots" content="noindex, nofollow">\n</head>', 1)
    return page


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if committed HTML is out of date")
    args = parser.parse_args()
    page = ROOT / "running/index.html"
    result = render()
    if args.check:
        if page.read_text(encoding="utf-8") != result:
            raise SystemExit("Running HTML is stale. Run python -B _qa/update-running.py")
        print("Running data and static HTML agree")
    else:
        page.write_text(result, encoding="utf-8")
        print("Updated Running tables and summaries")
