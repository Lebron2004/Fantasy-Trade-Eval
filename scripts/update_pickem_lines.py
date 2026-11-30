#!/usr/bin/env python3
"""
Which player props the apps have actually posted right now, from free sources (no key, no credits), so picks are only
players you can really bet on. The free Odds API plan only has credits to price a game or two a day (and some days
none), so these feeds are what keeps the "only bets I can place" check working:

  - ESPN's odds feed: the sportsbook ESPN shows (DraftKings, formerly ESPN BET) posts every player prop it offers for
    each NFL, NBA, NHL and MLB game, with both prices. These rows count as a real sportsbook line.
  - PrizePicks and Underdog boards (pick'em apps; lines only, their payouts depend on the entry).
  - Sleeper's pick'em board, when it answers.

Each source is best effort: one that refuses automated requests or changes its format is skipped, the run says so in
the log, and the rest goes on. College stays game lines only, so only pro leagues are read.

Merges into site/data/props/odds.json, the file update_odds.py writes, as rows [app, line, over price, under price,
model chance, link over, link under]. An app read here replaces that app's older rows for the same prop (lines move
during the day), so the file can be refreshed every couple of hours without spending Odds API credits. best_bets.py
runs after this and, in any game the apps have posted, only picks props that are posted at a line the model can price.

Run after update_odds.py, before the second best_bets.py (and on its own in the refresh-lines workflow).
--check reads every source and prints what came back (and a sample of anything it couldn't map), writing nothing.
Standard library only.
"""
import json, os, re, sys, time, urllib.error, urllib.request
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from difflib import SequenceMatcher

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from update_odds import MARKET, model_over, norm, player_docs   # same name key and line pricing as the odds file

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, "site", "data", "props")
CHECK = "--check" in sys.argv
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9"}

# each feed's stat names (lowercased, letters and digits only, after dropping filler words) -> our prop keys
STAT = {
    "nfl": {"passyards": "pyd", "passingyards": "pyd", "passyds": "pyd", "passtds": "ptd", "passingtds": "ptd",
            "passingtouchdowns": "ptd", "passtouchdowns": "ptd", "passcompletions": "cmp", "completions": "cmp",
            "passingcompletions": "cmp", "rushyards": "ruyd", "rushingyards": "ruyd", "rushyds": "ruyd",
            "receivingyards": "reyd", "recyards": "reyd", "receivingyds": "reyd", "receptions": "rec",
            "rushrecyds": "ruyd+reyd", "rushrecyards": "ruyd+reyd", "rushingreceivingyards": "ruyd+reyd",
            "rushandreceivingyards": "ruyd+reyd", "rushingandreceivingyards": "ruyd+reyd", "rushreceivingyards": "ruyd+reyd",
            "passingcompletions": "cmp", "passcompletion": "cmp", "passingtouchdownpasses": "ptd", "touchdownpasses": "ptd"},
    "nba": {"points": "pts", "rebounds": "reb", "assists": "ast", "ptsrebsasts": "pts+reb+ast", "pointsreboundsassists": "pts+reb+ast",
            "pra": "pts+reb+ast", "ptsrebs": "pts+reb", "pointsrebounds": "pts+reb", "pr": "pts+reb", "ptsasts": "pts+ast",
            "pointsassists": "pts+ast", "pa": "pts+ast", "rebsasts": "reb+ast", "reboundsassists": "reb+ast", "ra": "reb+ast",
            "3ptmade": "fg3", "threepointersmade": "fg3", "3pointersmade": "fg3", "threes": "fg3", "3pointfieldgoalsmade": "fg3",
            "threepointfieldgoalsmade": "fg3", "3ptfieldgoalsmade": "fg3", "madethrees": "fg3", "3pm": "fg3",
            "3pointfieldgoals": "fg3", "threepointfieldgoals": "fg3", "3pointers": "fg3", "threepointers": "fg3", "pointsreboundsassists": "pts+reb+ast",
            "pointsassistsrebounds": "pts+reb+ast", "3pt": "fg3", "assistsrebounds": "reb+ast"},
    "nhl": {"shotsongoal": "sog", "shots": "sog", "sog": "sog", "points": "pts", "hits": "hit"},
    "mlb": {"hits": "h", "totalbases": "tb", "bases": "tb", "hitsrunsrbis": "h+r+rbi", "hitsrunsrbi": "h+r+rbi",
            "pitcherstrikeouts": "k", "strikeouts": "k", "strikeoutsthrown": "k", "pitchingouts": "outs", "pitchouts": "outs",
            "outs": "outs", "outsrecorded": "outs", "hitsallowed": "ha", "pitcherhitsallowed": "ha"},
}
FILLER = re.compile(r"\([^)]*\)|\b(total|player|o/?u|over/?under|alt|alternate|game|and|made)\b")
BOOK_NAME = {"draftkings": "DraftKings", "espnbet": "ESPN BET", "fanduel": "FanDuel", "betmgm": "BetMGM"}
APP_NAME = {"prizepicks": "PrizePicks", "underdog": "Underdog", "sleeper": "Sleeper"}


