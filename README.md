# Trade Scale

A fantasy trade analyzer for football, basketball, baseball, and hockey. Every morning a GitHub Action pulls every rostered player, updates their team, injury status, and trade value, logs any team changes (trades, signings, releases), and redeploys the site. No server, no API keys, no cost.

## Set it up (about 5 minutes)

1. **Create a repo.** On GitHub, make a new repository (public or private) and upload everything in this folder, keeping the folder structure. The `.github` folder is hidden on Mac and Linux; make sure it gets uploaded too.
2. **Turn on Pages.** Go to **Settings → Pages**, and under **Build and deployment → Source**, choose **GitHub Actions**.
3. **Allow the bot to commit.** Go to **Settings → Actions → General → Workflow permissions**, choose **Read and write permissions**, then save.
4. **Run it the first time.** Go to the **Actions** tab, pick **Update players and deploy**, and click **Run workflow**. It takes a couple of minutes. When it finishes, the job summary shows your site's link (usually `https://<your-username>.github.io/<repo-name>/`).

From then on it runs by itself every day at 11:00 UTC. To change the time, edit the `cron` line in `.github/workflows/update.yml`.

> Private repos: GitHub Pages on a private repo needs a paid GitHub plan. On a free account, make the repo public. It contains no secrets.

## Two pages

**Trade calculator** (`index.html`): put players on each side and the scale tips toward the side getting more value. Below it, a **trade report** grades the deal for your side from A+ to F with a plain ruling ("Clear win for you", "Slight overpay"), a bar showing how much of each package's value every player carries, and the factors behind the grade: value, the trained model's lean, injuries, age in dynasty, and roster spots. If the players you send are on your team in **My league**, it also grades what the deal does to your starting lineup (which counts for more than raw value, since bench depth rarely scores), shows who moves in and out of your lineup and your partner's, and warns when the deal hurts your partner enough that they're likely to say no.

**My league** (`league.html`): sync a Sleeper league (football or basketball) with just your username, or build any league by hand (ESPN, Yahoo, baseball, hockey). It's split into tabs:

- **Co-manager**: your record, playoff odds, and this week's win chance at a glance, then a ranked game plan for the week: lineup changes, injured starters, the closest start/sit call, the best pickup, the best fair trade (with how it moves your playoff odds), a player to buy, one to sell, and your weakest position. It also shows how its projection model has retuned itself.
- **Start / sit**: projected fantasy points for every player this week, adjusted for how the opposing defense treats his position (with its rank), byes, and injury designations, plus the close calls and how often the bench player would outscore the starter.
- **Buy** and **Sell**: players whose outlook beats their trade value (the trained model likes them, they're heating up, they've been unlucky against their projection, their schedule gets easier) and the reverse on your roster, each with a fair offer built from real rosters.
- **Positions**: each position graded against the league, weakest first, with the best fix: a pickup, a trade, or a buy-low target.
- **Fair offers**: deals within about 15% of even value that improve your lineup without gutting your partner's, with how likely they are to accept and how each one moves your playoff odds.
- **Playoffs**: odds for every team from 4,000 simulated seasons of the remaining schedule, your remaining opponents with win chances, and what winning or losing this week does to your odds. Sleeper leagues pull standings and the schedule automatically; for other leagues you type in records and your playoff settings.
- **Team & waivers**: your best lineup, where you stand at each position, team news, waiver pickups, power rankings, and the defense-vs-position table.

The football projections learn as the season goes: each week the page saves its projection for every player, grades itself against what they actually scored (from `data/nfl-results.json`, written every morning), and retunes how much it trusts Sleeper's projection, season average, recent form, the trained prop model, and the matchup. It checks the tuned weights on the latest week it didn't train on and shows the result, so you can see whether it's actually getting better. What it learns stays in your browser.

