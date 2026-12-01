/* My bets: the history of bets you placed, kept in this browser. Sportsbooks have no public way to link an account, so bets
   come in from a bet history file you download (CSV), screenshots or pasted text of settled bets (read with the slip reader),
   bets you track on the Props page once they settle, or by hand. Pure functions plus localStorage, so it can be tested in node.
   Used by analytics.html (My bets) and props.html (tracked bets are saved here when they settle). */
const BETLOG = (() => {
  const KEY = "tradescale:bet-log";
  const RESULTS = ["won", "lost", "push", "void", "cashout", "open"];
  const ls = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch(e){ return null; } };
  let mem = [];   // fallback when storage is blocked (private windows), and in node
  function list(){
    const s = ls();
    if (!s) return mem.slice();
    try { const v = JSON.parse(s.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch(e){ return []; }
  }
  function save(bets){
    mem = bets.slice();
    const s = ls(); if (!s) return true;
    try { s.setItem(KEY, JSON.stringify(bets)); return true; } catch(e){ return false; }
  }

  /* ---------- numbers ---------- */
  const toDec = a => a == null ? null : a > 0 ? 1 + a / 100 : 1 + 100 / -a;
  const fromDec = d => d == null || !(d > 1) ? null : d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));
  // "+150", "-110", "EVEN", "2.50" (decimal), "3/2" (fractional) -> American odds, or null
  function oddsOf(v){
    if (v == null) return null;
    const s = String(v).trim().replace(/[−–]/g, "-").replace(/\s/g, "");
    if (!s) return null;
    if (/^(even|evs|ev|pk)$/i.test(s)) return 100;
    const fr = s.match(/^(\d+)\/(\d+)$/);
    if (fr) return fromDec(1 + Number(fr[1]) / Number(fr[2]));
    const n = Number(s.replace(/^\+/, ""));
    if (!isFinite(n) || n === 0) return null;
    if (/^[+-]/.test(s) || Math.abs(n) >= 100) return Math.abs(n) >= 100 ? Math.round(n) : null;
    return n > 1 && n < 1000 ? fromDec(n) : null;   // a bare 1.91 or 4.5 is decimal odds
  }
  // "$1,234.50", "(12.00)", "-$5", "£3" -> number, or null
  function money(v){
    if (v == null) return null;
    let s = String(v).trim();
    if (!s || /^(-|–|n\/?a|none)$/i.test(s)) return null;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/[$£€\s]/g, ""));
    s = s.replace(/[^\d.,]/g, "");
    if (/,\d{2}$/.test(s) && !/\./.test(s)) s = s.replace(",", ".");   // 12,50 (European)
    s = s.replace(/,/g, "");
    const n = Number(s);
    return s && isFinite(n) ? (neg ? -n : n) : null;
  }
  const r2 = v => Math.round(v * 100) / 100;

  /* ---------- results and profit ---------- */
  function resultOf(v){
    const s = String(v || "").trim().toLowerCase().replace(/[_]+/g, " ");
    if (!s) return null;
    if (/cash(ed)?[\s_-]?out/.test(s)) return "cashout";
    if (/\b(void|voided|refund(ed)?|cancell?ed|no action|scratch(ed)?|returned)\b/.test(s)) return "void";
    if (/\b(push|pushed|tie|draw)\b/.test(s)) return "push";
    if (/\b(open|pending|unsettled|active|live|running|in progress|not settled|accepted|placed)\b/.test(s)) return "open";
    if (/\b(lost|loss|lose|losing|miss(ed)?)\b|^l$/.test(s)) return "lost";
    if (/\b(won|win|winner|winning|paid|cashed|hit|success)\b|^w$/.test(s)) return "won";
    return null;
  }
  // what the bet returned (stake included, except bonus bets, which return only the winnings) when settled
  function returned(b){
    if (b.result === "open") return null;
    if (b.payout != null) return b.payout;
    if (b.result === "lost") return 0;
    if (b.result === "push" || b.result === "void") return b.bonus ? 0 : b.stake;
    if (b.result === "won" && b.stake != null && b.odds != null) return b.stake * (toDec(b.odds) - (b.bonus ? 1 : 0));
    return null;
  }
  // money won or lost on the bet (a bonus bet risks none of your own), or null when it's open or unknown
  function profit(b){
    if (!b || b.result === "open" || b.stake == null) return null;
    const back = returned(b);
    if (back == null) return null;
    return r2(back - (b.bonus ? 0 : b.stake));
  }

  /* ---------- adding, deduping ---------- */
  const normText = s => String(s || "").toLowerCase().replace(/[^a-z0-9.+-]+/g, " ").trim();
  const dupKey = b => b.ref ? `${b.app || ""}|ref|${String(b.ref).toLowerCase()}` : `${b.date}|${b.stake}|${b.odds}|${normText(b.desc).slice(0, 80)}`;
  let seq = 0;
  const newId = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
  function clean(b){
    const legs = (b.legs || []).map(l => typeof l === "string" ? {text: l} : l).filter(l => l && (l.text || l.name));
    const out = {
      id: b.id || newId(), app: b.app || null, date: b.date || today(), desc: String(b.desc || legs.map(l => l.text || l.name).join(" | ")).slice(0, 400),
      legs, n: b.n || legs.length || 1, odds: b.odds != null ? Math.round(b.odds) : null,
      stake: b.stake != null && isFinite(b.stake) ? r2(Math.abs(b.stake)) : null,
      payout: b.payout != null && isFinite(b.payout) ? r2(b.payout) : null,
      result: RESULTS.includes(b.result) ? b.result : "open", bonus: !!b.bonus, sport: b.sport || null, src: b.src || "manual",
      ref: b.ref || null, added: b.added || new Date().toISOString()};
    if (out.result === "lost" && out.payout == null) out.payout = 0;
    return out;
  }
  // add bets, skipping ones already saved (same bet id from the same app, or same day, stake, odds and description)
  function add(bets){
    const cur = list(), seen = new Map(cur.map((b, i) => [dupKey(b), i]));
    let added = 0, updated = 0, dup = 0;
    bets.map(clean).forEach(b => {
      const k = dupKey(b);
      if (seen.has(k)){
        // a re-import can settle a bet that was open before
        const i = seen.get(k), old = cur[i];
        if (old.result === "open" && b.result !== "open"){ cur[i] = {...old, result: b.result, payout: b.payout, legs: b.legs.length ? b.legs : old.legs}; updated++; }
        else dup++;
        return;
      }
      seen.set(k, cur.length); cur.push(b); added++;
    });
    save(cur);
    return {added, updated, dup};
  }
  function update(id, patch){ const cur = list(); const i = cur.findIndex(b => b.id === id); if (i < 0) return null; cur[i] = clean({...cur[i], ...patch, id}); save(cur); return cur[i]; }
  function remove(id){ save(list().filter(b => b.id !== id)); }
  function clear(){ save([]); }

  /* ---------- dates ---------- */
  const pad = n => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MONTHS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  // "2026-11-29T19:05", "11/29/2026 7:12PM", "Nov 29, 2026", "29 Nov 2026", "Sat, Nov 29" -> "2026-11-29", or null
  function dateOf(v, fallbackYear){
    const s = String(v || "").trim();
    if (!s) return null;
    let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (m){
      let [, a, b, y] = m; a = +a; b = +b;
      y = y ? (y.length === 2 ? 2000 + +y : +y) : fallbackYear || new Date().getFullYear();
      const [mo, d] = a > 12 ? [b, a] : [a, b];   // 29/11/2026 is day first
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
    }
    m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{4}))?/i);
    if (m) return `${m[3] || fallbackYear || new Date().getFullYear()}-${pad(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1)}-${pad(m[2])}`;
    m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?(?:\s+(\d{4}))?/i);
    if (m) return `${m[3] || fallbackYear || new Date().getFullYear()}-${pad(MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1)}-${pad(m[1])}`;
    const t = Date.parse(s);
    if (!isNaN(t)){ const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
    return null;
  }

  /* ---------- app names ---------- */
  const APP_WORDS = [["pick6", /pick ?6|pick six/i], ["prizepicks", /prize ?picks/i], ["underdog", /underdog/i], ["fanduel", /fan ?duel/i],
    ["draftkings", /draft ?kings|\bdk\b/i], ["betmgm", /bet ?mgm|\bmgm\b/i], ["williamhill_us", /caesars|william ?hill/i], ["espnbet", /espn ?bet|thescore ?bet/i],
    ["fanatics", /fanatics/i], ["betrivers", /bet ?rivers|sugarhouse/i], ["hardrockbet", /hard ?rock/i], ["bovada", /bovada/i],
    ["betonlineag", /betonline/i], ["fliff", /fliff/i], ["sleeper", /sleeper/i], ["betr_us_dfs", /\bbetr\b/i], ["ballybet", /bally/i], ["betparx", /parx/i]];
  const appOf = v => { const s = String(v || ""); if (!s.trim()) return null; const h = APP_WORDS.find(([, re]) => re.test(s)); return h ? h[0] : s.trim().toLowerCase().replace(/\s+/g, "_").slice(0, 30); };
  const SPORT_WORDS = [["cfb", /ncaa ?f|ncaaf|college football|cfb/i], ["cbb", /ncaa ?b|ncaab|ncaam|college basketball|cbb/i], ["nfl", /\bnfl\b|^football$|american football/i],
    ["nba", /\bnba\b|^basketball$/i], ["nhl", /\bnhl\b|hockey/i], ["mlb", /\bmlb\b|baseball/i], ["ufc", /\bufc\b|\bmma\b/i],
    ["soc", /soccer|premier league|\bepl\b|la ?liga|serie a|bundesliga|ligue 1|\bmls\b|champions league|\bucl\b/i], ["cri", /cricket|\bipl\b|t20/i]];
  const sportOf = v => { const s = String(v || ""); const h = SPORT_WORDS.find(([, re]) => re.test(s)); return h ? h[0] : null; };

  /* ---------- CSV and other bet history files ---------- */
  function splitRows(text){
    const t = String(text || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    const first = t.split("\n").find(l => l.trim()) || "";
    const delim = [",", "\t", ";", "|"].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < t.length; i++){
      const ch = t[i];
      if (q){
        if (ch === '"'){ if (t[i + 1] === '"'){ cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell === "") q = true;
      else if (ch === delim){ row.push(cell); cell = ""; }
      else if (ch === "\n"){ row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell !== "" || row.length){ row.push(cell); rows.push(row); }
    return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c));
  }
  // header words -> what the column holds, checked in this order (the first match wins for each header)
  const COLS = [
    ["id", /^(bet ?id|wager ?id|ticket( ?(id|number|no|#))?|receipt( ?(id|number))?|bet ?(number|no|#)|reference|ref|id|bet slip id|transaction ?id)$/],
    ["bonus", /^(bonus|bonus ?bet|free ?bet|is ?bonus|promo|bet ?credit)/],
    ["potential", /(potential|to ?win|to ?pay|possible|max ?payout|projected)/],
    ["profit", /(profit|^net\b|net ?(win|amount|result|p ?l)|^p ?l$|^p ?&? ?l$|win ?loss|winnings ?net|^gain)/],
    ["payout", /(payout|returns?|returned|winnings|amount ?won|^won$|^paid|cash ?out ?(amount|value)|^settlement|^credit$)/],
    ["stake", /(stake|wager ?amount|^wager$|^risk|bet ?amount|risked|^amount|bet ?size|entry ?(fee|amount)?$|^bet ?\$|^debit$)/],
    ["decodds", /decimal/],
    ["odds", /(^odds|american ?odds|^price|odds ?\(american\)|^line ?odds)/],
    ["status", /(status|result|outcome|graded|settlement ?status)/],
    ["txtype", /(transaction ?type|^activity|^action$)/],
    ["type", /(^type$|bet ?type|wager ?type|^kind$|^format$)/],
    ["legs", /^(legs|# ?legs|number of (legs|selections|picks)|selections ?count|picks)$/],
    ["date", /(placed|^date|bet ?date|created|^time$|timestamp|wager ?date|transaction ?date|date ?time|^when$)/],
    ["settled", /(settled|resolved|graded ?(at|date))/],
    ["app", /(sportsbook|^book$|bookmaker|^site$|operator|^app$|platform|^source$)/],
    ["sport", /(^sports?$|^leagues?$|^sport ?\/ ?league)/],
    ["desc", /(bet ?info|description|selection|^bet$|event|market|details|^pick|^legs? ?(info|details)?$|wager ?description|^name$|^title$|^game$|^match|^player|^prop|^team|^bet ?name|^notes?$)/],
  ];
  function mapHeader(head){
    const map = {desc: []};
    head.forEach((h, i) => {
      const k = String(h).toLowerCase().replace(/[_\-]+/g, " ").replace(/[^a-z0-9#$&/ ]+/g, " ").replace(/\s+/g, " ").trim();
      const hit = COLS.find(([, re]) => re.test(k));
      if (!hit) return;
      if (hit[0] === "desc") map.desc.push(i);
      else if (map[hit[0]] == null) map[hit[0]] = i;
    });
    return map;
  }
  const legsIn = s => String(s || "").split(/\s*(?:\n|\s\|\s|;|\s\/\/\s|•)\s*/).map(x => x.trim()).filter(x => x.length > 1);
  const nFromType = s => { const m = String(s || "").match(/(\d+)\s*(?:-|\s)?(?:leg|pick|team|fold|selection)/i); return m ? +m[1] : null; };
  const isParlay = s => /parlay|sgp|same ?game|multi|accumulator|acca|teaser|round ?robin|combo|power ?play|flex ?play|entry|\d+\s*-?\s*(leg|pick|team|fold)/i.test(String(s || ""));
  // a bet history file -> {bets, skipped, cols, mode}. Works with any CSV that has a header row naming its columns.
  function parseCSV(text, opts = {}){
    const rows = splitRows(text);
    if (rows.length < 2) return {bets: [], skipped: 0, cols: {}, mode: "none"};
    // the header is the first row (of the first five) that names at least two columns we know
    let hi = 0, map = mapHeader(rows[0]);
    for (let i = 0; i < Math.min(5, rows.length - 1); i++){
      const m = mapHeader(rows[i]), score = Object.keys(m).filter(k => k !== "desc" && m[k] != null).length + (m.desc.length ? 1 : 0);
      const best = Object.keys(map).filter(k => k !== "desc" && map[k] != null).length + (map.desc.length ? 1 : 0);
      if (score > best){ hi = i; map = m; }
    }
    const body = rows.slice(hi + 1), get = (r, k) => map[k] != null ? r[map[k]] : null;
    const fileApp = opts.app || null;
    // account statements list money in and out (a wager row, then a payout row with the same bet id): group by bet id
    const txMode = map.id != null && (map.txtype != null || map.type != null) && map.status == null
      && body.some(r => /wager|bet ?placed|stake|debit/i.test(get(r, "txtype") || get(r, "type") || ""));
    if (txMode) return statement(body, map, get, fileApp);
    let skipped = 0;
    const bets = [];
    body.forEach(r => {
      const desc = map.desc.map(i => r[i]).filter(Boolean).join(" · ");
      let stake = money(get(r, "stake")), payout = money(get(r, "payout")), prof = money(get(r, "profit"));
      let odds = map.odds != null ? oddsOf(get(r, "odds")) : null;
      if (odds == null && map.decodds != null){ const d = Number(get(r, "decodds")); odds = d > 1 ? fromDec(d) : null; }
      const potential = money(get(r, "potential"));
      if (stake == null && prof != null && payout != null) stake = r2(payout - prof);
      if (stake == null && !desc) { skipped++; return; }
      if (stake != null && stake < 0) stake = -stake;   // statements write wagers as negative amounts
      let result = resultOf(get(r, "status"));
      if (!result && prof != null) result = prof > 0 ? "won" : prof < 0 ? "lost" : "push";
      if (!result && payout != null && stake != null) result = payout > stake + 0.005 ? "won" : payout <= 0 ? "lost" : Math.abs(payout - stake) < 0.01 ? "push" : "cashout";
      if (!result) result = "open";
      if (payout == null && prof != null && stake != null) payout = r2(stake + prof);
      if (odds == null && potential != null && stake){ const d = potential > stake ? potential / stake : 1 + potential / stake; odds = fromDec(d); }
      if (odds == null && result === "won" && payout != null && stake) odds = fromDec(payout / stake);
      const bonusV = get(r, "bonus"), bonus = bonusV != null && /^(y|yes|true|1|bonus|free)/i.test(bonusV);
      const type = get(r, "type"), legs = legsIn(desc), nLegs = Number(get(r, "legs")) || nFromType(type) || nFromType(desc) || (isParlay(type) && legs.length > 1 ? legs.length : null) || (isParlay(type) ? 2 : 1);
      const dateRaw = get(r, "date") || get(r, "settled");
      bets.push({app: appOf(get(r, "app")) || fileApp, date: dateOf(dateRaw) || today(), desc: desc || (type || "Bet"), legs: nLegs > 1 && legs.length > 1 ? legs.map(text => ({text})) : [{text: desc || type || "Bet"}],
        n: nLegs, odds, stake, payout: result === "open" ? null : payout, result, bonus, sport: sportOf(get(r, "sport")) || sportOf(desc), src: "file", ref: get(r, "id") || null});
    });
    return {bets, skipped, cols: map, mode: "bets"};
  }
  function statement(body, map, get, fileApp){
    const by = new Map();
    body.forEach(r => {
      const id = get(r, "id"); if (!id) return;
      const g = by.get(id) || {id, stake: 0, back: 0, refund: false, date: null, desc: "", app: null, sport: null, settled: false};
      const kind = (get(r, "txtype") || get(r, "type") || "").toLowerCase();
      const amt = Math.abs(money(get(r, "stake")) ?? money(get(r, "payout")) ?? money(get(r, "profit")) ?? 0);
      if (/wager|bet ?placed|stake|debit/.test(kind)){ g.stake += amt; g.date = g.date || dateOf(get(r, "date")); }
      else if (/refund|void|cancel/.test(kind)){ g.back += amt; g.refund = true; g.settled = true; }
      else if (/payout|win|won|settle|credit|cash ?out|return/.test(kind)){ g.back += amt; g.settled = true; if (/cash ?out/.test(kind)) g.cash = true; }
      const d = map.desc.map(i => r[i]).filter(Boolean).join(" · "); if (d && !g.desc) g.desc = d;
      g.app = g.app || appOf(get(r, "app")); g.sport = g.sport || sportOf(get(r, "sport")) || sportOf(d);
      by.set(id, g);
    });
    // a wager with no payout row is lost once a few days have passed (a statement doesn't list losses), else still open
    const old = d => !d || (Date.now() - Date.parse(d + "T12:00:00")) > 3 * 864e5;
    const bets = [...by.values()].filter(g => g.stake > 0).map(g => {
      const result = g.refund && Math.abs(g.back - g.stake) < 0.01 ? "void" : g.cash ? "cashout" : g.back > g.stake + 0.005 ? "won"
        : g.back > 0 && Math.abs(g.back - g.stake) < 0.01 ? "push" : g.back > 0 ? "cashout" : old(g.date) ? "lost" : "open";
      return {app: g.app || fileApp, date: g.date || today(), desc: g.desc || "Bet", legs: [{text: g.desc || "Bet"}], n: nFromType(g.desc) || 1,
        odds: result === "won" ? fromDec(g.back / g.stake) : null, stake: r2(g.stake), payout: result === "open" ? null : r2(g.back), result,
        bonus: false, sport: g.sport, src: "file", ref: g.id};
    });
    return {bets, skipped: 0, cols: map, mode: "statement"};
  }

  /* ---------- settled slips: screenshot or pasted text ---------- */
  const AMT = "[$£€]?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)";
  // the slip reader's legs, plus what a settled slip says: won or lost, what it paid, when, which bet id
  function parseSettled(text, idx, opts = {}){
    const raw = String(text || "").replace(/\r/g, "").replace(/[−–]/g, "-");
    const S = typeof SLIP !== "undefined" ? SLIP : (typeof require === "function" ? (() => { try { return require("./slip.js"); } catch(e){ return null; } })() : null);
    const r = S && idx ? S.parse(raw, idx, idx.opts || {}) : {legs: [], odds: null, stake: null, bonus: false, app: S ? S.detectApp(raw) : null};
    const lines = raw.split("\n").map(s => s.trim()).filter(Boolean);
    // result: a void or push first, then a cash-out, then lost (a parlay can show legs that won), then won
    let result = null;
    if (/\b(voided|void|refunded|cancell?ed|no action)\b/i.test(raw)) result = "void";
    else if (/\bpush(ed)?\b/i.test(raw) && !/\b(won|lost)\b/i.test(raw)) result = "push";
    else if (/\bcashed out\b|\bcash ?out\s*:?\s*[$£€]\s?\d/i.test(raw)) result = "cashout";
    else if (/\b(lost|loss|you lost|bet lost|missed)\b/i.test(raw) && !new RegExp(`\\b(won|paid|returned|cashed)\\b\\s*:?\\s*${AMT}`, "i").test(raw)) result = "lost";
    else if (/\b(won|winner|you won|bet won|paid out|cashed|winning)\b/i.test(raw) || new RegExp(`\\bpaid\\s*:?\\s*${AMT}`, "i").test(raw)) result = "won";
    else if (/\b(open|pending|in progress|live)\b/i.test(raw)) result = "open";
    // what came back: "Paid $45.00", "Won $45.00", "Returned: $45.00", "Cashed out $12.40", "Total payout $45.00" (settled only)
    let payout = null;
    const pm = raw.match(new RegExp(`\\b(?:paid(?: out)?|won|returned|return|cashed out|cash out|winnings|total payout|payout)\\b\\s*:?\\s*${AMT}`, "i"));
    if (pm && result && result !== "open" && result !== "lost") payout = money(pm[1]);
    let stake = r.stake, odds = r.odds;
    if (stake == null){ const sm = raw.match(new RegExp(`\\b(?:wager|stake|risk|bet amount|entry(?: fee)?)\\b\\s*:?\\s*${AMT}`, "i")); if (sm) stake = money(sm[1]); }
    if (result === "won" && payout == null && stake != null && odds != null) payout = r2(stake * (toDec(odds) - (r.bonus ? 1 : 0)));
    // the wording "Won $45" on DraftKings is the profit on some screens; when it's below the stake on a won bet, add the stake
    if (result === "won" && payout != null && stake != null && odds != null && odds > 0 && payout < stake * (toDec(odds) - 1) * 1.02 && payout >= stake * (toDec(odds) - 1) * 0.98 && !r.bonus) payout = r2(payout + stake);
    if (result === "lost") payout = 0;
    if (result === "void" || result === "push") payout = r.bonus ? 0 : stake;
    const dl = lines.find(l => /\b(placed|settled|date)\b/i.test(l) && dateOf(l)) || lines.find(l => dateOf(l) && /\d{4}|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(l));
    const idm = raw.match(/\b(?:bet ?id|ticket(?: ?(?:id|no|#))?|receipt(?: ?id)?|id)\s*[:#]?\s*([A-Z0-9][A-Z0-9\/\-]{5,})/i);
    const legs = (r.legs || []).map(l => {
      const base = {text: (l.text || "").slice(0, 120)};
      if (l.unsupported) return base;
      if (l.kind === "team") return {...base, kind: "team", sport: l.sport, market: l.market, line: l.line, side: l.side, team: l.team && (l.team.abbr || l.team.name)};
      return {...base, sport: l.sport, name: l.name, key: l.key, line: l.line, side: l.side};
    });
    if (!legs.length){
      // nothing the reader knows: keep lines that look like bets as the description
      lines.filter(l => /\b(over|under|o\d|u\d|moneyline|spread|ml|to win|higher|lower|more|less)\b|[+-]\d\.5/i.test(l) && !/wager|payout|paid|stake|bet id|placed/i.test(l) && l.length < 90)
        .slice(0, 12).forEach(l => legs.push({text: l}));
    }
    const sports = [...new Set(legs.map(l => l.sport).filter(Boolean))];
    return {app: opts.app || r.app || null, date: dl ? dateOf(dl) : today(), legs, n: Math.max(1, legs.length), odds, stake, payout,
      result: result || "open", bonus: !!r.bonus, sport: sports.length === 1 ? sports[0] : null, src: opts.src || "screenshot", ref: idm ? idm[1] : null,
      desc: legs.map(l => l.text).join(" | ")};
  }

  /* ---------- a bet you tracked on the Props page, once it settles ---------- */
  function fromTracked(b, appKey){
    const legs = b.type === "parlay" ? b.legs : [b];
    const res = b.result === "won" ? "won" : b.result === "lost" ? "lost" : b.result === "push" ? "push" : null;
    if (!res || b.stake == null) return null;
    const legOut = legs.map(l => {
      const r = l.unsupported ? l.manual : l.result;
      const lr = r === "won" ? "W" : r === "lost" ? "L" : r === "push" ? "P" : null;
      if (l.unsupported) return {text: l.text, res: lr};
      if (l.kind === "team") return {text: l.text || `${l.team && l.team.name} ${l.market}`, kind: "team", sport: l.sport, market: l.market, line: l.line, side: l.side, team: l.team && (l.team.abbr || l.team.name), res: lr};
      return {text: `${l.name} ${l.desc || `${l.side} ${l.line} ${l.label || l.key}`}`, sport: l.sport || b.sport, name: l.name, key: l.key, line: l.line, side: l.side, res: lr};
    });
    const sports = [...new Set(legOut.map(l => l.sport).filter(Boolean))];
    const d = new Date(b.start || b.added || Date.now());
    return {app: b.app || appKey || null, date: isNaN(d) ? today() : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      legs: legOut, n: legOut.length, odds: b.odds != null ? b.odds : null, stake: b.stake, payout: null, result: res, bonus: !!b.bonus,
      sport: sports.length === 1 ? sports[0] : null, src: "tracked", ref: "trk-" + b.id};
  }

  /* ---------- summaries ---------- */
  function summary(bets){
    const settled = bets.filter(b => b.result !== "open");
    const graded = settled.filter(b => b.result === "won" || b.result === "lost");
    const w = graded.filter(b => b.result === "won").length;
    const withMoney = settled.filter(b => profit(b) != null);
    const staked = withMoney.reduce((s, b) => s + (b.bonus ? 0 : b.stake), 0);
    const prof = withMoney.reduce((s, b) => s + profit(b), 0);
    const priced = graded.filter(b => b.odds != null);
    return {n: bets.length, settled: settled.length, w, l: graded.length - w, push: settled.filter(b => b.result === "push" || b.result === "void").length,
      cash: settled.filter(b => b.result === "cashout").length, open: bets.length - settled.length,
      rate: graded.length ? w / graded.length : null, staked: r2(staked), profit: r2(prof), roi: staked > 0 ? prof / staked : null,
      exp: priced.length ? priced.reduce((s, b) => s + 1 / toDec(b.odds), 0) / priced.length : null, priced: priced.length,
      openStake: r2(bets.filter(b => b.result === "open").reduce((s, b) => s + (b.bonus ? 0 : b.stake || 0), 0))};
  }
  // bets grouped by key(b), each with its summary, biggest first
  function groupBy(bets, key){
    const g = new Map();
    bets.forEach(b => { const k = key(b); if (k == null) return; (g.get(k) || g.set(k, []).get(k)).push(b); });
    return [...g.entries()].map(([k, bs]) => ({k, bets: bs, ...summary(bs)})).sort((a, b) => b.n - a.n);
  }
  // money won or lost by day, for the running profit chart
  function byDay(bets){
    const days = {};
    bets.forEach(b => { const p = profit(b); if (p != null) days[b.date] = r2((days[b.date] || 0) + p); });
    return days;
  }
  const legsBucket = n => n <= 1 ? "Singles" : n <= 3 ? "2-3 leg parlays" : n <= 6 ? "4-6 leg parlays" : "7+ leg parlays";

  /* ---------- export (a backup, or to move bets to another device) ---------- */
  function toCSV(bets){
    const q = v => v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    const head = ["Bet ID", "Date", "Sportsbook", "Sport", "Bet type", "Legs", "Description", "Odds", "Stake", "Payout", "Status", "Profit", "Bonus"];
    const rows = bets.map(b => [b.ref || b.id, b.date, b.app || "", b.sport || "", b.n > 1 ? `${b.n}-leg parlay` : "Single", b.n,
      b.legs.length > 1 ? b.legs.map(l => l.text || l.name).join(" | ") : b.desc, b.odds != null ? (b.odds > 0 ? "+" + b.odds : b.odds) : "",
      b.stake ?? "", b.result === "open" ? "" : returned(b) ?? "", b.result, profit(b) ?? "", b.bonus ? "yes" : ""]);
    return [head, ...rows].map(r => r.map(q).join(",")).join("\n");
  }

  return {KEY, RESULTS, list, save, add, update, remove, clear, profit, returned, summary, groupBy, byDay, legsBucket,
    parseCSV, parseSettled, fromTracked, toCSV, oddsOf, money, dateOf, resultOf, appOf, sportOf, toDec, fromDec, today};
})();
if (typeof module !== "undefined") module.exports = BETLOG;
