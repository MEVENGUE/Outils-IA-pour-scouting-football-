"""Rebuild worldcup26.json with Python 3.10+ and the standard library.

python scripts/build_worldcup.py
python scripts/build_worldcup.py --csv-dir /path/to/Worldcup26/data/csv --check
"""

import argparse
import csv
import io
import json
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen


REVISION = "7cc05cdc046f505939bb27f5097e22f9a2cb8a7d"
BASE_URL = f"https://raw.githubusercontent.com/Alamyy/Worldcup26/{REVISION}/data/csv"
OUTPUT = Path(__file__).resolve().parents[1] / "frontend/public/data/worldcup26.json"
IDENTITY = ("match_id", "match_team_id", "team_id", "team", "shirt_number", "player_id", "player_name")
DISPLAY_NAMES = {
    "Kylian MBAPPE": "Kylian Mbappé",
    "Ousmane DEMBELE": "Ousmane Dembélé",
}
ABBREVIATIONS = {
    ("France", "7", "DEMBELE"): "Ousmane DEMBELE",
    ("Netherlands", "24", "Crysencio"): "Crysencio SUMMERVILLE",
    ("Morocco", "8", "OUNAHI"): "Azzedine OUNAHI",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_csv(table, directory):
    if directory:
        raw = (directory / f"{table}.csv").read_bytes()
    else:
        with urlopen(f"{BASE_URL}/{table}.csv", timeout=45) as response:
            raw = response.read()
    return list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig")), strict=True))


def index(rows, *columns):
    result = {}
    for row in rows:
        key = tuple(row[c] for c in columns)
        require(all(key) and key not in result, f"Missing or duplicate {columns}: {key}")
        result[key] = row
    return result


def check_identity(row, appearances):
    key = (row["appearance_id"],)
    require(key in appearances and all(row[k] == appearances[key][k] for k in IDENTITY),
            f"Unmatched player, team or match: {key}")


def individual_stats(attack, defense, attempts):
    key = attack["appearance_id"]
    made, won = map(int, defense["tackles_made_won"].split("/"))
    stats = {
        "appearances": 1,
        "goals": int(attack["goals"]),
        "shots": int(attack["attempts_at_goal"]),
        "shots_on_target": sum("On Target" in event for event in attempts),
        "passes_attempted": int(attack["passes_attempted"]),
        "passes_completed": int(attack["passes_completed"]),
        "crosses_completed": int(attack["crosses_completed"]),
        "line_breaks_completed": int(attack["line_breaks_completed"]),
        "recoveries": int(defense["possession_regains"]),
        "aerials_won": int(defense["duels_won_aerial"]),
        "physical_duels_won": int(defense["duels_won_physical"]),
        "tackles_won": won,
        "interceptions": int(defense["interceptions"]),
        "clearances": int(defense["clearances"]),
        "blocks": int(defense["blocks"]),
    }
    require(min(stats.values()) >= 0 and won <= made, f"Invalid count: {key}")
    for field in ("passes", "crosses", "line_breaks"):
        require(stats[field + "_completed"] <= int(attack[field + "_attempted"]),
                f"Completions exceed attempts for {field}: {key}")
    require(stats["shots"] == len(attempts), f"Inconsistent shot count: {key}")
    return stats


def check_teams(totals, team_stats, own_goals, contested):
    games = defaultdict(list)
    for side in totals:
        games[team_stats[side, "Possession"]["match_id"]].append(side)
    require(len(games) == 104 and len(totals) == 208, "Incomplete tournament")
    for game, sides in games.items():
        require(len(sides) == 2, f"Invalid teams in {game}")
        possession = sum(Decimal(team_stats[side, "Possession"]["value"]) for side in sides)
        contest = Decimal(contested[game,]["value"])
        require(0 <= contest <= 100 and abs(possession + contest - 100) <= Decimal("0.1"),
                f"Inconsistent possession: {game}")
        first, second = sides
        for side, opponent in ((first, second), (second, first)):
            stats = totals[side]
            expected = {
                "Attempts at Goal (On Target)": f"{stats['shots']} ({stats['shots_on_target']})",
                "Total Passes (Complete)": f"{stats['passes_attempted']} ({stats['passes_completed']})",
                "Completed Line Breaks": str(stats["line_breaks_completed"]),
                "Crosses": str(stats["crosses_attempted"]),
                "Goals": str(stats["goals"] + own_goals[opponent]),
            }
            for metric, value in expected.items():
                require(team_stats[side, metric]["value"] == value, f"Mismatch: {side} {metric}")


def build(directory=None):
    roster = index(read_csv("match_appearances", directory), "appearance_id")
    appearances = {k: r for k, r in roster.items() if r["appeared"] == "True"}
    require(len(roster) == 5392 and len(appearances) == 3288, "Unexpected appearance coverage")
    attack = index(read_csv("player_in_possession_distributions", directory), "appearance_id")
    defense = index(read_csv("player_out_of_possession", directory), "appearance_id")
    require(appearances.keys() == attack.keys() == defense.keys(), "Incomplete player statistics")
    team_rows = read_csv("team_key_stats", directory)
    teams = index((r for r in team_rows if r["team_id"] != "CONTEST"), "match_team_id", "metric")
    contested = index((r for r in team_rows if r["team_id"] == "CONTEST"), "match_id")
    attempts = defaultdict(list)
    for event in index(read_csv("attempts_at_goal", directory), "event_id").values():
        check_identity(event, appearances)
        attempts[event["appearance_id"]].append(event["outcome"])

    # Match 47 uses GHA for Uzbekistan. Use the actual team name and squad number
    # across matches, checking the names too because three reports truncate them.
    players = defaultdict(Counter)
    names = {}
    played = defaultdict(set)
    totals = defaultdict(Counter)
    own_goals = Counter()
    incomplete_shots = set()
    for key, row in appearances.items():
        check_identity(attack[key], appearances)
        check_identity(defense[key], appearances)
        side = row["match_team_id"]
        team = row["team"]
        player = (team, row["shirt_number"])
        match = row["match_id"]
        require(match not in played[player], f"Duplicate appearance: {player} {match}")
        played[player].add(match)
        name = ABBREVIATIONS.get((*player, row["player_name"]), row["player_name"])
        require(name and names.setdefault(player, name) == name, f"Ambiguous squad number: {player}")
        possession = teams[side, "Possession"]
        pct = Decimal(possession["value"])
        require(possession["match_id"] == match and possession["team"] == team
                and possession["unit"] == "%" and 0 <= pct <= 100, f"Invalid possession: {side}")

        shots = attempts[row["appearance_id"]]
        stats = individual_stats(attack[key], defense[key], shots)
        require(len(row["goal_minutes"].split()) == stats["goals"], f"Goal mismatch: {key}")
        if shots.count("On Target - Goal") != stats["goals"]:
            incomplete_shots.add(player)
        players[player].update(stats)
        players[player]["team_possession"] += pct
        totals[side].update(stats)
        totals[side]["crosses_attempted"] += int(attack[key]["crosses_attempted"])
        own_goals[side] += len(row["own_goal_minutes"].split())

    check_teams(totals, teams, own_goals, contested)
    require(len(players) == 1039 and len({team for team, _ in players}) == 48, "Incomplete squads")
    require(len(incomplete_shots) == 5, "Shot discrepancies changed, review before publishing")
    result = []
    for player, stats in players.items():
        full = names[player]
        name = DISPLAY_NAMES.get(full, full.title())
        stats["team_possession"] = float(round(stats["team_possession"] / stats["appearances"], 2))
        if player in incomplete_shots:
            del stats["shots"], stats["shots_on_target"]
        result.append({"name": name, "team": player[0], "metrics": dict(stats)})
    index(result, "team", "name")
    return sorted(result, key=lambda row: (row["team"], row["name"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv-dir", type=Path, help=f"Local data/csv checkout of {REVISION}")
    parser.add_argument("--check", action="store_true", help="Verify without writing")
    args = parser.parse_args()
    rows = build(args.csv_dir)
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    if args.check:
        require(OUTPUT.read_text(encoding="utf-8") == payload, f"Stale archive: {OUTPUT}")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(payload, encoding="utf-8", newline="\n")
    print(f"{OUTPUT.name}: {len(rows)} players, {sum(r['metrics']['appearances'] for r in rows)} appearances")


if __name__ == "__main__":
    main()