**Props** (`props.html`): pick a sport (football, basketball, hockey, baseball, UFC, soccer, or T20 cricket), any player or fighter, and a prop, then set the line. Props include yards, receptions, and TDs (NFL); points, rebounds, assists, threes, and combos (NBA); shots, points, goals, hits, blocks, and goalie saves (NHL); hits, total bases, home runs, RBIs, and pitcher strikeouts and outs (MLB); and fight props for UFC: to win, wins by KO/TKO, submission or decision, goes the distance, total rounds, significant strikes, takedowns, and knockdowns; shots, shots on target, anytime goalscorer, assists, fouls, cards, and keeper saves for soccer (Premier League, La Liga, Serie A, Bundesliga, Ligue 1, MLS, and the Champions League); and runs, fours, sixes, boundaries, wickets, and runs conceded for T20 cricket (IPL, Big Bash, PSL, CPL, SA20, Major League Cricket, ILT20, and men's T20 internationals between the twelve full-member nations). You get:

- **Best bets for the day**: before you pick a player, each sport shows the props the trained model thinks are most likely to hit on its next slate (today, or the next NFL week), and the three best 3-leg parlays built from them. Every player on the slate gets his strongest main prop (points, rebounds, yards, shots, hits, strikeouts and the like), taking the over or the under of his usual line, whichever the model likes more. Parlays use one leg per game so the legs don't lean on each other, and the combined chance is the three chances multiplied. Chances are colored green (strong), amber (a lean) and red (a long shot). Injured players (any tag in the daily player file), players who haven't played lately, and MLB pitchers who aren't the probable starter are left out. Tap a pick to open it at that line, or send a parlay to the slip checker to track it. `scripts/best_bets.py` rebuilds `data/props/best.json` every morning, right after the model is trained. The lines are each player's usual line, not your book's, so check the line before betting.
- **Bet to a goal**: type what you'll bet and what you want back (say $10 to get back $100) and the page finds the legs most likely to hit together whose prices multiply to at least that payout, at your app's prices where it has posted the bet (the best app's otherwise, an estimate of -115 when no app has priced it, marked ~). With a pick'em app picked it uses the usual Power Play multiples (3x for 2 picks up to 37.5x for 6) and takes the fewest picks that pay enough. It shows the payout, the model's chance of hitting it and what the ticket is worth to the model. The college tabs have it too, with game lines only.
- **Only bets you can place**: `scripts/update_pickem_lines.py` reads free betting lines (no key, no credits): DraftKings' player props through ESPN's odds feed, plus the PrizePicks, Underdog and Sleeper pick'em boards, on top of any Odds API sportsbook odds. Best bets only picks props that are actually posted, at a posted line the model can price, so a player who's out, inactive or simply not listed isn't recommended. The `Refresh betting lines` workflow re-reads the lines and re-picks every two hours from 8:30 AM to 10:30 PM Eastern (no rebuild, no Odds API credits), so a prop that's pulled drops off. On the page, "Only bets I can place" (on by default) hides picks your app (or, with no app picked, every app) hasn't posted; for NFL, NBA, NHL and MLB it never falls back to unposted picks. Picks for games that have already started are dropped. College stays game lines only.
- **A game-by-game bar chart** against the line: green for hits, red for misses. Tap a bar for the opponent, score, spread, total, and the full stat line.
- **Hit rates**: last 5, last 10, this season, last season, and against this week's opponent.
- **Situational splits**: home/away, favored/underdog, high/low totals, dome/outdoors, cold and wind, division games, and tough or soft defenses. Rows that match this week's game are highlighted.
- **Scheme matchup** (football): how he does against the blitz, against man vs. zone coverage, and against light or stacked boxes, next to how often this week's opponent does each.
- **Rest and role** (basketball and hockey): back-to-backs, days of rest, starting vs. off the bench, and big-minute games.
- **Opponent profile**: what the next opponent allows per game to his position, compared with the league average.
- **With or without a teammate**: his numbers when a teammate plays vs. sits.
- **Live tracking**: hit **Track this prop** to pin a bet. While the game is on, the Tracked props panel updates every 30 seconds with his current stat vs. the line, the live chance next to the pre-game chance, and a small chart of how it has moved. It marks Won or Lost when the bet is settled, with optional browser alerts. Opening any player whose game is live also shows a live card for the prop you're viewing. Live scores come straight from ESPN's public scoreboard in the visitor's browser (no server or key), polling only while a game is on and the tab is visible. Soccer and cricket are tracked too: a soccer player's stats are final once he's subbed off, and a cricketer's batting props finish when he's out or his side's innings ends.
- **Cash-out advice**: every tracked bet and parlay shows what it's worth right now, its live chance times what it pays (add your stake and odds for a single prop; slips carry them already). Type in the cash-out offer your book shows and it says whether to take it: **cash out** when the offer is at least what the bet is worth, **hold** when it's below, and **close call** when a long-shot ticket (a parlay of three or more legs, or one paying 4x or more) has an offer within 8% of its worth that still locks in a profit, so it's a trade of a little expected value for a sure thing. Books build a cut into offers, so most offers land below and holding wins in the long run. If the live chance drops until the offer you entered is worth taking, you get an alert.
- **Check a bet slip**: upload a screenshot from DraftKings, FanDuel, or any book, pick'em app (Higher/Lower, More/Less) or prediction market (picks like "MEM Grizzlies to win 57%" under a "MEM Grizzlies vs CHA Hornets" header, where the percentage is read as the pick's price), or paste the legs. Decimal odds (1.85) are read too. The page reads the slip in your browser (Tesseract.js OCR, loaded from jsDelivr the first time; the image never leaves your device), finds each player across all four sports, and works out the market, line, and over/under, including alt lines like "25+ Points" and yes-markets like "Anytime TD Scorer." Each leg gets its model chance, and the parlay gets the combined chance next to the book's implied odds, the edge, and the weakest leg. Same-game legs are flagged, since they're correlated. Team bets (spreads, totals, moneylines) can't be modeled, so you enter your own chance for those. One click tracks the whole parlay live.
- **A projection and model chance** built in four visible steps (recent form, opponent defense, scheme fit, game script). Enter the sportsbook's odds to see the implied chance, the no-vig chance, and the edge.
- **A trained model chance.** Every morning a LightGBM model per sport is trained on every past game in the props data (three seasons of game logs) and learns how much recent form, the line vs his history, the opponent, home/away, rest, role and minutes, and (football) the spread and total actually move the chance of clearing a line, instead of using hand-picked weights. It also reads game context: **teammates ruled out** (the targets and carries, or minutes, a game that the injured teammates leave behind, and how much more that is than in his recent games, in football, basketball and hockey), the **starting quarterback** (the one on the schedule, or the next man up when the starter is ruled out; how good his recent passing has been, and how often this player has played with him), **weather** at kickoff for outdoor games (temperature, wind, rain and snow, from Open-Meteo's free archive and forecast), and the **opponent's rest**. On held-out games, teammates out helped the most (basketball log loss 0.633 to 0.627, football 0.620 to 0.617). Defense EPA and team pace were tried too, but made held-out football games worse, so they're left out; the opponent's allowance by position stays in. The player page lists this context under "Game context the model reads". Every input for a game uses only games before it. The page shows the trained chance as the headline number with the formula's chance next to it, and lists which factors pushed this prop up or down. Each sport's model is scored on its most recent 20% of games, which it never trains on, against the formula. It ships only if it beats the formula there; otherwise the page keeps the formula. The test results are in `data/props/<sport>/model.json`. The tested lines are the page's default lines (the median of his last 10 games), not real sportsbook lines, which aren't in the free data.

**Analytics** (`analytics.html`): a track record and report card for every sport. Each morning `scripts/analytics.py` saves the picks the Props page showed (top picks and parlays for football, basketball, hockey, baseball, UFC, soccer and cricket; best spreads, totals and winners for college football and basketball), then grades the earlier ones against the box scores. The page shows the record, hit rate against what the model expected, running profit at -110, hit rate by confidence, results by prop or bet type, each model's held-out test (vs the formula, AUC, calibration, top factors, best and worst props), the college backtest and team ratings, and the biggest buy and sell signals in the fantasy trade market. The history lives in `site/data/analytics.json`, which is committed so it carries over between runs.

**My bets** (the first button on Analytics): your own betting record across every app. Sportsbooks have no public way for another site to sign in to your account or read your bets, so nothing asks for a password; you bring your history in instead: screenshots of settled bets (read on your device with the slip reader, one bet per screenshot, many at once), a bet history CSV (any file with a header row: an app's downloaded history or account statement, a bet tracker's export, your own spreadsheet), pasted text, or one bet by hand. Bets you track on the Props page are added automatically when they settle, if they have a stake. You check and fix each imported bet before saving. It shows your record, profit, ROI and win rate (with the odds' implied chance), running profit, results by app, by bet size and by sport, how bets that followed the site's picks did against the rest, and which kinds of legs hit (legs of parlays that lost are graded from the same box scores Analytics uses). Everything stays in your browser (`assets/bets.js`); Export CSV backs it up or moves it to another device.

**Open in your app**: every pick and parlay with an app attached (your app, or the best app for it) has an **Open** button that copies the bet and opens that app: at the bet itself when the odds feed carries its link, otherwise at the app's page for that sport (`assets/apps.js`). On a phone the link opens the installed app; paste the bet into its search.

Props data comes from [nflverse](https://github.com/nflverse) (CC-BY 4.0) with charting from FTN Data for football, [SportsDataverse](https://github.com/sportsdataverse) for basketball, hockey, and college football and basketball (ESPN box scores, schedules, rosters, and college football betting lines), the MLB Stats API for baseball, and UFCStats.com fight stats via [scrape_ufc_stats](https://github.com/Greco1899/scrape_ufc_stats) for UFC, with the upcoming card from ESPN's MMA scoreboard (UFCStats.com as a fallback). Cricket comes from [Cricsheet](https://cricsheet.org) ball-by-ball data, with upcoming matches from ESPN's cricket scoreboard. Soccer comes from ESPN's scoreboards and match summaries (lineups and player stats); each finished match is fetched once and kept in a workflow cache, so a daily run only fetches new matches.

Soccer and cricket notes: neither has injury or lineup news in the free data, so best bets skip a soccer player who missed both of his club's last two matches and a cricketer left out of his team's last match. A cricketer who plays for a franchise and his country is listed with whichever of his teams plays next. Cricket roles come from the last two years: bowlers average at least two overs a game, all-rounders also bat in the top seven, everyone else (keepers included) is a batter. Only men's T20 cricket is covered; ODIs and Tests aren't.

College football and men's college basketball are game lines only (spread, moneyline, total), since many states don't allow player props on college games. `scripts/update_college_games.py` rates every team by ridge regression on game margins and points (newer games weighted more, last season's carrying the early weeks), backtests week by week on last season, and blends its number with the book's line from ESPN by as much as held up in that backtest. The college tabs show the best spread, total and moneyline picks, a 3-leg parlay, and every game; the slip reader knows every college team. UFC notes: UFC treats each fighter as his own team: his "opponent profile" is what his next opponent's past opponents did against him, per fight. Win, method, and distance props are yes-or-no props priced from his rate, adjusted for the opponent. On held-out fights the trained model picks winners only a little better than a coin flip (log loss 0.687 vs 0.693), so lean on it more for strikes, takedowns, rounds, and method than for the moneyline. Live tracking covers college games but not fights, since ESPN's fight box scores don't carry strike counts. Props data is rebuilt on every run and deployed with the site, but not stored in git, so the repo stays small. The one exception is `site/data/props/mlb/_cache.json`, which caches last season's baseball game logs. Man/zone coverage is published only after each season, so coverage splits use past seasons. True receiver-vs-cornerback matchups need paid tracking data and aren't included.

## Model trade signals and player news

Every morning, after the prop model trains, two more steps run:

- **Buy low, sell high** (`scripts/trade_signals.py`): the trained model's next-game Over chances are turned into one fantasy projection per player (PPR for football; points, rebounds, assists, steals, blocks and turnovers for basketball; goals, assists, shots and blocks for hockey; bases, runs, RBIs, walks and steals for baseball hitters, outs and strikeouts for pitchers). Each player is ranked at his position by that projection and by trade value. When the model ranks him well above his trade value he's a **buy**; well below, a **sell**. Players ruled out, doubtful, or on IR get no signal, since the model doesn't know about injuries. Written to `data/signals.json`.
- **Player news** (`scripts/update_news.py`): injury designation changes since yesterday (ruled out, placed on IR, back off the report), team changes, and ESPN's latest injury notes and headlines for every sport, matched to players. Kept for 10 days in `data/news.json`.

On **My league** this adds a **News for your team** panel that says what to do about each item (bench him and who moves into your lineup, move him to IR, game-time call), **Buy** and **Sell** tabs with fair offers, and model chips on every player. Trade ideas are ranked partly by the model's lean, and each idea says when you're buying low or selling high. The **trade calculator** shows the model's view under each player, his latest news, whether the model leans toward your side of the deal, and a news feed for the sport. The AI GM gets all of it too.

## How player values work

Every value (1–100) blends two things, and the **Value by** slider on both pages sets the mix:

- **Track record**: fantasy points actually scored, this season plus last season. Last season counts for less as the current season goes on.
- **Outlook**: what the player should do from here.

**Football outlook** is a real projection model, rebuilt every morning:

1. **Expected points per game**, blended from four signals: Sleeper's projections (40%), the last 4 games (25%), this season's average (20%), and last season's average (15%).
2. **Defense vs position**: for all 32 defenses, how many fantasy points they allow to QBs, RBs, WRs, and TEs compared with average. Last season's numbers act as a starting point and this season takes over as games are played.
3. **Rest-of-season schedule**: each player's remaining opponents, rated by how they defend his position.
4. **Health**: injury designations reduce expected production (IR the most, Questionable barely).
5. **Value over replacement**: rest-of-season points above what a free agent at the same position would score. That's why a top TE can be worth more than a WR who scores more.
6. A final 30% check against Sleeper's market rankings, so the model never drifts too far from consensus.

**Basketball** adds per-game production (adjusted for age) to Sleeper's rankings. **Baseball** and **hockey** use per-game production projected over a full season, adjusted for age; hockey also adjusts for the strength of each team's remaining schedule.

Dynasty mode also rewards youth and discounts players past their peak age.

## ESPN and Yahoo leagues

Sleeper leagues sync right from the My league page. ESPN and Yahoo require a login, so they sync through your daily GitHub job instead, with your login stored as GitHub Secrets (encrypted, never visible in the repo or on the site).

**1. List your leagues** in `leagues.json` at the top of the repo (see `leagues.example.json`):

```json
[
  {"platform": "espn",  "sport": "nfl", "league_id": "12345678"},
  {"platform": "yahoo", "sport": "nfl", "league_id": "987654"}
]
```

Find the league ID in your league's web address: ESPN shows `leagueId=12345678`; Yahoo shows `football.fantasysports.yahoo.com/f1/987654`. Add `"dynasty": true` for dynasty leagues.

**2. ESPN private leagues** (public leagues need nothing): on a computer, log in to ESPN Fantasy in Chrome, open DevTools (Cmd+Option+I) → **Application** → **Cookies** → `https://fantasy.espn.com`. Copy the values of `espn_s2` and `SWID` (keep the curly braces in SWID). In your repo go to **Settings → Secrets and variables → Actions → New repository secret** and add `ESPN_S2` and `ESPN_SWID`. These cookies last about a year; if ESPN sync starts failing, grab fresh ones.

**3. Yahoo** (one-time, about 5 minutes):
1. Create an app at https://developer.yahoo.com/apps/create/ with Redirect URI `https://localhost:8080` and API permission **Fantasy Sports: Read**.
2. On your computer, run `python scripts/yahoo_auth.py`, paste the Client ID and Secret, open the link it prints, approve, and paste back the `code=` value from the address bar of the page that fails to load.
3. Add the three secrets it prints: `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET`, `YAHOO_REFRESH_TOKEN`.

**4. Run the workflow** (Actions → Update players and deploy → Run workflow). Your leagues then appear on the My league page under **Synced from ESPN or Yahoo**, and refresh every morning. The page tells you which team is yours automatically.

Heads up: synced rosters and team names are published with your site (the secrets are not). Player matching uses ESPN and Yahoo IDs for football and names elsewhere; the sync log and the import list show how many players couldn't be matched.

## Best app for each bet (sportsbook odds)

Picks, parlays, team-search same-game parlays, college game picks, the player page and the slip reader can show which sportsbook app pays the most for each bet, with every other app's line and price. Only apps that actually post a player's prop are listed under it. The "best app" is the one where the bet is worth the most: the trained model's chance at that app's own line times its payout, so a better line can beat a slightly better price. Each bet has a **Copy** button (paste it into the app's search to find the bet), and an **Open** button when the feed has a link into that app. **Your apps** lets you tick only the books you have or that are legal where you are.

The odds come from [The Odds API](https://the-odds-api.com) (DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, BetRivers, Fanatics and more). To turn it on, get a free key there and add it as a repository secret named `ODDS_API_KEY` (Settings → Secrets and variables → Actions → New repository secret), then run the workflow. Without the key the site works as before, with no best-app lines.

The free plan has 500 credits a month, and the daily run spends only its share (what's left divided by the days left in the month), cheapest first: college game lines (3 credits a sport for every game), UFC winners, then player props for the games holding the best picks (1 credit per prop type per game). That covers the college games and a couple of pro games a day. A paid plan covers every game on the slate with no change. Optional settings: `ODDS_DAILY_CREDITS` (a fixed daily spend) and `ODDS_REGIONS` (`us,us2` adds more books at twice the cost). Soccer and cricket picks have no book odds yet.

## AI GM

Both pages have an **Ask the AI GM** panel. It sends everything the page knows (your lineup, bench, values, matchups, position grades, other teams' needs, the model's trade ideas, and pickups) to Claude, which searches the web for the latest injury news and depth charts before answering. On the trade calculator it also gets the trade report, both teams' starting lineups and benches when your league is synced, and each player's rank at his position. Claude thinks the deal through before answering (adaptive thinking) and replies in a set shape: a **Ruling** with a letter grade, **Why** (the reasons, naming players), a **Counter** that would make the deal a win, and the **Risk**. Claude Opus 5.5 is the default; Sonnet 5.5 is faster at about half the cost, and Haiku 5.5 is the cheapest.

It uses your own Anthropic API key: create one at https://console.anthropic.com, add a few dollars of credit, and paste it into the panel. Most questions cost a few cents. The key is saved only in your browser and sent only to Anthropic; don't save it on a shared computer. If your Anthropic organization hasn't enabled web search, the AI still answers but without today's news (an admin can turn it on in the Console).

## Where the data comes from

| Sport | Rosters and injuries | How values are set |
|---|---|---|
| Football | Sleeper (players, stats, projections), ESPN public scoreboard (schedule) | Projection model above |
| Basketball | Sleeper public API | Track record from Sleeper season stats, outlook from Sleeper's rankings |
| Baseball | MLB Stats API (official) | Both from fantasy points (totals vs. per-game rate) |
| Hockey | NHL web and stats APIs | Both from fantasy points (totals vs. per-game rate) |

**Team changes:** each run compares every player's team to yesterday's. Any difference is logged to `site/data/moves.json` and shown in the app, so trades show up the morning after they're official. The first run has nothing to compare against, so the feed starts filling from day two.

## Things to know

- These APIs are free but mostly unofficial, and they can change without notice. If one sport's source breaks, the script keeps that sport's last good data and the app shows a warning for it. The other sports keep updating normally. Check the Actions tab for the error message.
- Sleeper asks that its player list be pulled at most once a day. The daily schedule respects that, so don't set the cron to run more often.
- Values are a starting point, not gospel. In the app, click any value to override it. Your override survives future updates.
- Saved trades, leagues, and settings live in your browser (localStorage), so they don't sync between devices.
- League sync talks to Sleeper straight from your browser. Hitting "Refresh rosters" pulls the latest rosters after trades or waiver moves in your league.
- ESPN and Yahoo require a login to read league data, so for those leagues you enter rosters by hand on the My league page.

## Run it on your own machine

```bash
python scripts/update_players.py        # all sports
python scripts/update_players.py nfl    # just one
cd site && python -m http.server 8000   # then open http://localhost:8000
```

`update_players.py` uses only the standard library. The props scripts need `pip install pandas pyarrow`, and `python scripts/train_props_model.py` (run after them) also needs `pip install lightgbm`. Run `update_players.py` first, since the props builders read its roster files for current teams and full names. Open the page through the local server rather than by double-clicking `index.html`, because browsers block loading the data files from `file://`.

## Tuning

- **Value curves:** `k` values in `scripts/update_players.py` (`SLEEPER_K`, and the `140` and `120` passed to `values_from_scores`) control how fast value drops from the top player down. A higher number means a flatter curve.
- **Scoring weights:** `mlb_points` and `nhl_points` hold the stat weights. Change them to match your league's scoring.
- **Star premium:** in `site/assets/core.js`, the `1.6` exponent in `packageScore` sets how much one star outweighs several depth players.
- **Trade idea rules:** in `site/assets/league.js`, `tradeIdeas` sets the fairness window (0.85–1.15) and how much lineup value your partner can lose (-4).
- **Default lineups:** `DEFAULT_SLOTS` at the top of `league.js`.

## File layout

```
.github/workflows/update.yml   daily data refresh + deploy
scripts/update_players.py      pulls players, values, team changes
scripts/update_props.py        builds NFL props data from nflverse (needs pandas + pyarrow)
scripts/update_props_more.py   builds NBA, NHL, and MLB props data (needs pandas + pyarrow)
scripts/update_college_games.py  college football and basketball team ratings and game lines (needs pandas + pyarrow)
scripts/update_props_ufc.py    builds UFC fight props data (needs pandas)
scripts/update_props_soccer.py builds soccer props data from ESPN (needs pandas)
scripts/update_props_cricket.py  builds T20 cricket props data from Cricsheet (needs pandas)
scripts/train_props_model.py   trains the prop model on past games and writes next-game chances (needs lightgbm)
site/index.html                trade calculator
site/league.html               league analysis
site/props.html                player props
site/assets/props.js           props charts, splits, projection model, tracker
site/assets/live.js            live ESPN box scores and in-game chances
site/assets/slip.js            bet slip reader (players, markets, lines, odds)
site/assets/style.css          shared styles
site/assets/core.js            shared data loading, valuation, search
site/assets/trade.js           trade calculator logic
site/assets/league.js          league sync, tabs, lineups, needs, trade ideas, pickups, matchups
site/assets/comanager.js       weekly projections that retune themselves, playoff simulation, buy/sell reads
site/assets/ai.js              AI GM panel (Claude + web search)
scripts/sync_leagues.py        ESPN and Yahoo league sync (runs in the daily job)
scripts/yahoo_auth.py          one-time Yahoo login helper (run on your computer)
leagues.json                   which ESPN/Yahoo leagues to sync
site/data/                     written by the script (don't edit)
```
