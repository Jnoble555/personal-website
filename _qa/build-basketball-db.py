"""Rebuild the browser SQLite fixture from the existing public CSV."""
import csv
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parents[1]
csv_path = root / "projects/championship-dna/champions_2020_2024.csv"
with csv_path.open(encoding="utf-8", newline="") as file:
    rows = list(csv.DictReader(file))
target = root / "lab/basketball-sql-explorer/sample.sqlite"
with sqlite3.connect(":memory:") as source:
    source.execute("CREATE TABLE championship_teams (team_name TEXT NOT NULL, year INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL)")
    records = [
        (row["team_name"], int(row["year"]), int(row["wins"]), int(row["losses"]))
        for row in rows
    ]
    source.executemany("INSERT INTO championship_teams VALUES (?, ?, ?, ?)", records)
    source.commit()
    with sqlite3.connect(target) as output:
        source.backup(output)
print("Built five-team SQLite sample")