def key_of(sport, label):
    s = FILLER.sub(" ", (label or "").lower())
    return STAT[sport].get(re.sub(r"[^a-z0-9]", "", s))


def num(v):
    try:
        return float(str(v).replace("+", ""))
    except (TypeError, ValueError):
        return None


def get(url, headers=None, tries=3):
    """GET JSON; 429 and 5xx wait and try again (a board that rate-limits a burst usually answers a few seconds later)."""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == tries - 1:
                raise
            wait = num(e.headers.get("Retry-After")) or 4 * (i + 1)
            time.sleep(min(30, wait))
        except (urllib.error.URLError, TimeoutError):
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def first_ok(urls, headers=None):
    """The first of several endpoint versions that answers (feeds retire old versions with 404/410/426)."""
    err = None
    for u in urls:
        try:
            return get(u, headers), u
        except Exception as e:
            err = f"{u.split('//')[1].split('?')[0]}: {str(e)[:80]}"
    raise RuntimeError(err)


# ---------- ESPN (the sportsbook ESPN shows, with prices) ----------
ESPN_LEAGUE = {"nfl": "football/nfl", "nba": "basketball/nba", "nhl": "hockey/nhl", "mlb": "baseball/mlb"}
CORE = "https://sports.core.api.espn.com/v2/sports/"
SITE = "https://site.api.espn.com/apis/site/v2/sports/"


def espn_events(sport):
    """Games that haven't started, today and the next two days (the whole week for the NFL)."""
    out, seen = [], set()
    days = 7 if sport == "nfl" else 3
    for i in range(days):
        d = (date.today() + timedelta(days=i)).strftime("%Y%m%d")
        try:
            sb = get(f"{SITE}{ESPN_LEAGUE[sport]}/scoreboard?dates={d}&limit=100")
        except Exception:
            continue
        for e in sb.get("events", []):
            st = ((e.get("status") or {}).get("type") or {}).get("state")
            if e.get("id") in seen or st not in (None, "pre"):
                continue
            seen.add(e["id"])
            comp = (e.get("competitions") or [{}])[0]
            teams = [c.get("team", {}).get("id") for c in comp.get("competitors", [])]
            out.append((e["id"], comp.get("id") or e["id"], [t for t in teams if t]))
    return out


def ref_id(ref):
    m = re.search(r"/athletes/(\d+)", ref or "")
    return m.group(1) if m else None


def espn_roster(sport, team_id, names):
    try:
        r = get(f"{SITE}{ESPN_LEAGUE[sport]}/teams/{team_id}/roster")
    except Exception:
        return
    groups = r.get("athletes") or []
    for g in groups:
        for a in (g.get("items") if isinstance(g, dict) and "items" in g else [g]):
            if isinstance(a, dict) and a.get("id") and (a.get("fullName") or a.get("displayName")):
                names[str(a["id"])] = a.get("fullName") or a.get("displayName")


def espn_line(item):
    """(line, over price, under price) from one ESPN prop row, whichever of its shapes it comes in."""
    cur = item.get("current") or {}
    odds = item.get("odds") or {}
    line = None
    for v in ((cur.get("target") or {}).get("value"), (cur.get("total") or {}).get("value"),
              (odds.get("total") or {}).get("value"), item.get("line"), (item.get("target") or {}).get("value")):
        line = num(v)
        if line is not None:
            break
    def am(side):
        for src in (cur.get(side), odds.get(side), item.get(side)):
            if not isinstance(src, dict):
                continue
            v = src.get("american")
            if v in (None, "") and isinstance(src.get("odds"), dict):
                v = src["odds"].get("american")
            if v not in (None, ""):
                n = num(100 if str(v).upper() == "EVEN" else v)
                if n is not None:
                    return int(n)
        return None
    return line, am("over"), am("under")


