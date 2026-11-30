#!/usr/bin/env python3
"""
Which player props the pick'em apps have actually posted today, free (no key, no credits): PrizePicks and Underdog
publish their boards as JSON. This is the cheap way to know a player is really available to bet, since the free
Odds API plan only has credits to price a few games a day.

Merges the lines into site/data/props/odds.json as pick'em rows ([app, line, None, None, model chance, None, None]),
the same shape update_odds.py writes for PrizePicks there, and only where that app isn't already listed for the prop.
Creates odds.json when update_odds.py didn't run (no ODDS_API_KEY). best_bets.py runs after this and, in any game
the apps have posted, only picks props that are posted, so the page never tells you to bet a player no app lists.

Best effort: either board can refuse automated requests some days; then it's skipped and the rest goes on.
Run after update_odds.py, before the second best_bets.py. Standard library only.
"""
import json, os, re, sys, urllib.request
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from update_odds import MARKET, model_over, norm, player_docs   # same name key and line pricing as the odds file

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, "site", "data", "props")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept": "application/json"}

# each board's stat names (lowercased, letters and digits only) -> our prop keys
STAT = {
    "nfl": {"passyards": "pyd", "passingyards": "pyd", "passtds": "ptd", "passingtds": "ptd", "passingtouchdowns": "ptd",
            "passcompletions": "cmp", "completions": "cmp", "passingcompletions": "cmp", "rushyards": "ruyd", "rushingyards": "ruyd",
            "receivingyards": "reyd", "recyards": "reyd", "receptions": "rec", "rushrecyds": "ruyd+reyd", "rushrecyards": "ruyd+reyd",
            "rushingreceivingyards": "ruyd+reyd", "rushandreceivingyards": "ruyd+reyd"},
    "nba": {"points": "pts", "rebounds": "reb", "assists": "ast", "ptsrebsasts": "pts+reb+ast", "pointsreboundsassists": "pts+reb+ast",
            "ptsrebs": "pts+reb", "pointsrebounds": "pts+reb", "ptsasts": "pts+ast", "pointsassists": "pts+ast", "rebsasts": "reb+ast",
            "3ptmade": "fg3", "threepointersmade": "fg3", "3pointersmade": "fg3", "threes": "fg3"},
    "nhl": {"shotsongoal": "sog", "shots": "sog", "sog": "sog", "points": "pts", "hits": "hit"},
    "mlb": {"hits": "h", "totalbases": "tb", "hitsrunsrbis": "h+r+rbi", "pitcherstrikeouts": "k", "strikeouts": "k",
            "pitchingouts": "outs", "pitchouts": "outs", "outs": "outs", "hitsallowed": "ha"},
}
PP_LEAGUE = {"nfl": 9, "nba": 7, "nhl": 8, "mlb": 2}
UD_SPORT = {"NFL": "nfl", "NBA": "nba", "NHL": "nhl", "MLB": "mlb"}


def key_of(sport, label):
    return STAT[sport].get(re.sub(r"[^a-z0-9]", "", (label or "").lower()))


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        return json.loads(r.read())


def prizepicks(sport, found):
    data = get(f"https://api.prizepicks.com/projections?league_id={PP_LEAGUE[sport]}&per_page=1000&single_stat=true&game_mode=pickem")
    names = {i["id"]: i.get("attributes", {}).get("name") for i in data.get("included", []) if i.get("type") in ("new_player", "player")}
    n = 0
    for p in data.get("data", []):
        a = p.get("attributes", {})
        if a.get("odds_type", "standard") != "standard" or (a.get("status") or "pre_game") != "pre_game":
            continue      # demons and goblins pay differently; started games are off the board
        rel = (p.get("relationships", {}).get("new_player") or p.get("relationships", {}).get("player") or {}).get("data") or {}
        key, who, line = key_of(sport, a.get("stat_type")), names.get(rel.get("id")), a.get("line_score")
        if key and who and line is not None:
            found.setdefault((sport, norm(who), key), {})["prizepicks"] = float(line)
            n += 1
    return n


def underdog(found):
    data = get("https://api.underdogfantasy.com/beta/v5/over_under_lines")
    players = {p["id"]: p for p in data.get("players", [])}
    apps = {a["id"]: a for a in data.get("appearances", [])}
    n = 0
    for ln in data.get("over_under_lines", []):
        if ln.get("status", "active") != "active":
            continue
        st = (ln.get("over_under") or {}).get("appearance_stat") or {}
        ap = apps.get(st.get("appearance_id")) or {}
        pl = players.get(ap.get("player_id")) or {}
        sport = UD_SPORT.get(pl.get("sport_id"))
        if not sport:
            continue
        key = key_of(sport, st.get("display_stat")) or key_of(sport, st.get("stat"))
        who = f"{pl.get('first_name', '')} {pl.get('last_name', '')}".strip()
        try:
            line = float(ln.get("stat_value"))
        except (TypeError, ValueError):
            continue
        if key and who:
            found.setdefault((sport, norm(who), key), {})["underdog"] = line
            n += 1
    return n


def main():
    found = {}
    for sport in PP_LEAGUE:
        try:
            print(f"pick'em: PrizePicks {sport} {prizepicks(sport, found)} lines")
        except Exception as e:
            print(f"pick'em: PrizePicks {sport} skipped ({str(e)[:100]})")
    try:
        print(f"pick'em: Underdog {underdog(found)} lines")
    except Exception as e:
        print(f"pick'em: Underdog skipped ({str(e)[:100]})")
    if not found:
        print("pick'em: no boards read today; best bets go on the sportsbook odds alone")
        return
    path = os.path.join(PROPS, "odds.json")
    try:
        odds = json.load(open(path, encoding="utf-8"))
    except Exception:
        odds = None
    now = datetime.now(timezone.utc).isoformat(timespec="minutes")
    if not odds or not isinstance(odds.get("props"), dict):
        odds = {"updated": now, "source": "PrizePicks and Underdog boards", "books": {}, "props": {}, "games": {}}
    odds.setdefault("books", {})
    docs, added = {}, 0
    for (sport, who, key), lines in found.items():
        if key not in MARKET.get(sport, {}) and key != "hit":
            continue
        if sport not in docs:
            docs[sport] = player_docs(sport)
        doc = (docs[sport].get(who) or [None])[0]
        if doc is None:
            continue           # not a player the model prices
        rows = odds["props"].setdefault(sport, {}).setdefault(who, {}).setdefault(key, [])
        for app, line in lines.items():
            if any(r[0] == app for r in rows):
                continue
            rows.append([app, line, None, None, model_over(doc, sport, key, line), None, None])
            odds["books"].setdefault(app, {"prizepicks": "PrizePicks", "underdog": "Underdog"}[app])
            added += 1
    odds["pickem_updated"] = now
    if odds.get("source") and "PrizePicks" not in odds["source"]:
        odds["source"] += ", PrizePicks and Underdog boards"
    os.makedirs(PROPS, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(odds, f, ensure_ascii=False, separators=(",", ":"))
    print(f"pick'em: {added} lines added to the odds file")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"pick'em: FAILED ({e})")
    sys.exit(0)
