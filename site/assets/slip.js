/* Bet slip reader: turns pasted or OCR'd sportsbook text (DraftKings, FanDuel, etc.) into legs.
   Pure functions, no page state, so it can be tested on its own. */
const SLIP = (() => {
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z0-9.+\- ]/g, " ").replace(/\s+/g, " ").trim();

  // market phrases -> stat key, per sport (longest phrases are tried first)
  const MARKETS = {
    nfl: [
      ["passing + rushing yards","pyd+ruyd"],["pass + rush yds","pyd+ruyd"],["pass + rush yards","pyd+ruyd"],
      ["rushing + receiving yards","ruyd+reyd"],["rush + rec yds","ruyd+reyd"],["rush + rec yards","ruyd+reyd"],["rush+rec yds","ruyd+reyd"],
      ["passing yards","pyd"],["pass yds","pyd"],["passing yds","pyd"],["passing touchdowns","ptd"],["passing tds","ptd"],["pass tds","ptd"],
      ["pass completions","cmp"],["completions","cmp"],["pass attempts","att"],["passing attempts","att"],["interceptions thrown","int"],["interceptions","int"],
      ["rushing yards","ruyd"],["rush yds","ruyd"],["rushing yds","ruyd"],["rush attempts","car"],["rushing attempts","car"],["carries","car"],
      ["receiving yards","reyd"],["rec yds","reyd"],["receiving yds","reyd"],["receptions","rec"],["targets","tgt"],
      ["anytime touchdown scorer","td"],["anytime td scorer","td"],["anytime touchdown","td"],["anytime td","td"],["to score a touchdown","td"],["to score a td","td"],
      ["touchdowns","td"],["fantasy points","ppr"]],
    nba: [
      ["points + rebounds + assists","pts+reb+ast"],["pts + reb + ast","pts+reb+ast"],["pts+reb+ast","pts+reb+ast"],["pra","pts+reb+ast"],
      ["points + rebounds","pts+reb"],["pts + reb","pts+reb"],["points + assists","pts+ast"],["pts + ast","pts+ast"],
      ["rebounds + assists","reb+ast"],["reb + ast","reb+ast"],["steals + blocks","stl+blk"],["stl + blk","stl+blk"],
      ["three pointers made","fg3"],["3-pointers made","fg3"],["3 pointers made","fg3"],["threes made","fg3"],["threes","fg3"],["3pt made","fg3"],["3-pt made","fg3"],
      ["points","pts"],["pts","pts"],["rebounds","reb"],["reb","reb"],["assists","ast"],["ast","ast"],["steals","stl"],["blocks","blk"],["turnovers","tov"]],
    nhl: [
      ["anytime goalscorer","g"],["anytime goal scorer","g"],["to score a goal","g"],["goalscorer","g"],["power play goals","ppg"],
      ["shots on goal","sog"],["shots","sog"],["sog","sog"],["blocked shots","blk"],["goalie saves","sv"],["saves","sv"],["goals against","ga"],
      ["points","pts"],["goals","g"],["assists","a"],["hits","hit"]],
    mlb: [
      ["hits + runs + rbis","h+r+rbi"],["hits + runs + rbi","h+r+rbi"],["hits+runs+rbis","h+r+rbi"],["h+r+rbi","h+r+rbi"],
      ["pitcher strikeouts","k"],["strikeouts thrown","k"],["outs recorded","outs"],["pitching outs","outs"],["earned runs allowed","er"],
      ["hits allowed","ha"],["walks allowed","bba"],["pitch count","pc"],
      ["to hit a home run","hr"],["home runs","hr"],["home run","hr"],["total bases","tb"],["rbis","rbi"],["rbi","rbi"],["runs scored","r"],["runs","r"],
      ["stolen bases","sb"],["walks","bb"],["hits","h"],["strikeouts","k"]],
    ufc: [
      ["fight goes the distance","dist"],["fight to go the distance","dist"],["goes the distance","dist"],["go the distance","dist"],["to go the distance","dist"],
      ["by ko/tko","ko"],["by ko tko","ko"],["by tko/ko","ko"],["by ko","ko"],["by tko","ko"],["ko/tko","ko"],["by knockout","ko"],
      ["by submission","sub"],["by sub","sub"],["by decision","dec"],["by points","dec"],
      ["significant strikes landed","sig"],["significant strikes","sig"],["sig strikes","sig"],["sig. strikes","sig"],
      ["takedowns landed","tdl"],["takedowns","tdl"],["knockdowns","kd"],["total rounds","rnd"],["rounds","rnd"],
      ["moneyline","win"],["to win the fight","win"],["to win","win"],["fight winner","win"],["winner","win"]],
    soc: [
      ["goals conceded","gc"],["shots on target","sot"],["shots on goal","sot"],["sot","sot"],["goal or assist","g+a"],["goal + assist","g+a"],["score or assist","g+a"],
      ["anytime goalscorer","g"],["anytime goal scorer","g"],["anytime scorer","g"],["to score a goal","g"],["to score","g"],["goals","g"],
      ["assists","a"],["assist","a"],["fouls committed","fc"],["fouls drawn","fs"],["fouls won","fs"],["fouls suffered","fs"],
      ["to be booked","yc"],["to be carded","yc"],["to be shown a card","yc"],["player booked","yc"],["yellow card","yc"],
      ["goalkeeper saves","sv"],["saves","sv"],["total shots","sh"],["shots","sh"],["fouls","fc"]],
    cri: [
      ["runs conceded","rc"],["bowler runs","rc"],["runs scored","r"],["batter runs","r"],["batsman runs","r"],["player runs","r"],["total runs","r"],
      ["wickets taken","wk"],["bowler wickets","wk"],["player wickets","wk"],["wickets","wk"],["wicket","wk"],["boundaries","f4+s6"],
      ["total fours","f4"],["fours","f4"],["4s","f4"],["total sixes","s6"],["sixes","s6"],["6s","s6"],["balls faced","bf"],["balls bowled","bb"],["runs","r"]]
  };
  // teams per sport: ESPN code | nickname(s) | city(s) | other codes books use
  const TEAMS = {
    nhl: `ANA|Ducks|Anaheim|ANH
BOS|Bruins|Boston|
BUF|Sabres|Buffalo|
CGY|Flames|Calgary|CAL
CAR|Hurricanes/Canes|Carolina|
CHI|Blackhawks|Chicago|
COL|Avalanche/Avs|Colorado|
CBJ|Blue Jackets|Columbus|CLB
DAL|Stars|Dallas|
DET|Red Wings|Detroit|
EDM|Oilers|Edmonton|
FLA|Panthers|Florida|
LA|Kings|Los Angeles|LAK
MIN|Wild|Minnesota|
MTL|Canadiens/Habs|Montreal|MON
NSH|Predators/Preds|Nashville|NAS
NJ|Devils|New Jersey|NJD
NYI|Islanders|NY Islanders/New York|
NYR|Rangers|NY Rangers/New York|
OTT|Senators/Sens|Ottawa|
PHI|Flyers|Philadelphia|
PIT|Penguins/Pens|Pittsburgh|
SJ|Sharks|San Jose|SJS
SEA|Kraken|Seattle|
STL|Blues|St. Louis/St Louis|
TB|Lightning|Tampa Bay/Tampa|TBL
TOR|Maple Leafs/Leafs|Toronto|
UTAH|Mammoth/Hockey Club|Utah|UTA
VAN|Canucks|Vancouver|
VGK|Golden Knights|Vegas/Las Vegas|VGS/VEG/LV
WSH|Capitals/Caps|Washington|WAS
WPG|Jets|Winnipeg|WIN`,
    nba: `ATL|Hawks|Atlanta|
BOS|Celtics|Boston|
BKN|Nets|Brooklyn|BRK/BKN
CHA|Hornets|Charlotte|CHO
CHI|Bulls|Chicago|
CLE|Cavaliers/Cavs|Cleveland|
DAL|Mavericks/Mavs|Dallas|
DEN|Nuggets|Denver|
DET|Pistons|Detroit|
GS|Warriors|Golden State|GSW
HOU|Rockets|Houston|
IND|Pacers|Indiana|
LAC|Clippers|LA Clippers/Los Angeles|
LAL|Lakers|LA Lakers/Los Angeles|
MEM|Grizzlies|Memphis|
MIA|Heat|Miami|
MIL|Bucks|Milwaukee|
MIN|Timberwolves/Wolves|Minnesota|
NO|Pelicans|New Orleans|NOP
NY|Knicks|New York|NYK
OKC|Thunder|Oklahoma City|
ORL|Magic|Orlando|
PHI|76ers/Sixers|Philadelphia|
PHX|Suns|Phoenix|PHO
POR|Trail Blazers/Blazers|Portland|
SAC|Kings|Sacramento|
SA|Spurs|San Antonio|SAS
TOR|Raptors|Toronto|
UTAH|Jazz|Utah|UTA
WSH|Wizards|Washington|WAS`,
    nfl: `ARI|Cardinals|Arizona|
ATL|Falcons|Atlanta|
BAL|Ravens|Baltimore|
BUF|Bills|Buffalo|
CAR|Panthers|Carolina|
CHI|Bears|Chicago|
CIN|Bengals|Cincinnati|
CLE|Browns|Cleveland|
DAL|Cowboys|Dallas|
DEN|Broncos|Denver|
DET|Lions|Detroit|
GB|Packers|Green Bay|GNB
HOU|Texans|Houston|
IND|Colts|Indianapolis|
JAX|Jaguars/Jags|Jacksonville|JAC
KC|Chiefs|Kansas City|KAN
LV|Raiders|Las Vegas|LVR
LAC|Chargers|LA Chargers/Los Angeles|
LAR|Rams|LA Rams/Los Angeles|LA
MIA|Dolphins|Miami|
MIN|Vikings|Minnesota|
NE|Patriots/Pats|New England|NWE
NO|Saints|New Orleans|NOR
NYG|Giants|NY Giants/New York|
NYJ|Jets|NY Jets/New York|
PHI|Eagles|Philadelphia|
PIT|Steelers|Pittsburgh|
SF|49ers/Niners|San Francisco|SFO
SEA|Seahawks|Seattle|
TB|Buccaneers/Bucs|Tampa Bay|TAM
TEN|Titans|Tennessee|
WSH|Commanders|Washington|WAS`,
    mlb: `ARI|Diamondbacks/D-backs/Dbacks|Arizona|AZ
ATH|Athletics/A's|Oakland/Sacramento|OAK
ATL|Braves|Atlanta|
BAL|Orioles|Baltimore|
BOS|Red Sox|Boston|
CHC|Cubs|Chicago Cubs/Chicago|
CHW|White Sox|Chicago White Sox/Chicago|CWS
CIN|Reds|Cincinnati|
CLE|Guardians|Cleveland|
COL|Rockies|Colorado|
DET|Tigers|Detroit|
HOU|Astros|Houston|
KC|Royals|Kansas City|KCR
LAA|Angels|LA Angels/Los Angeles|
LAD|Dodgers|LA Dodgers/Los Angeles|
MIA|Marlins|Miami|
MIL|Brewers|Milwaukee|
MIN|Twins|Minnesota|
NYM|Mets|NY Mets/New York|
NYY|Yankees|NY Yankees/New York|
PHI|Phillies|Philadelphia|
PIT|Pirates|Pittsburgh|
SD|Padres|San Diego|SDP
SF|Giants|San Francisco|SFG
SEA|Mariners|Seattle|
STL|Cardinals|St. Louis/St Louis|
TB|Rays|Tampa Bay|TBR
TEX|Rangers|Texas|
TOR|Blue Jays/Jays|Toronto|
WSH|Nationals/Nats|Washington|WSN/WAS`
  };
  // college teams (football's FBS; basketball adds the rest of Division I from the daily data): ESPN code | mascot(s) | school name(s) | other codes
  const COLLEGE = `BC|Eagles|Boston College|
CAL|Golden Bears|California/Cal|
CLEM|Tigers|Clemson|
DUKE|Blue Devils|Duke|
FSU|Seminoles/Noles|Florida State/Florida St|
GT|Yellow Jackets|Georgia Tech|
LOU|Cardinals|Louisville|
MIA|Hurricanes/Canes|Miami/Miami (FL)/Miami FL/Miami Florida|
UNC|Tar Heels|North Carolina/UNC|
NCST|Wolfpack|NC State/North Carolina State/N.C. State|
PITT|Panthers|Pittsburgh/Pitt|
SMU|Mustangs|SMU/Southern Methodist|
STAN|Cardinal|Stanford|
SYR|Orange|Syracuse|
UVA|Cavaliers|Virginia|
VT|Hokies|Virginia Tech|
WAKE|Demon Deacons|Wake Forest|
ILL|Fighting Illini/Illini|Illinois|
IU|Hoosiers|Indiana|IND
IOWA|Hawkeyes|Iowa|
MD|Terrapins/Terps|Maryland|
MICH|Wolverines|Michigan|
MSU|Spartans|Michigan State/Michigan St|
MINN|Golden Gophers/Gophers|Minnesota|
NEB|Cornhuskers/Huskers|Nebraska|
NU|Wildcats|Northwestern|NW
OSU|Buckeyes|Ohio State/Ohio St|
ORE|Ducks|Oregon|
PSU|Nittany Lions|Penn State/Penn St|
PUR|Boilermakers|Purdue|
RUTG|Scarlet Knights|Rutgers|
UCLA|Bruins|UCLA|
USC|Trojans|USC/Southern California|
WASH|Huskies|Washington|
WIS|Badgers|Wisconsin|
ARIZ|Wildcats|Arizona|
ASU|Sun Devils|Arizona State/Arizona St|
BAY|Bears|Baylor|
BYU|Cougars|BYU/Brigham Young|
CIN|Bearcats|Cincinnati|
COLO|Buffaloes/Buffs|Colorado|
HOU|Cougars|Houston|
ISU|Cyclones|Iowa State/Iowa St|
KU|Jayhawks|Kansas|
KSU|Wildcats|Kansas State/Kansas St/K-State|
OKST|Cowboys|Oklahoma State/Oklahoma St|
TCU|Horned Frogs|TCU/Texas Christian|
TTU|Red Raiders|Texas Tech|
UCF|Knights|UCF/Central Florida|
UTAH|Utes|Utah|
WVU|Mountaineers|West Virginia|
ALA|Crimson Tide|Alabama|
ARK|Razorbacks/Hogs|Arkansas|
AUB|Tigers|Auburn|
FLA|Gators|Florida|
UGA|Bulldogs|Georgia|
UK|Wildcats|Kentucky|
LSU|Tigers|LSU/Louisiana State|
MSST|Bulldogs|Mississippi State/Mississippi St|
MIZ|Tigers|Missouri/Mizzou|
OU|Sooners|Oklahoma|
MISS|Rebels|Ole Miss/Mississippi|
SC|Gamecocks|South Carolina|
TENN|Volunteers/Vols|Tennessee|
TEX|Longhorns|Texas|
TA&M|Aggies|Texas A&M/Texas AM|TAMU
VAN|Commodores|Vanderbilt/Vandy|
ORST|Beavers|Oregon State/Oregon St|
WSU|Cougars|Washington State/Washington St|
ND|Fighting Irish|Notre Dame|
CONN|Huskies|UConn/Connecticut|
ARMY|Black Knights|Army|
CLT|49ers|Charlotte|
ECU|Pirates|East Carolina|
FAU|Owls|FAU/Florida Atlantic|
MEM|Tigers|Memphis|
NAVY|Midshipmen|Navy|
UNT|Mean Green|North Texas|
RICE|Owls|Rice|
USF|Bulls|South Florida/USF|
TEM|Owls|Temple|
TULN|Green Wave|Tulane|
TLSA|Golden Hurricane|Tulsa|
UAB|Blazers|UAB|
UTSA|Roadrunners|UTSA|
AF|Falcons|Air Force|
BSU|Broncos|Boise State/Boise St|
CSU|Rams|Colorado State/Colorado St|
FRES|Bulldogs|Fresno State/Fresno St|
HAW|Rainbow Warriors|Hawai'i/Hawaii|
NEV|Wolf Pack|Nevada|
UNM|Lobos|New Mexico|
SDSU|Aztecs|San Diego State/San Diego St|
SJSU|Spartans|San Jose State/San José State/San Jose St|
UNLV|Rebels|UNLV|
USU|Aggies|Utah State/Utah St|
WYO|Cowboys|Wyoming|
APP|Mountaineers|App State/Appalachian State|
ARST|Red Wolves|Arkansas State/Arkansas St|
CCU|Chanticleers|Coastal Carolina|
GASO|Eagles|Georgia Southern|
GAST|Panthers|Georgia State/Georgia St|
JMU|Dukes|James Madison/JMU|
UL|Ragin' Cajuns/Cajuns|Louisiana/Louisiana-Lafayette/UL Lafayette|
ULM|Warhawks|UL Monroe/Louisiana-Monroe/Louisiana Monroe|
MRSH|Thundering Herd|Marshall|
ODU|Monarchs|Old Dominion|
USA|Jaguars|South Alabama|
USM|Golden Eagles|Southern Miss/Southern Mississippi|
TXST|Bobcats|Texas State/Texas St|
TROY|Trojans|Troy|
AKR|Zips|Akron|
BALL|Cardinals|Ball State/Ball St|
BGSU|Falcons|Bowling Green|
BUFF|Bulls|Buffalo|
CMU|Chippewas|Central Michigan|
EMU|Eagles|Eastern Michigan|
KENT|Golden Flashes|Kent State/Kent St|
M-OH|RedHawks/Red Hawks|Miami (OH)/Miami OH/Miami Ohio/Miami (Ohio)|
NIU|Huskies|Northern Illinois|
OHIO|Bobcats|Ohio|
TOL|Rockets|Toledo|
WMU|Broncos|Western Michigan|
MASS|Minutemen|UMass/Massachusetts|
DEL|Blue Hens|Delaware|
FIU|Panthers|FIU/Florida International|
JVST|Gamecocks|Jacksonville State/Jacksonville St|JSU
KENN|Owls|Kennesaw State/Kennesaw St|
LIB|Flames|Liberty|
LT|Bulldogs|Louisiana Tech|
MTSU|Blue Raiders|Middle Tennessee/Middle Tennessee State|
MOST|Bears|Missouri State/Missouri St|
NMSU|Aggies|New Mexico State/New Mexico St|
SHSU|Bearkats|Sam Houston/Sam Houston State|
UTEP|Miners|UTEP|
WKU|Hilltoppers|Western Kentucky|`;
  const HOOPS_ONLY = `GONZ|Bulldogs/Zags|Gonzaga|
VILL|Wildcats|Villanova/Nova|
CREI|Bluejays|Creighton|
MARQ|Golden Eagles|Marquette|
XAV|Musketeers|Xavier|
BUT|Bulldogs|Butler|
SJU|Red Storm|St. John's/Saint John's/St Johns|
HALL|Pirates|Seton Hall|
PROV|Friars|Providence|
GTWN|Hoyas|Georgetown|
DEP|Blue Demons|DePaul|
DAY|Flyers|Dayton|
SMC|Gaels|Saint Mary's/St. Mary's|
VCU|Rams|VCU|
SLU|Billikens|Saint Louis/St. Louis U|
DRKE|Bulldogs|Drake|
GCU|Lopes/Antelopes|Grand Canyon|
WICH|Shockers|Wichita State/Wichita St|
LUC|Ramblers|Loyola Chicago/Loyola-Chicago|
SBU|Bonnies|St. Bonaventure/Saint Bonaventure|
RICH|Spiders|Richmond|
DAV|Wildcats|Davidson|
GMU|Patriots|George Mason|
UCSD|Tritons|UC San Diego|
UCI|Anteaters|UC Irvine|
BEL|Bruins|Belmont|
MCN|Cowboys|McNeese/McNeese State|
HP|Panthers|High Point|
FUR|Paladins|Furman|
UVM|Catamounts|Vermont|
YALE|Bulldogs|Yale|
PRIN|Tigers|Princeton|
BRAD|Braves|Bradley|
JOES|Hawks|Saint Joseph's/St. Joseph's|
UNCW|Seahawks|UNC Wilmington/UNCW|
SCU|Broncos|Santa Clara|
SF|Dons|San Francisco|`;

  // markets that are "yes/no" by nature: a hit means at least one
  const YES = /\b(anytime|to score|goalscorer|goal scorer|scorer|to hit a home run|to record)\b/;
  const ODDS = /(?:^|[\s(])([+\-]\d{3,5})(?=$|[\s)])/;

  const nameNorm = s => norm(s).replace(/\./g, "").replace(/\s+/g, " ").trim();
  function buildIndex(players){
    // players: [{sport, pid, name, team, grp}]
    const list = players.map(p => ({...p, n: nameNorm(p.name)})).filter(p => p.n.length > 3);
    list.sort((a, b) => b.n.length - a.n.length);
    const byLast = new Map();
    list.forEach(p => { const parts = p.n.split(" "); const last = parts[parts.length - 1]; (byLast.get(last) || byLast.set(last, []).get(last)).push(p); });
    return {list, byLast};
  }

  // every player this line could be, best evidence first:
  // full name > first name + last name > initial + last name > a long last name on its own
  function findPlayers(line, idx){
    const l = " " + nameNorm(line) + " ";
    const exact = idx.list.filter(p => p.n.split(" ")[0].length > 2 && l.includes(" " + p.n + " "));
    if (exact.length){
      const longest = exact[0].n.length;
      return {cands: exact.filter(p => p.n.length === longest), exact: true};
    }
    const toks = nameNorm(line).split(" "), scored = new Map();
    for (let i = 0; i < toks.length; i++){
      const cands = idx.byLast.get(toks[i]); if (!cands) continue;
      const prev = toks[i - 1] || "";
      for (const c of cands){
        const first = c.n.split(" ")[0];
        let sc = 0;
        if (prev && prev === first && first.length > 2) sc = 3;
        else if (prev && prev[0] === first[0] && (prev.length <= 2 || first.length <= 2)) sc = 2;
        else if (toks[i].length >= 5) sc = 1;
        if (sc > (scored.get(c) || 0)) scored.set(c, sc);
      }
    }
    if (!scored.size) return null;
    const top = Math.max(...scored.values());
    return {cands: [...scored].filter(([, v]) => v === top).map(([c]) => c), exact: top === 3};
  }

  function findMarket(text, sport, grp){
    const t = " " + norm(text) + " ";
    for (const [phrase, key] of MARKETS[sport] || []){
      if (t.includes(" " + phrase + " ") || t.includes(" " + phrase.replace(/ /g, "") + " ")){
        if (sport === "mlb" && key === "k" && grp === "H") return "so";            // a hitter's strikeouts
        if (sport === "mlb" && key === "h" && grp === "SP" && !t.includes("hits allowed")) return "ha";
        return key;
      }
    }
    return null;
  }

  // the first over/under/"N+"/yes-market in the text wins, so a later leg's line can't leak in
  function findLine(text){
    const t = String(text).replace(/\u2212/g, "-").replace(/½/g, ".5");
    const found = [];
    let m;
    // pick'em apps say higher/lower or more/less instead of over/under
    if ((m = /\b(over|o|higher|more)\s*(\d+(?:\.\d+)?)/i.exec(t))) found.push({at: m.index, side:"over", line:Number(m[2])});
    if ((m = /\b(under|u|lower|less)\s*(\d+(?:\.\d+)?)/i.exec(t))) found.push({at: m.index, side:"under", line:Number(m[2])});
    if ((m = /(?:^|\s)(\d+)\s+or\s+more\b/i.exec(t))) found.push({at: m.index, side:"over", line: Number(m[1]) - 0.5});
    if ((m = /(?:^|\s)(\d+(?:\.5)?)\s*\+(?!\d)/.exec(t))) found.push({at: m.index, side:"over", line: m[1].includes(".") ? Number(m[1]) : Number(m[1]) - 0.5});
    if (found.length){ found.sort((a, b) => a.at - b.at); return {side: found[0].side, line: found[0].line}; }
    if (YES.test(norm(t))) return {side:"over", line:0.5};
    return null;
  }

  const american = s => { const n = Number(String(s).replace(/−/g, "-")); return isFinite(n) && Math.abs(n) >= 100 ? n : null; };
  const toDec = o => o > 0 ? 1 + o / 100 : 1 + 100 / -o;
  const fromDec = d => d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));

  /* ---------- teams ---------- */
  const tkey = s => " " + norm(s).replace(/[.']/g, " ").replace(/\s+/g, " ").trim() + " ";
  const TEAM_LIST = [];
  // short college codes ("SC", "UK") and ones that read as words on a slip are matched by name only
  const CODE_STOP = new Set(["OVER","UNDER","TOTAL","PICK","LIVE","ODDS","BET","WIN","ALT","SGP","USA"]);
  const codeRe = c => new RegExp(`(^|[^A-Za-z])${c.replace(/[.*+?^${}()|[\]\\&-]/g, "\\$&")}(?=$|[^A-Za-z'])`);
  function mkTeam(sport, abbr, nicks, cities, alts, college){
    // an apostrophe can be read as a gap or dropped ("Hawai'i", "Hawaii")
    const keys = names => [...new Set(names.filter(Boolean).flatMap(n => [tkey(n), tkey(n.replace(/'/g, ""))]))].filter(k => k.trim());
    const codes = [abbr, ...alts].filter(c => c && (!college || (c.length >= 3 && !CODE_STOP.has(c))));
    return {sport, abbr, nick: nicks[0] || "", city: cities[0], college, nicks: keys(nicks), cities: keys(cities), codes: [...new Set(codes)].map(codeRe)};
  }
  const rowsOf = text => text.split("\n").map(row => { const [abbr, nicks, cities, alts] = row.split("|"); return [abbr, nicks.split("/"), cities.split("/"), alts ? alts.split("/") : []]; });
  Object.entries(TEAMS).forEach(([sport, rows]) => rowsOf(rows).forEach(([abbr, nk, cs, alts]) => TEAM_LIST.push(mkTeam(sport, abbr, nk, cs, alts, false))));
  const COLLEGE_ROWS = {cfb: rowsOf(COLLEGE), cbb: [...rowsOf(COLLEGE), ...rowsOf(HOOPS_ONLY)]};
  Object.entries(COLLEGE_ROWS).forEach(([sport, rows]) => rows.forEach(([abbr, nk, cs, alts]) => TEAM_LIST.push(mkTeam(sport, abbr, nk, cs, alts, true))));
  // the daily data's team list (ESPN's codes, schools and mascots) replaces the built-in one for a college sport,
  // keeping the built-in nicknames and short names ("Ole Miss", "Zags") for the schools it matches
  function setTeams(sport, rows){
    if (!rows || !rows.length) return;
    const mine = COLLEGE_ROWS[sport] || [];
    const sameSchool = (a, b) => a.some(x => b.includes(x));
    const schoolKeys = names => names.filter(Boolean).map(n => tkey(n.replace(/'/g, "")));
    const fresh = rows.map(([abbr, location, mascot, short]) => {
      const ks = schoolKeys([location, short]);
      const known = mine.find(([, , cs]) => sameSchool(schoolKeys(cs), ks));
      const nicks = [mascot, ...(known ? known[1] : [])], cities = [location, short, ...(known ? known[2] : [])];
      return mkTeam(sport, abbr, [...new Set(nicks.filter(Boolean))], [...new Set(cities.filter(Boolean))], known ? [known[0], ...known[3]] : [], true);
    });
    for (let i = TEAM_LIST.length - 1; i >= 0; i--) if (TEAM_LIST[i].sport === sport) TEAM_LIST.splice(i, 1);
    TEAM_LIST.push(...fresh);
  }
  // every team named in a line, grouped by where the name sits (one spot can be several teams: "Kings", "Jets")
  function findTeams(line){
    const t = tkey(line), groups = [];
    for (const tm of TEAM_LIST){
      let at = -1, len = 0, score = 0, named = 0;
      for (const n of tm.nicks){ const i = t.indexOf(n); if (i >= 0 && n.length > len){ at = i; len = n.length; score = 2; } }
      const city = tm.cities.filter(c => t.includes(c)).sort((a, b) => b.length - a.length)[0], code = tm.codes.map(re => re.exec(line)).find(Boolean);
      if (at < 0){
        if (city){ at = t.indexOf(city); len = city.length; score = 1; }
        else if (code){ at = code.index; len = code[0].length + 1; score = 1; }
        else continue;
      } else if (city || code) score = 3;
      named = len + (score === 3 && city ? city.length : 0);
      // spans share their edge spaces, so neighbours ("Knicks @ Heat") only touch
      const g = groups.find(g => g.at < at + len - 1 && at < g.at + g.len - 1);
      const m = {tm, score, named};
      if (!g) groups.push({at, len, cands: [m]});
      else { g.cands.push(m); if (len > g.len){ g.at = at; g.len = len; } }
    }
    // the best evidence wins, then the longest name: "Texas A&M" over "Texas", "Golden Knights" over "Knights"
    groups.forEach(g => {
      const top = Math.max(...g.cands.map(c => c.score)); g.score = top;
      const best = g.cands.filter(c => c.score === top), most = Math.max(...best.map(c => c.named));
      g.cands = best.filter(c => c.named === most).map(c => c.tm);
    });
    // a longer name wins over a shorter one inside it ("Golden Knights" over a lone "Golden State" city match, etc.)
    return groups.filter(g => g.score >= 2 || !groups.some(h => h !== g && h.score >= 2)).sort((a, b) => a.at - b.at);
  }
  // blank team names out so "VGS Golden Knights" can't be read as a player named Golden
  function maskTeams(line, groups){
    let t = tkey(line);
    groups.forEach(g => g.cands.forEach(tm => [...tm.nicks, ...tm.cities].forEach(n => { t = t.split(n).join(" "); })));
    return t;
  }
  const teamOut = tm => ({abbr: tm.abbr, nick: tm.nick, city: tm.city, name: tm.city.includes(tm.nick) ? tm.city : `${tm.city} ${tm.nick}`});
  // lines a league could actually post, so "Jets -3.5" is football and "Kings over 220.5" is basketball
  const PLAUSIBLE = {nhl: {spread: 3, total: [3, 10]}, mlb: {spread: 3, total: [4, 16]}, nba: {spread: 30, total: [150, 280]}, nfl: {spread: 30, total: [25, 75]},
                     cfb: {spread: 60, total: [30, 100]}, cbb: {spread: 45, total: [100, 200]}};
  function plausible(sport, market, ln){
    const P = PLAUSIBLE[sport]; if (ln == null || !P) return true;
    if (market === "spread") return Math.abs(ln) <= P.spread;
    if (market === "total") return ln >= P.total[0] && ln <= P.total[1];
    return true;
  }

  const SPREAD = /(?:^|\s)([+\-]\d{1,2}(?:\.\d)?)(?=$|[\s)])/;
  const TOTAL = /(?:^|[^a-z])(over|under|o|u)\s*(\d{1,3}(?:\.\d)?)(?![\d:])/i;
  const ML_WORD = /\b(money ?line|ml|h2h|(?:game|match|fight) winner|winner)\b/i, SPREAD_WORD = /\b(spread|puck ?line|run ?line|handicap)\b/i, PK = /\b(pk|pick ?em|pick)\b/i;
  const TOTAL_WORD = /\btotal\b/i, TEAM_TOTAL = /\bteam total\b/i;
  const PAYLINE_RE = /\b(entry(?: fee)?|wager|payout|to pay|to win|net return|returns?|stake|bonus bets?|free bet|odds boost|cash ?out|risk)\b/i;
  // prediction-market slips ("MEM Grizzlies to win  57%"): a pick to win, priced as a chance instead of odds.
  // "To Win $25" is still the payout, so a "to win" with money after it isn't a pick.
  const WIN_PICK = /\b(to win|wins?)\b(?!\s*:?\s*(?:\$|\d[\d,]*\.\d\d\b))/i;
  const PCT = /(?:^|[\s(])(\d{1,2}(?:\.\d)?)\s?[%¢c](?=$|[\s)xX×✕])/;
  const pctOf = s => { const m = PCT.exec(s); const p = m ? Number(m[1]) / 100 : null; return p > 0.005 && p < 0.995 ? p : null; };
  const oddsOfP = p => p >= 0.5 ? -Math.round(100 * p / (1 - p)) : Math.round(100 * (1 - p) / p);
  const PAYLINE = {test: line => PAYLINE_RE.test(String(line).replace(new RegExp(WIN_PICK.source, "gi"), " "))};
  // a game line on a team: odds, a spread, a total, the word moneyline, or "to win" with a chance
  const teamSignal = line => ODDS.test(line) || SPREAD.test(line) || ML_WORD.test(line) || TOTAL.test(line) || WIN_PICK.test(line) || PCT.test(line);
  // a matchup line over its picks: "MEM Grizzlies vs CHA Hornets"
  const VS = /\s(vs\.?|v\.?|@|at)\s/i;

  function buildTeamLeg(lines, rows, i, stop, active){
    // a matchup header just above the pick (prediction-market layout) names the game; the next header starts another game
    let hdr = null;
    // (other picks on the same game can sit between: "Lakers to win", then "Over 220.5")
    for (let j = i - 1; j >= Math.max(0, i - 4); j--) if (rows[j].header){ hdr = j; break; }
    if (hdr != null) for (let j = i + 1; j < stop; j++) if (rows[j].header || rows[j].kind){ stop = j; break; }
    const ctx = lines.slice(i, stop).join(" ");
    // the pick's own text: its line, plus the next one when the market sits under the team name
    const line = !teamSignal(lines[i]) && lines[i + 1] && i + 1 < stop ? lines[i] + " " + lines[i + 1] : lines[i];
    let groups = rows[i].teams.slice();
    // teams on the lines under the pick (the matchup) tell us the opponent and settle the sport
    const others = [];
    if (hdr != null) rows[hdr].teams.forEach(g => others.push(g));
    else for (let j = i + 1; j < stop; j++) rows[j].teams.forEach(g => others.push(g));
    const om = line.match(ODDS) || ctx.match(ODDS);
    const price = om ? null : pctOf(line) ?? pctOf(ctx);
    const tot = TOTAL.exec(line) || (TOTAL_WORD.test(ctx) ? TOTAL.exec(ctx) : null);
    let market = "ml", ln = null, side = null;
    if (tot){ market = TEAM_TOTAL.test(ctx) ? "teamtotal" : "total"; side = /^u/i.test(tot[1]) ? "under" : "over"; ln = Number(tot[2]); }
    else {
      const sp = SPREAD.exec(line.replace(ODDS, " "));
      if (sp && !ML_WORD.test(ctx)){ market = "spread"; ln = Number(sp[1]); }
      else if (SPREAD_WORD.test(ctx) && PK.test(line)){ market = "spread"; ln = 0; }
    }
    if (!groups.length) groups = others.slice(0, 2);
    if (!groups.length) return null;
    const pickG = groups[0];
    const rest = [...groups.slice(1), ...others].filter(g => !g.cands.some(c => pickG.cands.includes(c)));
    // sports both sides of the matchup can be
    const restSports = new Set(rest.flatMap(g => g.cands.map(c => c.sport)));
    let cands = pickG.cands.filter(c => !restSports.size || restSports.has(c.sport));
    if (!cands.length) cands = pickG.cands;
    const ok = cands.filter(c => plausible(c.sport, market, ln));
    if (ok.length) cands = ok;
    // a college name is both a football and a basketball team: keep the one that's playing soon
    const on = active ? cands.filter(c => active(c) !== false) : cands;
    if (on.length) cands = on;
    return {kind: "team", cands, rest, market, line: ln, side, odds: om ? american(om[1]) : price != null ? oddsOfP(price) : null, price,
            text: line.slice(0, 120), ctx: ctx.slice(0, 160), stop,
            sure: pickG.score >= 2 && cands.length === 1 && (market !== "ml" || !!om || ML_WORD.test(ctx) || WIN_PICK.test(line) || price != null)};
  }
  function finishTeamLeg(leg, votes){
    let c = leg.cands[0];
    if (leg.cands.length > 1) c = [...leg.cands].sort((a, b) => (votes[b.sport] || 0) - (votes[a.sport] || 0))[0];
    const opp = leg.rest.map(g => g.cands.find(x => x.sport === c.sport && x !== c)).find(Boolean);
    const out = {kind: "team", sport: c.sport, market: leg.market, team: teamOut(c), opp: opp ? teamOut(opp) : null,
      line: leg.line, side: leg.side, odds: leg.odds, text: leg.text, sure: leg.sure, ...(leg.price != null ? {price: leg.price} : {}),
      alts: leg.cands.filter(x => x !== c).map(x => ({sport: x.sport, team: teamOut(x)}))};
    return out;
  }

  /* ---------- wager, payout and bonus bets ---------- */
  const LABELS = [["profit", /\b(net return|to win|net payout|profit|potential win(?:nings)?|winnings)\b/i],
                  ["total", /\b(to pay|total payout|potential payout|payout|returns?)\b/i],
                  ["stake", /\b(wager|stake|risk|bet amount|total wager|bonus bets?|free bet|entry(?: fee)?)\b/i]];
  function fromPayout(lines, legOdds){
    const found = {};
    const money = s => { let m = [...s.matchAll(/[$£€]\s?(\d[\d,]*(?:\.\d{1,2})?)/g)]; if (!m.length) m = [...s.matchAll(/(?:^|\s)(\d[\d,]*\.\d{2})(?=\s|$)/g)]; return m.map(x => Number(x[1].replace(/,/g, ""))); };
    lines.forEach((line, i) => {
      const labs = [];
      let rest = line;
      if (!PAYLINE.test(line)) return;   // "Thunder to win 63%" is a pick, not the payout
      for (const [k, re] of LABELS){ const m = re.exec(rest); if (m){ labs.push({k, at: m.index}); rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length); } }
      if (!labs.length) return;
      labs.sort((a, b) => a.at - b.at);
      let amts = money(line);
      if (!amts.length && lines[i + 1]) amts = money(lines[i + 1]);   // labels on one line, amounts under them
      labs.forEach((l, k) => { if (amts[k] != null && found[l.k] == null) found[l.k] = amts[k]; });
    });
    const bonus = lines.some(l => /\b(bonus bets?|free bet|bonus)\b/i.test(l) && !/odds boost|profit boost/i.test(l));
    const w = found.stake;
    if (!(w > 0)) return null;
    let dec = null;
    if (found.profit > 0) dec = 1 + found.profit / w;
    else if (found.total > w){
      dec = found.total / w;
      // bonus bets don't return the stake, so many books show winnings as "payout"; leg odds settle which it is
      const alt = 1 + found.total / w;
      if (legOdds ? Math.abs(alt - legOdds) < Math.abs(dec - legOdds) : bonus) dec = alt;
    }
    return {stake: w, bonus, odds: dec && dec > 1.01 ? fromDec(dec) : null};
  }

  // opts.active(team): false when the data says that team has no game soon (used to tell college football from basketball)
  function parse(text, idx, opts = {}){
    const raw = String(text || "").replace(/\r/g, "").replace(/[−–]/g, "-").replace(/½/g, ".5");
    const lines = raw.split(/\n|(?<=[a-z0-9)])\s*[|•·]\s*/i).map(s => s.trim()).filter(Boolean)
      // European books show decimal odds ("@ 1.85"): read them as American, except on wager/payout lines where 10.00 is money
      .map(line => PAYLINE.test(line) || /\$|€|£/.test(line) ? line : line.replace(/(^|[\s(@])(\d{1,2}\.\d{2})(?=$|[\s)])/g, (all, pre, d) => {
        const n = Number(d); return n > 1.01 && n <= 50 ? `${pre}${n >= 2 ? "+" : ""}${fromDec(n)}` : all; }));
    const rows = lines.map(line => {
      let teams = PAYLINE.test(line) ? [] : findTeams(line);
      // a full player name wins over a school or city inside it ("Troy Franklin" isn't Troy)
      const whole = findPlayers(line, idx);
      if (whole && whole.exact && teams.length){
        const nm = tkey(whole.cands[0].name);
        teams = teams.filter(g => !g.cands.some(tm => [...tm.nicks, ...tm.cities].some(n => nm.includes(n))));
      }
      const pl = whole && whole.exact ? whole : findPlayers(teams.length ? maskTeams(line, teams) : line, idx);
      let kind = null;
      if (pl && pl.exact) kind = "player";
      else if (teams.length && !PAYLINE.test(line) && teamSignal(line) && (teams.some(g => g.score >= 2) || ML_WORD.test(line) || SPREAD.test(line) || TOTAL.test(line) || WIN_PICK.test(line))) kind = "team";
      else if (/^\W{0,3}(over|under|o|u)\s*\d/i.test(line) && !pl) kind = "total";
      else if (pl && !teams.length) kind = "player";
      return {line, teams, pl, kind, header: !kind && teams.length >= 2 && VS.test(" " + line + " ")};
    });
    // FanDuel-style player legs: the name on one line, "Over 25.5 Points" under it (not a game total)
    rows.forEach((r, i) => { if (r.kind === "total" && i > 0 && rows[i - 1].kind === "player" && !findLine(rows[i - 1].line)) r.kind = null; });
    // FanDuel-style: the team on one line, the market and odds on the next
    const TIME = /\b\d{1,2}:\d{2}\b|\b(mon|tue|wed|thu|fri|sat|sun|today|tomorrow)\b/i;
    rows.forEach((r, i) => {
      const nx = rows[i + 1];
      if (!r.kind && nx && !nx.kind && r.teams.length === 1 && r.teams[0].score >= 2 && !TIME.test(r.line) && !/[@]|\bvs\.?\b|\bat\b/i.test(r.line)
          && !nx.teams.length && !nx.pl && !PAYLINE.test(nx.line) && teamSignal(nx.line)) r.kind = "team";
    });
    const sel = rows.map((r, i) => r.kind ? i : -1).filter(i => i >= 0);
    const legs = [], used = new Set(), pending = [];
    sel.forEach((i, k) => {
      const stop = Math.min(lines.length, sel[k + 1] != null ? sel[k + 1] : lines.length, i + 4);
      if (rows[i].kind === "player"){
        const h = rows[i].pl;
        // grow the context a line at a time until we have a market and a line for one of the candidates
        let best = null;
        for (let end = i + 1; end <= stop; end++){
          const ctx = lines.slice(i, end).join(" ");
          for (const c of h.cands){
            const key = findMarket(ctx, c.sport, c.grp);
            const ln = findLine(ctx) || (key && /^(td|g|hr|yc)$/.test(key) || c.sport === "ufc" && /^(win|ko|sub|dec|dist)$/.test(key) ? {side:"over", line:0.5} : null);
            const score = (key ? 2 : 0) + (ln ? 1 : 0);
            if (!best || score > best.score) best = {c, key, ln, ctx, end, score};
          }
          if (best && best.score === 3) break;
        }
        let {c, key, ln, ctx, end} = best;
        if (c.sport === "ufc" && !key){ key = "win"; ln = ln || {side:"over", line:0.5}; }   // "Fighter -250" is a bet on him to win
        const om = ctx.match(ODDS);
        for (let j = i; j < end; j++) used.add(j);
        legs.push({sport: c.sport, pid: c.pid, name: c.name, team: c.team, grp: c.grp, key, line: ln ? ln.line : null,
                   side: ln ? ln.side : "over", odds: om ? american(om[1]) : null, text: ctx.slice(0, 120),
                   sure: h.exact && h.cands.length === 1 && !!key && !!ln});
        return;
      }
      const t = buildTeamLeg(lines, rows, i, stop, opts.active);
      if (!t) return;
      for (let j = i; j < t.stop; j++) used.add(j);
      pending.push(legs.length); legs.push(t);
    });
    // settle sports for names more than one league uses ("Jets", "Kings") by what the rest of the slip is
    const votes = {};
    legs.forEach(l => { const sp = l.kind === "team" ? (l.cands.length === 1 ? l.cands[0].sport : null) : l.sport; if (sp) votes[sp] = (votes[sp] || 0) + 1; });
    pending.forEach(k => { legs[k] = finishTeamLeg(legs[k], votes); });
    // leftovers that look like bets but have nothing we can place
    lines.forEach((line, i) => {
      if (used.has(i)) return;
      if (/\b(over|under|o\d|u\d)\b|[+\-]\d\.5|\bmoneyline\b|\bml\b|\bspread\b/i.test(line) && !/parlay|wager|payout|to pay|odds boost/i.test(line) && line.length < 80)
        legs.push({unsupported: true, text: line, odds: (line.match(ODDS) || [])[1] ? american(line.match(ODDS)[1]) : null});
    });
    // whole-slip odds: a line naming the parlay with odds, else payout math, else the legs' odds multiplied
    let odds = null, stake = null, bonus = false, oddsFrom = null;
    const pl = lines.find((l, i) => !used.has(i) && /\b(parlay|sgp|legs?|odds)\b/i.test(l) && ODDS.test(l));
    if (pl){ odds = american(pl.match(ODDS)[1]); oddsFrom = "slip"; }
    const priced = legs.filter(l => l.odds != null);
    const legDec = legs.length > 1 && priced.length === legs.length ? priced.reduce((d, l) => d * toDec(l.odds), 1) : null;
    const pay = fromPayout(lines, legDec);
    if (pay){ stake = pay.stake; bonus = pay.bonus; if (odds == null && pay.odds != null){ odds = pay.odds; oddsFrom = "payout"; } }
    if (odds == null && legDec){ odds = fromDec(legDec); oddsFrom = "legs"; }
    if (odds == null && legs.length === 1 && legs[0].odds != null){ odds = legs[0].odds; oddsFrom = "legs"; }
    return {legs, odds, stake, bonus, oddsFrom, app: detectApp(text)};
  }

  // which app the slip came from, by the app's name or wording on it (The Odds API's book keys), or null.
  // Pick6 comes before DraftKings since its slips say both; Underdog needs more than the word, which is also a betting term.
  const APP_SIGNS = [
    ["pick6", /\bpick ?6\b|\bpick six\b/i], ["prizepicks", /prize ?picks|\bpower play\b|\bflex play\b/i],
    ["underdog", /underdog (fantasy|sports|pick'?em)|\bunderdog\b[\s\S]*\b(higher|lower)\b|\b(higher|lower)\b[\s\S]*\bunderdog\b/i],
    ["fanduel", /fan ?duel/i], ["draftkings", /draft ?kings/i], ["betmgm", /bet ?mgm/i], ["williamhill_us", /caesars(?! superdome)/i],
    ["espnbet", /espn ?bet/i], ["fanatics", /fanatics/i], ["betrivers", /bet ?rivers/i], ["hardrockbet", /hard ?rock ?bet/i],
    ["bovada", /bovada/i], ["betonlineag", /betonline/i], ["fliff", /\bfliff\b/i]];
  function detectApp(text){
    const t = String(text || "");
    const hit = APP_SIGNS.find(([, re]) => re.test(t));
    return hit ? hit[0] : null;
  }

  return {parse, detectApp, buildIndex, findLine, findMarket, findTeams, setTeams, norm, MARKETS, TEAMS};
})();
if (typeof module !== "undefined") module.exports = SLIP;