def espn(sport, found, report):
    events = espn_events(sport)
    names, rosters, n, unmapped, sample, lines = {}, set(), 0, {}, None, {}
    providers_seen = {}
    for eid, cid, teams in events[:16]:
        base = f"{CORE}{ESPN_LEAGUE[sport].replace('/', '/leagues/')}/events/{eid}/competitions/{cid}/odds"
        try:
            provs = get(base + "?lang=en&region=us&limit=50").get("items", [])
        except Exception as e:
            provs = []
            if CHECK and eid == events[0][0]:
                print(f"  espn {sport}: odds list for {eid} failed ({str(e)[:80]})")
        if CHECK and eid == events[0][0]:
            print(f"  espn {sport}: odds list for {eid}: {json.dumps(provs)[:600]}")
        pids = []
        for p in provs:
            pr = p.get("provider") or {}
            pid = str(pr.get("id") or "") or (re.search(r"/odds/(\d+)", p.get("$ref", "")) or [None, None])[1]
            if pid and pid not in pids:
                pids.append(pid)
                providers_seen[pid] = pr.get("name") or providers_seen.get(pid) or pid
        for pid in pids or ["100", "58"]:
            try:
                data = get(f"{base}/{pid}/propBets?lang=en&region=us&limit=1000")
            except Exception as e:
                if CHECK and eid == events[0][0]:
                    print(f"  espn {sport}: propBets {pid} for {eid} failed ({str(e)[:80]})")
                continue
            if CHECK and eid == events[0][0]:
                print(f"  espn {sport}: propBets {pid} for {eid}: {data.get('count')} rows, keys {list(data)[:8]}")
            items = data.get("items") or []
            if not items:
                continue
            book = re.sub(r"[^a-z0-9]", "", (providers_seen.get(pid) or "espnbet").lower()) or "espnbet"
            if book.isdigit():
                book = {"58": "espnbet", "100": "draftkings"}.get(book, "espn" + book)
            report["books"][book] = BOOK_NAME.get(book) or providers_seen.get(pid) or book
            for t in teams:
                if t not in rosters:
                    rosters.add(t)
                    espn_roster(sport, t, names)
            for it in items:
                typ = it.get("type") or {}
                label = typ.get("name") or typ.get("displayName") or typ.get("abbreviation") or it.get("name")
                key = key_of(sport, label)
                aid = ref_id((it.get("athlete") or {}).get("$ref"))
                if not key:
                    unmapped[label] = unmapped.get(label, 0) + 1
                    sample = sample or it
                    continue
                if aid and aid not in names:
                    try:
                        a = get((it["athlete"]["$ref"]).replace("http://", "https://"))
                        names[aid] = a.get("fullName") or a.get("displayName")
                    except Exception:
                        names[aid] = None
                who = names.get(aid)
                line, po, pu = espn_line(it)
                if not who or line is None:
                    sample = sample or it
                    continue
                lines.setdefault((norm(who), key, book, who), []).append(line)
            break      # one sportsbook per game is enough to know what's posted
    # ESPN lists each side of a prop as its own row, without saying which; the main line is the one posted on both
    # sides (most rows), and the feed's prices can't be tied to a side, so the row keeps the line only
    for (nm, key, book, who), ls in lines.items():
        c = Counter(ls)
        top = max(c.values())
        tied = sorted(l for l in c if c[l] == top)
        found.setdefault((sport, nm, key), {})[book] = (tied[len(tied) // 2], None, None, 0, who)
        n += 1
    if CHECK:
        print(f"  espn {sport}: {len(events)} upcoming games, providers {providers_seen}")
        if unmapped:
            print(f"  espn {sport}: unmapped prop types {dict(sorted(unmapped.items(), key=lambda x: -x[1])[:15])}")
        if sample:
            print(f"  espn {sport}: sample row {json.dumps(sample)[:900]}")
    return n


# ---------- pick'em boards ----------
PP_LEAGUE = {"nfl": 9, "nba": 7, "nhl": 8, "mlb": 2}


def prizepicks(sport, found):
    q = f"projections?league_id={PP_LEAGUE[sport]}&per_page=1000&single_stat=true&game_mode=pickem"
    hdr = {"Referer": "https://app.prizepicks.com/", "Origin": "https://app.prizepicks.com"}
    errs = []
    data = None
    for attempt in range(3):          # its edge refuses bursts (403/429) for a few seconds at a time
        for host in ("partner-api", "api"):
            try:
                data = get(f"https://{host}.prizepicks.com/{q}", hdr, tries=1)
                break
            except Exception as e:
                errs.append(f"{host} {str(e)[11:40]}")
        if data is not None:
            break
        time.sleep(15 * (attempt + 1))
    if data is None:
        raise RuntimeError("; ".join(errs[-4:]))
    names = {i["id"]: i.get("attributes", {}).get("name") for i in data.get("included", []) if i.get("type") in ("new_player", "player")}
    n = 0
    for p in data.get("data", []):
        a = p.get("attributes", {})
        if a.get("odds_type", "standard") != "standard" or (a.get("status") or "pre_game") != "pre_game":
            continue      # demons and goblins pay differently; started games are off the board
        rel = (p.get("relationships", {}).get("new_player") or p.get("relationships", {}).get("player") or {}).get("data") or {}
        key, who, line = key_of(sport, a.get("stat_type")), names.get(rel.get("id")), num(a.get("line_score"))
        if key and who and line is not None:
            found.setdefault((sport, norm(who), key), {})["prizepicks"] = (line, None, None, 0, who)
            n += 1
    return n


UD_SPORT = {"NFL": "nfl", "NBA": "nba", "NHL": "nhl", "MLB": "mlb"}


def underdog(found):
    data, _ = first_ok([f"https://api.underdogfantasy.com/{v}/over_under_lines"
                        for v in ("beta/v6", "v6", "beta/v7", "v1", "beta/v5")],
                       {"Referer": "https://underdogfantasy.com/", "Origin": "https://underdogfantasy.com",
                        "Client-Type": "web", "Client-Version": "20241201000000"})
    players = {p["id"]: p for p in data.get("players", [])}
    apps = {a["id"]: a for a in data.get("appearances", [])}
    n = 0
    for ln in data.get("over_under_lines", []):
        if ln.get("status", "active") != "active":
            continue
        st = (ln.get("over_under") or {}).get("appearance_stat") or {}
        ap = apps.get(st.get("appearance_id")) or {}
        pl = players.get(ap.get("player_id")) or {}
        sport = UD_SPORT.get(str(pl.get("sport_id") or "").upper())
        if not sport:
            continue
        key = key_of(sport, st.get("display_stat")) or key_of(sport, st.get("stat"))
        who = f"{pl.get('first_name', '')} {pl.get('last_name', '')}".strip()
        line = num(ln.get("stat_value"))
        if key and who and line is not None:
            found.setdefault((sport, norm(who), key), {})["underdog"] = (line, None, None, 0, who)
            n += 1
    return n


SLEEPER_SPORT = {"nfl": "nfl", "nba": "nba", "nhl": "nhl", "mlb": "mlb"}


def sleeper(found):
    data = get("https://api.sleeper.app/lines/available?dynamic=true&include_preseason=false")
    if not isinstance(data, list):
        raise RuntimeError("unexpected format")
    by_sport, n = {}, 0
    for ln in data:
        sport = SLEEPER_SPORT.get((ln.get("sport") or "").lower())
        if sport and ln.get("status", "active") == "active" and ln.get("subject_type", "player") == "player":
            by_sport.setdefault(sport, []).append(ln)
    for sport, lines in by_sport.items():
        try:
            people = get(f"https://api.sleeper.app/v1/players/{sport}")
        except Exception:
            continue
        for ln in lines:
            pl = people.get(str(ln.get("subject_id"))) or {}
            who = pl.get("full_name") or f"{pl.get('first_name', '')} {pl.get('last_name', '')}".strip()
            key = key_of(sport, ln.get("wager_type"))
            opts = [o for o in ln.get("options", []) if o.get("outcome") in ("over", "under")]
            line = num(opts[0].get("outcome_value")) if opts else None
            if key and who and line is not None:
                found.setdefault((sport, norm(who), key), {})["sleeper"] = (line, None, None, 0, who)
                n += 1
    return n


# ---------- matching feed names to the model's players ----------
def matcher(docs):
    """Feed name -> the model's player: exact first, then first initial + last name, then a close spelling
    (Nic/Nicolas, Herb/Herbert, a dropped middle name), only when one player fits."""
    by_last = {}
    for n in docs:
        w = n.split()
        if w:
            by_last.setdefault(w[-1], []).append(n)

    def find(name):
        if name in docs:
            return name
        w = name.split()
        if not w:
            return None
        same = by_last.get(w[-1], [])
        ini = [n for n in same if n[0] == name[0]]
        if len(ini) == 1 and (len(same) == 1 or SequenceMatcher(None, name, ini[0]).ratio() > 0.6):
            return ini[0]
        close = [n for n in docs if SequenceMatcher(None, name, n).ratio() >= 0.9]
        return close[0] if len(close) == 1 else None
    return find


def main():
    found, report = {}, {"books": {}}
    sources = []
    # PrizePicks refuses back-to-back league requests, so each league's ESPN games are read in between
    for sport in ESPN_LEAGUE:
        try:
            print(f"lines: PrizePicks {sport} {prizepicks(sport, found)} props")
            sources.append("PrizePicks")
        except Exception as e:
            print(f"lines: PrizePicks {sport} skipped ({str(e)[:140]})")
        try:
            k = espn(sport, found, report)
            print(f"lines: ESPN sportsbook {sport} {k} props")
            if k:
                sources.append("ESPN (" + "/".join(sorted(set(report["books"].values()))) + ")")
        except Exception as e:
            print(f"lines: ESPN sportsbook {sport} skipped ({str(e)[:120]})")
    for name, fn in (("Underdog", underdog), ("Sleeper", sleeper)):
        try:
            print(f"lines: {name} {fn(found)} props")
            sources.append(name)
        except Exception as e:
            print(f"lines: {name} skipped ({str(e)[:140]})")
    per = {}
    for (sport, _, _), apps in found.items():
        for app in apps:
            per[(sport, app)] = per.get((sport, app), 0) + 1
    print("lines: by sport and app " + ", ".join(f"{s} {a} {n}" for (s, a), n in sorted(per.items())))
    if CHECK:
        return
    if not found:
        print("lines: no app's lines could be read; best bets go on the Odds API lines alone (if any)")
        return
    path = os.path.join(PROPS, "odds.json")
    try:
        odds = json.load(open(path, encoding="utf-8"))
    except Exception:
        odds = None
    now = datetime.now(timezone.utc).isoformat(timespec="minutes")
    if not odds or not isinstance(odds.get("props"), dict):
        odds = {"updated": now, "source": "", "books": {}, "props": {}, "games": {}}
    odds.setdefault("books", {})
    odds["updated"] = now
    docs, finders, added, unmatched, fresh = {}, {}, 0, {}, set()
    for (sport, who, key), lines in found.items():
        if key not in MARKET.get(sport, {}) and key != "hit":
            continue
        if sport not in docs:
            docs[sport] = player_docs(sport)
            finders[sport] = matcher(docs[sport])
        hit = finders[sport](who)
        if hit is None:
            unmatched[sport] = unmatched.get(sport, 0) + 1
            continue           # not a player the model prices (no recent games, or not on a team with a game)
        doc = docs[sport][hit][0]
        rows = odds["props"].setdefault(sport, {}).setdefault(hit, {}).setdefault(key, [])
        for app, (line, po, pu, _, _) in lines.items():
            rows[:] = [r for r in rows if r[0] != app]     # this run's line replaces the app's older one
            rows.append([app, line, po, pu, model_over(doc, sport, key, line), None, None])
            odds["books"].setdefault(app, report["books"].get(app) or APP_NAME.get(app, app))
            fresh.add((sport, hit, key, app))
            added += 1
    # a pick'em board read this run lists everything it offers, so a prop it no longer lists has come down
    # (player ruled out, game started); those older rows go
    boards = {(s, a) for (s, a) in per if a in APP_NAME}
    dropped = 0
    for sport, players in odds["props"].items():
        for who, keys in players.items():
            for key, rows in keys.items():
                keep = [r for r in rows if (sport, r[0]) not in boards or (sport, who, key, r[0]) in fresh]
                dropped += len(rows) - len(keep)
                rows[:] = keep
    odds["lines_updated"] = now
    odds["source"] = ", ".join((["The Odds API"] if odds.get("games_priced") else []) + sorted(set(sources)))
    os.makedirs(PROPS, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(odds, f, ensure_ascii=False, separators=(",", ":"))
    print(f"lines: {added} lines written, {dropped} taken-down lines removed, "
          f"names not matched to a model player {unmatched or 0}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"lines: FAILED ({e})")
    sys.exit(0)
