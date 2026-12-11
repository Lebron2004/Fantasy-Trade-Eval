/* Trade Scale analytics page: the graded track record of every pick the site showed (scripts/analytics.py keeps it in
   data/analytics.json), each sport's model report card, the college backtest, and the fantasy trade market. */
(() => {
const {el, getJSON, store, ago} = TS;
const $ = id => document.getElementById(id);

const SPORTS = [["all","All sports"],["nfl","Football"],["nba","Basketball"],["nhl","Hockey"],["mlb","Baseball"],
  ["cfb","College FB"],["cbb","College BB"],["ufc","UFC"],["soc","Soccer"],["cri","Cricket"]];
const NAME = Object.fromEntries(SPORTS);
const PROP_SPORTS = ["nfl","nba","nhl","mlb","ufc","soc","cri"], COLLEGE = ["cfb","cbb"], FANTASY = ["nfl","nba","nhl","mlb"];
// prop names, as props.js labels them
const LABEL = {
  nfl: {pyd:"pass yds", ptd:"pass TDs", cmp:"completions", att:"attempts", int:"INTs", car:"carries", ruyd:"rush yds", rec:"receptions",
        tgt:"targets", reyd:"rec yds", ppr:"PPR pts", td:"TDs", "ruyd+reyd":"rush + rec yds", "pyd+ruyd":"pass + rush yds"},
  nba: {pts:"pts", reb:"reb", ast:"ast", fg3:"threes", stl:"steals", blk:"blocks", tov:"turnovers", min:"minutes",
        "pts+reb+ast":"pts + reb + ast", "pts+reb":"pts + reb", "pts+ast":"pts + ast", "reb+ast":"reb + ast", "stl+blk":"steals + blocks"},
  nhl: {g:"goals", a:"assists", pts:"points", sog:"shots", hit:"hits", blk:"blocks", ppg:"PP goals", toi:"minutes", sv:"saves", ga:"goals against", sa:"shots faced"},
  mlb: {h:"hits", tb:"total bases", hr:"HR", rbi:"RBI", r:"runs", bb:"walks", so:"strikeouts", sb:"steals", k:"strikeouts", outs:"outs",
        er:"earned runs", ha:"hits allowed", bba:"walks allowed", pc:"pitches", "h+r+rbi":"hits + runs + RBI"},
  ufc: {win:"wins", ko:"wins by KO/TKO", sub:"wins by submission", dec:"wins by decision", dist:"fight goes the distance", rnd:"rounds",
        sig:"sig. strikes", tdl:"takedowns", kd:"knockdowns"},
  soc: {g:"goals", a:"assists", "g+a":"goals + assists", sh:"shots", sot:"shots on target", fc:"fouls", fs:"fouls drawn", yc:"yellow cards", sv:"saves", gc:"goals conceded"},
  cri: {r:"runs", bf:"balls faced", f4:"fours", s6:"sixes", "f4+s6":"boundaries", wk:"wickets", rc:"runs conceded", bb:"balls bowled"},
};
const BINARY = ["win","ko","sub","dec","dist"];
const MARKET = {ml:"Winners", spread:"Spreads", total:"Totals"};
const WINDOWS = [["7","Last 7 days"],["30","Last 30 days"],["all","Since tracking began"]];

let sport = "all", win = "30", A = null;
const pct = p => p == null || isNaN(p) ? "–" : Math.round(p * 100) + "%";
const pct1 = p => p == null || isNaN(p) ? "–" : (p * 100).toFixed(1) + "%";
const signed = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d);
const fmtDate = s => new Date(s + "T12:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric"});
const BREAK_EVEN = 110 / 210;   // a -110 bet needs 52.4% to break even

/* ---------- picks ---------- */
// [id, sport, date, kind, name, team, opp, key, line, side, p, result, actual]
const P = r => ({id:r[0], sport:r[1], date:r[2], kind:r[3], name:r[4], team:r[5], opp:r[6], key:r[7], line:r[8], side:r[9], p:r[10], res:r[11], actual:r[12]});
function pickText(x){
  if (x.kind !== "prop") return x.name;
  const lab = (LABEL[x.sport] || {})[x.key] || x.key;
  if (BINARY.includes(x.key)) return x.side === "over" ? `${x.name}: ${lab}` : `${x.name}: not ${lab}`;
  return `${x.name} ${x.side === "over" ? "over" : "under"} ${x.line} ${lab}`;
}
function actualText(x){
  if (x.actual == null) return x.res === "V" ? "didn't play" : "";
  if (x.kind === "ml" || x.kind === "spread") return x.actual > 0 ? `won by ${x.actual}` : x.actual < 0 ? `lost by ${-x.actual}` : "tied";
  if (x.kind === "total") return `${x.actual} total`;
  if (BINARY.includes(x.key)) return x.actual ? "yes" : "no";
  return `had ${x.actual}`;
}
const inWindow = d => {
  if (win === "all") return true;
  const cut = new Date(); cut.setDate(cut.getDate() - Number(win));
  return d >= cut.toISOString().slice(0, 10);
};
// the top picks (parlay-only legs are graded for their parlays but left out of the picks' record)
const picksFor = sp => (A.picks || []).map(P).filter(x => x.kind !== "leg" && (sp === "all" || x.sport === sp));
function summarize(list){
  const g = list.filter(x => x.res === "W" || x.res === "L");
  const w = g.filter(x => x.res === "W").length, l = g.length - w;
  const push = list.filter(x => x.res === "P").length, voids = list.filter(x => x.res === "V").length;
  const pending = list.filter(x => x.res == null).length;
  const exp = g.length ? g.reduce((s, x) => s + x.p, 0) / g.length : null;
  return {w, l, push, voids, pending, n: g.length, rate: g.length ? w / g.length : null, exp, units: w * 100 / 110 - l};
}

/* ---------- small pieces ---------- */
const tile = (lbl, val, sub, cls = "") => el("div", {class:`tile ${cls}`}, el("span", {class:"lbl", text:lbl}), el("b", {text:val}), sub ? el("small", {text:sub}) : null);
const rateClass = (rate, n) => rate == null || n < 10 ? "" : rate >= 0.55 ? "good" : rate >= BREAK_EVEN ? "mid" : "bad";
const panel = (title, sub, ...kids) => el("section", {class:"panel"}, el("h2", {text:title}), sub ? el("p", {class:"sub", text:sub}) : null, ...kids);
function seg(options, current, onPick){
  return el("div", {class:"seg", role:"group"}, ...options.map(([id, label]) => el("button", {text:label, "aria-pressed": String(id === current), onclick: () => onPick(id)})));
}
// one row of a bullet chart: a bar for what happened, a tick for what was expected
function bullet(label, val, mark, text, title){
  const row = el("div", {class:"an-row", title: title || ""},
    el("span", {class:"an-l", text:label}),
    el("div", {class:"bar"}, el("i", {style:`width:${Math.max(0, Math.min(1, val)) * 100}%`}),
      mark != null ? el("span", {class:"avg", style:`left:${Math.max(0, Math.min(1, mark)) * 100}%`}) : null),
    el("b", {text}));
  return row;
}
function table(head, rows){
  return el("div", {class:"tablewrap"}, el("table", {class:"an-t"},
    el("thead", {}, el("tr", {}, ...head.map(h => el("th", {text:h})))),
    el("tbody", {}, ...rows.map(r => el("tr", {}, ...r.map(c => c instanceof Node ? el("td", {}, c) : el("td", {text: c == null ? "–" : String(c)})))))));
}
const sportBtn = sp => el("button", {class:"linkish", text:NAME[sp], onclick: () => go(sp)});

/* ---------- track record ---------- */
function recordTiles(s, parl){
  const exp = s.exp != null ? `model expected ${pct(s.exp)}` : "";
  return el("div", {class:"tiles"},
    tile("Record", s.n ? `${s.w}-${s.l}${s.push ? "-" + s.push : ""}` : "–", s.n ? `${s.n} graded${s.voids ? `, ${s.voids} void` : ""}` : "nothing graded yet"),
    tile("Hit rate", pct1(s.rate), exp, rateClass(s.rate, s.n)),
    tile("Profit at -110", s.n ? `${signed(s.units)}u` : "–", s.n ? `${signed(s.units / s.n * 100, 1)}% per bet` : "1 unit a pick", s.n >= 10 ? (s.units >= 0 ? "good" : "bad") : ""),
    parl ? tile("Parlays", parl.n ? `${parl.w}-${parl.l}` : "–", parl.n ? `hit ${pct(parl.w / parl.n)}, model expected ${pct(parl.exp)}` : "3-leg, one leg a game") : null,
    tile("Waiting", String(s.pending), s.pending ? "picks for games not graded yet" : "no open picks"));
}
function parlaysFor(sp){
  const list = (A.parlays || []).filter(p => (sp === "all" || p[1] === sp) && p[2] && inWindow(p[2]));
  const g = list.filter(p => p[5] === "W" || p[5] === "L");
  const w = g.filter(p => p[5] === "W").length;
  return {n: g.length, w, l: g.length - w, exp: g.length ? g.reduce((s, p) => s + p[3], 0) / g.length : null};
}
// running profit, one point a day
function profitChart(list){
  const days = {};
  list.filter(x => x.res === "W" || x.res === "L").forEach(x => { days[x.date] = (days[x.date] || 0) + (x.res === "W" ? 100 / 110 : -1); });
  return lineChart(days, v => `${signed(v)}u`, v => signed(v, 0), (n, run) => `Running profit, ${signed(run)} units after ${n} days`);
}
// days: {date: change that day} -> running total line. fmt formats a tooltip value, axis an axis label.
function lineChart(days, fmt, axis, aria){
  const ds = Object.keys(days).sort();
  if (ds.length < 2) return null;
  let run = 0; const pts = ds.map(d => (run += days[d], [d, run]));
  const W = 640, H = 180, pad = {l:36, r:10, t:12, b:22};
  const lo = Math.min(0, ...pts.map(p => p[1])), hi = Math.max(0, ...pts.map(p => p[1]));
  const span = hi - lo || 1;
  const x = i => pad.l + i * (W - pad.l - pad.r) / (pts.length - 1), y = v => pad.t + (hi - v) * (H - pad.t - pad.b) / span;
  const NS = "http://www.w3.org/2000/svg", s = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = s("svg", {viewBox:`0 0 ${W} ${H}`, class:"an-line", role:"img", "aria-label":aria(ds.length, run)});
  [hi, 0, lo].filter((v, i, a) => a.indexOf(v) === i).forEach(v => {
    svg.append(s("line", {x1:pad.l, x2:W - pad.r, y1:y(v), y2:y(v), class: v === 0 ? "zero" : "grid"}));
    const t = s("text", {x:pad.l - 6, y:y(v) + 4, "text-anchor":"end"}); t.textContent = axis(v); svg.append(t);
  });
  [0, pts.length - 1].forEach(i => { const t = s("text", {x:x(i), y:H - 6, "text-anchor": i ? "end" : "start"}); t.textContent = fmtDate(pts[i][0]); svg.append(t); });
  svg.append(s("path", {d: pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(""), class:"ln"}));
  const dot = s("circle", {r:5, class:"dot", visibility:"hidden"}); svg.append(dot);
  const tip = el("div", {class:"an-tip", hidden:true});
  const hit = s("rect", {x:pad.l, y:0, width:W - pad.l - pad.r, height:H, fill:"transparent"});
  hit.addEventListener("pointermove", e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round((px - pad.l) / ((W - pad.l - pad.r) / (pts.length - 1)))));
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(pts[i][1])); dot.setAttribute("visibility", "visible");
    tip.hidden = false; tip.textContent = `${fmtDate(pts[i][0])}: ${fmt(pts[i][1])} total (${fmt(days[pts[i][0]])} that day)`;
    tip.style.left = `${x(i) / W * 100}%`;
  });
  hit.addEventListener("pointerleave", () => { dot.setAttribute("visibility", "hidden"); tip.hidden = true; });
  svg.append(hit);
  return el("div", {class:"an-chart"}, svg, tip);
}
function byConfidence(list){
  const B = [[0.5, 0.55], [0.55, 0.6], [0.6, 0.65], [0.65, 0.7], [0.7, 1.01]];
  const g = list.filter(x => x.res === "W" || x.res === "L");
  const rows = B.map(([lo, hi]) => {
    const b = g.filter(x => x.p >= lo && x.p < hi);
    if (!b.length) return null;
    const rate = b.filter(x => x.res === "W").length / b.length, exp = b.reduce((s, x) => s + x.p, 0) / b.length;
    return bullet(hi > 1 ? "70%+" : `${Math.round(lo * 100)}-${Math.round(hi * 100)}%`, rate, exp, `${pct(rate)} of ${b.length}`, `Model expected ${pct(exp)}`);
  }).filter(Boolean);
  return rows.length ? el("div", {class:"an-bars"}, ...rows) : null;
}
function byType(list, sp){
  const groups = {};
  list.filter(x => x.res === "W" || x.res === "L").forEach(x => {
    const k = x.kind === "prop" ? ((LABEL[sp] || {})[x.key] || x.key) : MARKET[x.kind] || x.kind;
    (groups[k] = groups[k] || []).push(x);
  });
  const rows = Object.entries(groups).map(([k, xs]) => ({k, ...summarize(xs)})).sort((a, b) => b.n - a.n);
  if (!rows.length) return null;
  return table([COLLEGE.includes(sp) ? "Bet" : "Prop", "Record", "Hit rate", "Model expected", "Profit at -110"],
    rows.map(r => [r.k, `${r.w}-${r.l}`, pct1(r.rate), pct(r.exp), `${signed(r.units)}u`]));
}
function trackRecord(sp){
  const all = picksFor(sp), list = all.filter(x => inWindow(x.date));
  const s = summarize(list);
  const box = panel("Track record", null);
  box.append(el("div", {class:"bar-row", style:"justify-content:space-between;margin-bottom:10px"},
    el("p", {class:"sub", style:"margin:0", text: sp === "all" ? "Every pick the Props page showed, across every sport." :
      COLLEGE.includes(sp) ? "The best spreads, totals and winners the college tab showed." : "The top picks the Props page showed for this sport."}),
    seg(WINDOWS, win, w => { win = w; gameDays = 3; store.set("tradescale:analytics-window", w); render(); })));
  box.append(recordTiles(s, COLLEGE.includes(sp) ? null : parlaysFor(sp)));
  if (!all.length){
    box.append(el("p", {class:"empty", text:`Tracking started ${A.since ? fmtDate(A.since) : "with the latest update"}. Picks are saved each morning and graded the morning after their games, so results fill in here day by day.`}));
    return box;
  }
  if (!s.n) box.append(el("p", {class:"empty", text: s.pending ? "No graded picks in this window yet. The open ones are graded the morning after their games." : "No picks in this window. Try a longer one."}));
  const chart = profitChart(list);
  if (chart) box.append(el("h3", {text:"Running profit"}), el("p", {class:"sub", text:"Units won or lost if every pick was a 1-unit bet at -110."}), chart);
  const conf = byConfidence(list);
  if (conf) box.append(el("h3", {text:"Did the sure ones hit more?"}),
    el("p", {class:"sub", text:"Picks grouped by the model's chance. The bar is how often they hit; the tick is what the model expected."}), conf);
  return box;
}

/* ---------- game by game ---------- */
// one card a game: every pick made on it, how each one graded, and the game's record
const gameKey = x => COLLEGE.includes(x.sport) ? x.id.split(":").slice(0, 2).join(":") : `${x.sport}|${x.date}|${[x.team, x.opp].sort().join("|")}`;
function collegeNames(list){
  // school names from the pick text, so a card can say "Wake Forest" instead of "WAKE"
  const full = {};
  list.forEach(x => {
    if (x.kind === "ml") full[x.team] = x.name.replace(/ to win$/, "");
    else if (x.kind === "spread") full[x.team] = x.name.replace(/ [+-]?\d+(\.\d+)?$/, "");
    else if (x.kind === "total"){ const m = x.name.match(/: (.+) at (.+)$/); if (m){ full[x.team] = full[x.team] || m[1]; full[x.opp] = full[x.opp] || m[2]; } }
  });
  return full;
}
function gameInfo(g, full){
  const x = g.picks[0];
  if (!COLLEGE.includes(x.sport)){
    const sep = x.sport === "ufc" ? " vs " : x.sport === "soc" || x.sport === "cri" ? " v " : " vs ";
    return {title: x.team + sep + x.opp, score: null};
  }
  // college: the pick says which side is home (totals list the away team first)
  const home = x.kind === "total" || x.side === "away" ? x.opp : x.team, away = home === x.team ? x.opp : x.team;
  const nm = t => full[t] || t;
  let score = null;
  const side = g.picks.find(p => (p.kind === "ml" || p.kind === "spread") && p.actual != null), tot = g.picks.find(p => p.kind === "total" && p.actual != null);
  if (side && tot){
    const a = (tot.actual + side.actual) / 2, b = (tot.actual - side.actual) / 2;
    if (Number.isInteger(a) && Number.isInteger(b)) score = `Final: ${nm(side.team)} ${a}, ${nm(side.opp)} ${b}`;
  }
  if (!score && side) score = side.actual > 0 ? `${nm(side.team)} won by ${side.actual}` : side.actual < 0 ? `${nm(side.opp)} won by ${-side.actual}` : "Tied";
  if (!score && tot) score = `${tot.actual} points scored`;
  return {title: `${nm(away)} at ${nm(home)}`, score};
}
function gamePickText(x){
  if (x.kind === "total") return x.name.replace(/:.*$/, "");
  return pickText(x);
}
function gameCard(g, full, showSport){
  const s = summarize(g.picks), info = gameInfo(g, full);
  const cls = s.pending && !s.n ? "g-open" : !s.n ? "" : s.w > s.l ? "g-W" : s.l > s.w ? "g-L" : "g-E";
  const rec = s.n ? `${s.w}-${s.l}${s.push ? "-" + s.push : ""}` : s.pending ? "Open" : "Void";
  const order = {W:0, L:1, P:2, V:3};
  const picks = g.picks.slice().sort((a, b) => (order[a.res] ?? 4) - (order[b.res] ?? 4) || b.p - a.p);
  return el("article", {class:`an-game ${cls}`},
    el("header", {},
      el("div", {}, el("strong", {text:info.title}),
        el("small", {text:`${showSport ? NAME[g.sport] + ", " : ""}${g.picks.length} pick${g.picks.length > 1 ? "s" : ""}${s.n ? `, ${signed(s.units)}u` : ""}${s.pending && s.n ? `, ${s.pending} open` : ""}`})),
      el("span", {class:"g-rec", text:rec, "aria-label": s.n ? `${s.w} won, ${s.l} lost` : rec})),
    info.score ? el("p", {class:"g-score", text:info.score}) : null,
    el("ul", {}, ...picks.map(x => el("li", {class:`r-${x.res || "O"}`},
      el("span", {class:"ic", text: x.res === "W" ? "✓" : x.res === "L" ? "✗" : x.res === "P" ? "=" : x.res === "V" ? "–" : "◷",
        "aria-label": {W:"won", L:"lost", P:"push", V:"void"}[x.res] || "open"}),
      el("span", {class:"g-pick", text:gamePickText(x)}),
      el("span", {class:"g-act", text: actualText(x) || `${pct(x.p)}`, title:`Model ${pct(x.p)}`})))));
}
let gameDays = 3;
function gamesPanel(sp){
  const list = picksFor(sp).filter(x => inWindow(x.date));
  const full = collegeNames(list);
  const games = {};
  list.forEach(x => { const k = gameKey(x); (games[k] = games[k] || {sport:x.sport, date:x.date, picks:[]}).picks.push(x); });
  const byDay = {};
  Object.values(games).forEach(g => (byDay[g.date] = byDay[g.date] || []).push(g));
  const days = Object.keys(byDay).sort().reverse();
  const box = panel("Game by game", sp === "all" ? "Every game the site made picks on, newest first, with how each pick graded." :
    "Every game the site made picks on, newest first. Each card is one game: its record, and how every pick on it graded.");
  if (!days.length){ box.append(el("p", {class:"empty", style:"margin:0", text:"No games in this window yet."})); return box; }
  const wrap = el("div", {});
  const draw = () => {
    wrap.innerHTML = "";
    // upcoming days don't use up the room: show through the gameDays-th day that has results
    let shown = 0, cut = days.length;
    for (let i = 0; i < days.length; i++) if (byDay[days[i]].some(g => g.picks.some(x => x.res)) && ++shown === gameDays){ cut = i + 1; break; }
    days.slice(0, cut).forEach(d => {
      const gs = byDay[d].sort((a, b) => b.picks.length - a.picks.length || summarize(b.picks).w - summarize(a.picks).w);
      const s = summarize(gs.flatMap(g => g.picks));
      const date = new Date(d + "T12:00:00").toLocaleDateString(undefined, {weekday:"short", month:"short", day:"numeric"});
      wrap.append(el("h3", {class:"g-day"}, el("span", {text:date}),
        el("small", {text:`${gs.length} game${gs.length > 1 ? "s" : ""}${s.n ? `, ${s.w}-${s.l}${s.push ? "-" + s.push : ""}, ${signed(s.units)}u` : s.pending ? ", not graded yet" : ""}`})),
        el("div", {class:"an-games"}, ...gs.map(g => gameCard(g, full, sp === "all"))));
    });
    if (days.length > cut) wrap.append(el("button", {class:"btn g-more", text:`Show earlier days (${days.length - cut} more)`,
      onclick: () => { gameDays += 7; draw(); }}));
  };
  draw();
  return box.append(wrap), box;
}

/* ---------- all sports ---------- */
function overview(){
  const app = $("app");
  const mine = myBetsTeaser(); if (mine) app.append(mine);
  app.append(trackRecord("all"));
  const rows = SPORTS.slice(1).map(([sp]) => {
    const s = summarize(picksFor(sp).filter(x => inWindow(x.date)));
    const m = (A.models || {})[sp], c = (A.college || {})[sp];
    let model = "–";
    if (m && m.trained && m.formula) model = `${signed((1 - m.trained.log_loss / m.formula.log_loss) * 100, 1)}% vs formula`;
    else if (c && c.backtest && c.backtest.winner != null) model = `winners ${pct(c.backtest.winner)}${c.backtest.ats ? `, ATS ${pct(c.backtest.ats.pct)}` : ""}`;
    const status = m ? (m.used ? "Model live" : "Formula") : c ? "Game lines" : "No data yet";
    return [sportBtn(sp), s.n ? `${s.w}-${s.l}` : "–", pct1(s.rate), pct(s.exp), s.n ? `${signed(s.units)}u` : "–", String(s.pending), model, status];
  });
  app.append(panel("By sport", "Each sport's record in this window, next to how its model did on games it never trained on. Tap a sport for its full breakdown.",
    table(["Sport", "Record", "Hit rate", "Expected", "Profit", "Open", "Model test", "Picks from"], rows)));
  // where the models are sharpest: held-out hit rate on their most confident picks
  const sharp = PROP_SPORTS.map(sp => {
    const m = (A.models || {})[sp]; if (!m || !m.picks || !m.picks.length) return null;
    const top = m.picks.filter(b => b[0] >= 0.6), n = top.reduce((s, b) => s + b[2], 0);
    if (!n) return null;
    return {sp, n, rate: top.reduce((s, b) => s + b[2] * b[4], 0) / n};
  }).filter(Boolean).sort((a, b) => b.rate - a.rate);
  if (sharp.length) app.append(panel("Where the models are sharpest", "On held-out games, how often each sport's model was right when it gave a side 60% or better.",
    el("div", {class:"an-bars"}, ...sharp.map(r => bullet(NAME[r.sp], r.rate, BREAK_EVEN, `${pct1(r.rate)} of ${r.n.toLocaleString()}`, "Tick: 52.4%, break-even at -110")))));
  if ((A.market || {}).all) app.append(booksCard("all"));
  app.append(gamesPanel("all"));
}
/* ---------- one sport ---------- */
function modelCard(sp){
  const m = (A.models || {})[sp];
  if (!m) return panel("Model report card", "This sport's model hasn't been trained yet. Its report card shows up after the next daily update.");
  const t = m.trained || {}, f = m.formula || {};
  const gain = t.log_loss && f.log_loss ? 1 - t.log_loss / f.log_loss : null;
  const box = panel("Model report card", `Trained on ${m.games ? m.games.toLocaleString() + " past games" : "past games"} and tested on ${m.n ? m.n.toLocaleString() + " props" : "props"} from games it never saw${m.test_from ? ` (from ${fmtDate(m.test_from)})` : ""}. ${m.used ? "It beat the hand-tuned formula, so it's the one pricing props today." : "It didn't beat the hand-tuned formula this time, so the Props page uses the formula."} Updated ${ago(m.updated)}.`);
  const top60 = (m.picks || []).filter(b => b[0] >= 0.6), n60 = top60.reduce((s, b) => s + b[2], 0);
  box.append(el("div", {class:"tiles"},
    tile("vs the formula", gain == null ? "–" : `${signed(gain * 100, 1)}%`, "less prediction error (log loss)", gain == null ? "" : gain > 0 ? "good" : "bad"),
    tile("Ranking skill", t.auc ? t.auc.toFixed(3) : "–", "AUC: 0.5 is a coin flip, 1 is perfect"),
    tile("Sure picks hit", n60 ? pct1(top60.reduce((s, b) => s + b[2] * b[4], 0) / n60) : "–", n60 ? `${n60.toLocaleString()} test picks at 60%+` : "", n60 ? "good" : ""),
    tile("Overs that hit", pct(m.over_rate), "of test props at the default line")));
  if (m.picks && m.picks.length) box.append(el("h3", {text:"Test picks by confidence"}),
    el("p", {class:"sub", text:"Taking the side the model favored on every test prop. The bar is how often it hit; the tick is what the model said."}),
    el("div", {class:"an-bars"}, ...m.picks.map(b => bullet(b[1] >= 1 ? "70%+" : `${Math.round(b[0] * 100)}-${Math.round(b[1] * 100)}%`, b[4], b[3], `${pct1(b[4])} of ${b[2].toLocaleString()}`, `Model said ${pct1(b[3])}`))));
  if (m.calibration && m.calibration.length) box.append(el("h3", {text:"Are its chances honest?"}),
    el("p", {class:"sub", text:"Test props grouped by the model's chance of the over. When it says 30%, the over should hit about 30% of the time: the bar is what happened, the tick is what it said."}),
    el("div", {class:"an-bars"}, ...m.calibration.map(b => bullet(`${Math.round(b[0] * 100)}-${Math.round(b[1] * 100)}%`, b[4], b[3], pct(b[4]), `${b[2].toLocaleString()} props, model said ${pct1(b[3])}`))));
  if (m.importance && m.importance.length){
    const mx = m.importance[0][1];
    box.append(el("h3", {text:"What moves its chances most"}),
      el("div", {class:"an-bars"}, ...m.importance.slice(0, 7).map(([g, v]) => bullet(g, v / mx, null, pct(v)))));
  }
  const bs = Object.entries(m.by_stat || {}).map(([k, v]) => ({k, n:v.n, gain: 1 - v.trained / v.formula}))
    .sort((a, b) => b.gain - a.gain);
  if (bs.length) box.append(el("h3", {text:"Best and worst props for the model"}),
    table(["Prop", "Test props", "vs the formula"], bs.map(r => [(LABEL[sp] || {})[r.k] || r.k, r.n.toLocaleString(), `${signed(r.gain * 100, 1)}%`])));
  if (m.note) box.append(el("p", {class:"why", text:m.note}));
  return box;
}
function collegeCard(sp){
  const c = (A.college || {})[sp];
  if (!c) return panel("Model report card", "The college game model hasn't run yet. Its backtest shows up after the next daily update.");
  const bt = c.backtest || {}, M = c.model || {};
  const box = panel("Model report card", `Team ratings fit on game margins and points, tested week by week on ${bt.season || "last season"}${bt.games ? ` (${bt.games.toLocaleString()} games)` : ""}, using only games played before each week. ${c.season} so far: ${(c.games_this_season || 0).toLocaleString()} games. Updated ${ago(c.updated)}.`);
  box.append(el("div", {class:"tiles"},
    tile("Winners", pct1(bt.winner), "picked straight up", bt.winner >= 0.7 ? "good" : ""),
    tile("Against the spread", bt.ats ? pct1(bt.ats.pct) : "–", bt.ats ? `${(bt.ats.n || 0).toLocaleString()} games, 52.4% breaks even` : "no past lines to test", bt.ats ? rateClass(bt.ats.pct, 99) : ""),
    tile("Totals", bt.ou ? pct1(bt.ou.pct) : "–", bt.ou ? `${(bt.ou.n || 0).toLocaleString()} games` : "no past totals to test", bt.ou ? rateClass(bt.ou.pct, 99) : ""),
    tile("Typical miss", bt.mae != null ? `${Number(bt.mae).toFixed(1)} pts` : "–", "on the final margin"),
    tile("Home edge", M.hfa != null ? `${M.hfa} pts` : "–", M.k != null ? `trusts the model ${Math.round(M.k * 100)}% vs the book` : "")));
  if (c.top && c.top.length) box.append(el("h3", {text:"Top rated teams"}),
    table(["Rank", "Team", "Rating"], c.top.map(t => [`#${t[3]}`, t[1], t[2] != null ? signed(t[2]) : "–"])),
    el("p", {class:"why", text:"Rating: points better than an average team on a neutral field."}));
  return box;
}
// picks made at a sportsbook's posted line: how the model, the books' no-vig chance and their blend scored once graded
function booksCard(sp){
  const m = (A.market || {})[sp];
  const box = panel("Model vs the books", "Props the books post are picked at their consensus line, and each pick's chance blends the trained model with the books' no-vig chance (PrizePicks, Underdog and Pick6 lines are shown too, but their prices aren't real odds, so they don't count here). Lower log loss is better.");
  if (!m || !m.n){ box.append(el("p", {class:"empty", style:"margin:0", text:"No graded picks at posted lines yet. This fills in once picks made at the books' lines have been played."})); return box; }
  const gain = (a, b) => `${signed((1 - a / b) * 100, 1)}%`;
  box.append(el("div", {class:"tiles"},
    tile("Graded picks", m.n.toLocaleString(), "made at a book's line"),
    tile("Blend vs model alone", gain(m.blend, m.model), "less prediction error", m.blend < m.model ? "good" : "bad"),
    tile("Blend vs books alone", gain(m.blend, m.market), "less prediction error", m.blend < m.market ? "good" : ""),
    tile("Model's weight", `${Math.round(m.w * 100)}%`, m.n >= 60 ? "tuned on these picks, books get the rest" : "picks use 40% until 60 are graded")),
    table(["", "Log loss", "Right side"], [["Model alone", m.model.toFixed(3), pct1(m.hit_model)], ["Books alone", m.market.toFixed(3), pct1(m.hit_market)], ["Blend", m.blend.toFixed(3), "–"]]));
  return box;
}
async function marketCard(sp){
  const box = panel("Trade market", "Where the trained model and trade values disagree most: buys are players the model ranks above their trade value at their position, sells the other way.");
  let sig, pool;
  try { [sig, pool] = await Promise.all([getJSON("data/signals.json"), TS.loadSport(sp)]); } catch(e){ box.append(el("p", {class:"empty", text:"Trade data isn't available right now."})); return box; }
  const S = (sig.sports || {})[sp];
  if (!S){ box.append(el("p", {class:"empty", style:"margin:0", text:"No model projections for this sport today (it's out of season, or the model kept the formula)."})); return box; }
  const rows = Object.entries(S.players).map(([id, v]) => ({p: pool.byId.get(id), v})).filter(r => r.p && !TS.HURT.has(r.p.inj) && !["DEF","K"].includes(r.p.pos));
  const buys = rows.filter(r => r.v[5] >= 0.4).sort((a, b) => b.v[5] - a.v[5]), sells = rows.filter(r => r.v[5] <= -0.4).sort((a, b) => a.v[5] - b.v[5]);
  box.append(el("div", {class:"tiles"},
    tile("Players projected", rows.length.toLocaleString(), S.label),
    tile("Buy signals", String(buys.length), "model likes them more", "good"),
    tile("Sell signals", String(sells.length), "model likes them less", "bad")));
  const line = r => [`${r.p.name}`, `${r.p.pos} ${r.p.team || ""}`.trim(), `#${r.v[2]} by model`, `#${r.v[3]} by value`, r.v[0] != null ? r.v[0].toFixed(1) : "–"];
  const head = ["Player", "Pos", "Model rank", "Value rank", "Next game"];
  if (buys.length) box.append(el("h3", {text:"Top buys"}), table(head, buys.slice(0, 6).map(line)));
  if (sells.length) box.append(el("h3", {text:"Top sells"}), table(head, sells.slice(0, 6).map(line)));
  box.append(el("p", {class:"why", text:`Ranks are within each position. Next game is the model's projected ${S.label}. Updated ${ago(S.updated || sig.updated)}.`}));
  return box;
}
async function sportView(sp){
  const app = $("app");
  app.append(trackRecord(sp));
  const list = picksFor(sp).filter(x => inWindow(x.date));
  const t = byType(list, sp);
  if (t) app.append(panel(COLLEGE.includes(sp) ? "By bet type" : "By prop", "Which kinds of picks have paid off in this window.", t));
  app.append(gamesPanel(sp));
  app.append(COLLEGE.includes(sp) ? collegeCard(sp) : modelCard(sp));
  if (["nfl","nba","nhl","mlb"].includes(sp)) app.append(booksCard(sp));
  if (FANTASY.includes(sp)){ const box = await marketCard(sp); if (sport === sp) app.append(box); }
}

/* ---------- My bets: your own bet history, from your apps' history files, screenshots, the Props tracker, or by hand ---------- */
// Sportsbooks have no public way for another site to log in to your account, so nothing here signs in anywhere:
// you bring the history in, it stays in this browser (assets/bets.js), and it's graded against the site's picks where they overlap.
const MB_WINDOWS = [["7","Last 7 days"],["30","Last 30 days"],["90","Last 90 days"],["all","All time"]];
const RES_LABEL = {won:"Won", lost:"Lost", push:"Push", void:"Void", cashout:"Cashed out", open:"Open"};
let mb = {win: store.get("tradescale:mybets-window") || "all", app: "", res: "", show: 25, how: "shots", pending: [], busy: "", msg: "", fileApp: "", wipe: false};
const money2 = v => v == null || isNaN(v) ? "–" : (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2);
const moneyS = v => v == null || isNaN(v) ? "–" : (v > 0 ? "+$" : v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2);
const amerS = a => a == null ? "–" : a > 0 ? "+" + a : "−" + Math.abs(a);
const appLabel = k => k ? APPLINK.name(k) : "No app";
const mbInWindow = b => {
  if (mb.win === "all") return true;
  const cut = new Date(); cut.setDate(cut.getDate() - Number(mb.win));
  return b.date >= cut.toISOString().slice(0, 10);
};
const APP_KEYS = ["fanduel","draftkings","betmgm","williamhill_us","espnbet","fanatics","betrivers","hardrockbet","bovada","betonlineag","fliff","prizepicks","underdog","pick6","sleeper","betr_us_dfs"];
function appSelect(value, onChange, blank = "Which app?"){
  const keys = [...APP_KEYS, ...(value && !APP_KEYS.includes(value) ? [value] : [])];
  const sel = el("select", {"aria-label":"Betting app"}, el("option", {value:"", text:blank}),
    ...keys.map(k => el("option", {value:k, text:appLabel(k), selected: k === value ? "" : false})));
  sel.onchange = () => onChange(sel.value || null);
  return sel;
}

// leg results: what the bet says, else what the site's graded picks say about the same player, prop and day
let pickIdx = null;
function sitePicks(){
  if (pickIdx) return pickIdx;
  pickIdx = new Map();
  (A.picks || []).map(P).filter(x => x.kind !== "ml" && x.kind !== "spread" && x.kind !== "total" && x.actual != null).forEach(x => {
    const k = `${x.sport}|${BETLOG_norm(x.name)}|${x.key}`;
    (pickIdx.get(k) || pickIdx.set(k, []).get(k)).push(x);
  });
  return pickIdx;
}
const BETLOG_norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
const dayDiff = (a, b) => Math.abs(Date.parse(a + "T12:00:00") - Date.parse(b + "T12:00:00")) / 864e5;
// the site's pick on this leg's player and prop within a day of the bet, or null
function siteMatch(leg, date){
  if (!leg.name || !leg.key || !leg.sport) return null;
  const xs = sitePicks().get(`${leg.sport}|${BETLOG_norm(leg.name)}|${leg.key}`);
  return xs ? xs.find(x => dayDiff(x.date, date) <= 1) || null : null;
}
function legResult(leg, b){
  if (leg.res) return leg.res;
  if (b.result === "won") return "W";
  if (b.result === "lost" && b.n === 1) return "L";
  const x = siteMatch(leg, b.date);
  if (x && leg.line != null){
    if (x.actual === leg.line) return "P";
    return (leg.side === "under" ? x.actual < leg.line : x.actual > leg.line) ? "W" : "L";
  }
  return null;
}
// a bet "follows the site" when every leg the reader could place is a side the site picked that day
function followsSite(b){
  const placed = b.legs.filter(l => l.name && l.key);
  return placed.length > 0 && placed.length === b.legs.length && placed.every(l => { const x = siteMatch(l, b.date); return x && x.side === (l.side || "over"); });
}

// screenshot reading: the slip reader's player index (pro leagues) and college teams, loaded the first time
let mbIdx = null;
async function betIndex(){
  if (mbIdx) return mbIdx;
  const pro = ["nfl","nba","nhl","mlb","ufc","soc","cri"], all = [], active = {};
  await Promise.all([
    ...pro.map(async sp => { try { const d = await getJSON(`data/props/${sp}/index.json`); d.players.forEach(r => all.push({sport: sp, pid: r[0], name: r[1], team: r[2], grp: sp === "nba" ? null : r[3]})); } catch(e){} }),
    ...["cfb","cbb"].map(async sp => { try { const d = await getJSON(`data/props/${sp}/games.json`); SLIP.setTeams(sp, d.teams); active[sp] = new Set((d.games || []).flatMap(g => [g.home, g.away])); } catch(e){} })]);
  const rank = sp => pro.indexOf(sp);
  all.sort((a, b) => rank(a.sport) - rank(b.sport));
  mbIdx = SLIP.buildIndex(all);
  mbIdx.opts = {active: tm => active[tm.sport] ? active[tm.sport].has(tm.abbr) : undefined};
  return mbIdx;
}
const OCR_SRC = window.TS_OCR_SRC || "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
const loadScript = src => new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error("load")); document.head.append(sc); });
async function prepImage(file){
  const img = await createImageBitmap(file);
  const scale = img.width < 1100 ? 2 : 1;
  const c = document.createElement("canvas"); c.width = img.width * scale; c.height = img.height * scale;
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  let sum = 0; for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  const dark = sum / (px.length / 4) < 128;
  for (let i = 0; i < px.length; i += 4){
    let y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    if (dark) y = 255 - y;
    y = y < 150 ? Math.max(0, y - 40) : Math.min(255, y + 40);
    px[i] = px[i + 1] = px[i + 2] = y;
  }
  g.putImageData(d, 0, 0);
  return c;
}
async function readShots(files){
  files = [...files].filter(f => /^image\//.test(f.type));
  if (!files.length) return;
  try {
    mb.busy = "Loading the text reader (first time only)..."; mb.msg = ""; drawImport();
    if (!window.Tesseract) await loadScript(OCR_SRC);
    const idx = await betIndex();
    const worker = await Tesseract.createWorker("eng", 1, window.TS_OCR_OPTS || {});
    let n = 0;
    for (const f of files){
      mb.busy = `Reading screenshot ${++n} of ${files.length}...`; drawImport();
      try {
        const {data} = await worker.recognize(await prepImage(f));
        const b = BETLOG.parseSettled(data.text, idx, {app: mb.fileApp || null});
        if (b.legs.length || b.stake != null) mb.pending.push(b);
        else mb.msg = `Couldn't find a bet in ${f.name}. Try a tighter screenshot of one settled bet.`;
      } catch(e){ mb.msg = `Couldn't read ${f.name}.`; }
    }
    await worker.terminate();
  } catch(e){ mb.msg = "Couldn't load the text reader. Check your connection, or paste the bet's text instead."; }
  mb.busy = ""; drawImport();
}
async function readFile(file){
  if (!file) return;
  if (/^image\//.test(file.type)) return readShots([file]);
  mb.busy = "Reading the file..."; mb.msg = ""; drawImport();
  try {
    const text = await file.text();
    const r = BETLOG.parseCSV(text, {app: mb.fileApp || null});
    if (!r.bets.length) mb.msg = "Couldn't find bets in that file. It needs a header row naming its columns (like Date, Description, Odds, Stake, Payout, Status). Excel files: save as CSV first.";
    else {
      mb.pending.push(...r.bets);
      mb.msg = `Found ${r.bets.length} bet${r.bets.length === 1 ? "" : "s"}${r.skipped ? ` (skipped ${r.skipped} row${r.skipped === 1 ? "" : "s"} with no stake or description)` : ""}${r.mode === "statement" ? ". This is an account statement (money in and out), so bets are matched by bet ID: a wager with no payout after 3 days counts as lost" : ""}. Check them below, then save.`;
    }
  } catch(e){ mb.msg = "Couldn't read that file."; }
  mb.busy = ""; drawImport();
}
async function readPaste(text){
  if (!text.trim()) return;
  const r = BETLOG.parseCSV(text, {app: mb.fileApp || null});
  if (r.bets.length && Object.keys(r.cols).filter(k => k !== "desc" && r.cols[k] != null).length >= 2){ mb.pending.push(...r.bets); mb.msg = `Found ${r.bets.length} bets. Check them below, then save.`; drawImport(); return; }
  mb.busy = "Reading the bet..."; drawImport();
  const idx = await betIndex();
  const b = BETLOG.parseSettled(text, idx, {app: mb.fileApp || null, src: "paste"});
  mb.busy = "";
  if (b.legs.length || b.stake != null){ mb.pending.push(b); mb.msg = ""; }
  else mb.msg = "Couldn't find a bet in that text.";
  drawImport();
}

/* the import panel: four ways in, then a review list you can fix before saving */
function importPanel(){
  const box = el("section", {class:"panel", id:"mb-import"});
  box.append(el("h2", {text:"Add your bets"}),
    el("p", {class:"sub", text:"FanDuel, DraftKings and the other apps don't let outside sites sign in to your account or read your bets, so nothing here asks for a password. Bring your history in one of these ways instead. It stays in this browser."}));
  const host = el("div", {id:"mb-import-body"});
  box.append(host);
  setTimeout(drawImport, 0);
  return box;
}
function drawImport(){
  const host = $("mb-import-body"); if (!host) return;
  host.innerHTML = "";
  const tabs = [["shots","Screenshots"],["file","History file"],["paste","Paste text"],["hand","Type it in"]];
  host.append(el("div", {class:"bar-row", style:"justify-content:space-between;flex-wrap:wrap;gap:8px"},
    seg(tabs, mb.how, h => { mb.how = h; mb.msg = ""; drawImport(); }),
    el("label", {class:"field mb-app"}, el("span", {text:"From app"}), appSelect(mb.fileApp, v => { mb.fileApp = v || ""; }, "Read it from the bet"))));
  const how = el("div", {class:"mb-how"});
  if (mb.how === "shots"){
    const input = el("input", {type:"file", accept:"image/*", multiple:"", "aria-label":"Screenshots of settled bets"});
    input.onchange = () => readShots(input.files);
    const drop = el("label", {class:"drop"}, input, el("strong", {text:"Upload screenshots of settled bets"}),
      el("small", {text:"One bet per screenshot, from the app's Settled or My Bets tab. Add as many as you like. They're read on your device; the images never leave it."}));
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); readShots(e.dataTransfer.files); };
    how.append(drop);
  } else if (mb.how === "file"){
    const input = el("input", {type:"file", accept:".csv,.tsv,.txt,text/csv,text/plain", "aria-label":"Bet history file"});
    input.onchange = () => readFile(input.files[0]);
    how.append(el("label", {class:"drop"}, input, el("strong", {text:"Upload a bet history file (CSV)"}),
        el("small", {text:"Any CSV with a header row works: your app's downloaded history or account statement, a bet tracker's export, a spreadsheet you keep, or a My bets export from another device."})),
      el("details", {class:"mb-help"}, el("summary", {text:"Where to get your history"}),
        el("ul", {},
          el("li", {text:"Most sportsbooks have a history or account statement page under Account (often called Activity, Transaction History or Bet History) where you can download or email yourself a CSV. Menus differ by app and state."}),
          el("li", {text:"If your app has no download, screenshot your settled bets instead, or use a bet-tracking app that can export a CSV."}),
          el("li", {text:"Excel or Numbers files: save as CSV first."}))));
  } else if (mb.how === "paste"){
    const ta = el("textarea", {rows:"6", placeholder:"Paste one settled bet (copied from the app or a confirmation email), or rows from a spreadsheet with a header row.", "aria-label":"Bet text"});
    how.append(el("label", {class:"field"}, ta), el("div", {class:"actions", style:"justify-content:flex-start"}, el("button", {class:"btn primary", text:"Read it", onclick: () => readPaste(ta.value)})));
  } else how.append(handForm());
  host.append(how);
  if (mb.busy) host.append(el("p", {class:"status", text:mb.busy}));
  if (mb.msg) host.append(el("p", {class:"sub", text:mb.msg}));
  if (mb.pending.length) host.append(reviewList());
}
function handForm(){
  const f = {app: mb.fileApp || null, date: BETLOG.today(), desc: "", n: 1, odds: "", stake: "", payout: "", result: "won", bonus: false};
  const inp = (label, key, attrs = {}) => el("label", {class:"field"}, el("span", {text:label}),
    el("input", {...attrs, value: f[key] ?? "", oninput: e => { f[key] = e.target.value; }}));
  const res = el("select", {"aria-label":"Result"}, ...BETLOG.RESULTS.map(r => el("option", {value:r, text:RES_LABEL[r], selected: r === f.result ? "" : false})));
  res.onchange = () => { f.result = res.value; };
  return el("div", {class:"mb-form"},
    el("label", {class:"field"}, el("span", {text:"App"}), appSelect(f.app, v => { f.app = v; })),
    inp("Date", "date", {type:"date"}),
    el("label", {class:"field mb-wide"}, el("span", {text:"Bet (one leg a line for a parlay)"}),
      el("textarea", {rows:"2", placeholder:"LeBron James over 25.5 points", oninput: e => { f.desc = e.target.value; }})),
    inp("Odds", "odds", {inputmode:"text", placeholder:"-110"}),
    inp("Stake $", "stake", {type:"number", inputmode:"decimal", step:"any", placeholder:"10"}),
    el("label", {class:"field"}, el("span", {text:"Result"}), res),
    inp("Paid back $ (optional)", "payout", {type:"number", inputmode:"decimal", step:"any", placeholder:"auto from odds"}),
    el("div", {class:"actions", style:"justify-content:flex-start;align-self:end"}, el("button", {class:"btn primary", text:"Add bet", onclick: () => {
      const legs = f.desc.split(/\n+/).map(s => s.trim()).filter(Boolean);
      if (!legs.length || f.stake === ""){ mb.msg = "Add the bet and the stake."; drawImport(); return; }
      const r = BETLOG.add([{app: f.app, date: f.date, legs: legs.map(text => ({text})), n: legs.length, odds: BETLOG.oddsOf(f.odds), stake: Number(f.stake),
        payout: f.payout === "" ? null : Number(f.payout), result: f.result, src: "manual"}]);
      mb.msg = r.added ? "Added." : "That bet is already saved."; render();
    }})));
}
function reviewList(){
  const box = el("div", {class:"mb-review"});
  box.append(el("h3", {text:`Check ${mb.pending.length} bet${mb.pending.length === 1 ? "" : "s"} before saving`}),
    el("p", {class:"sub", text:"Fix anything the reader got wrong. The result, stake and what it paid back are what your record and profit come from."}));
  const shown = mb.pending.slice(0, 30);
  const ul = el("ul", {class:"mb-list"});
  shown.forEach((b, i) => {
    const num = (key, label, step = "any") => el("label", {class:"cash-f"}, el("span", {text:label}),
      el("input", {type:"number", inputmode:"decimal", step, value: b[key] ?? "", "aria-label":label, oninput: e => { b[key] = e.target.value === "" ? null : Number(e.target.value); }}));
    const res = el("select", {"aria-label":"Result"}, ...BETLOG.RESULTS.map(r => el("option", {value:r, text:RES_LABEL[r], selected: r === b.result ? "" : false})));
    res.onchange = () => { b.result = res.value; };
    const odds = el("label", {class:"cash-f"}, el("span", {text:"Odds"}), el("input", {value: b.odds != null ? amerS(b.odds).replace("−", "-") : "", "aria-label":"Odds", oninput: e => { b.odds = BETLOG.oddsOf(e.target.value); }}));
    const date = el("label", {class:"cash-f"}, el("span", {text:"Date"}), el("input", {type:"date", value:b.date, "aria-label":"Date", oninput: e => { b.date = e.target.value; }}));
    ul.append(el("li", {class:"mb-row"},
      el("div", {class:"mb-main"},
        el("strong", {text: b.n > 1 ? `${b.n}-leg parlay` : "Single"}), " ", el("small", {text: b.legs.map(l => l.text || l.name).join(" · ") || b.desc || "No legs read"})),
      el("div", {class:"cash-in"}, el("label", {class:"cash-f"}, el("span", {text:"App"}), appSelect(b.app, v => { b.app = v; })), date, odds,
        num("stake", "Stake $"), el("label", {class:"cash-f"}, el("span", {text:"Result"}), res), num("payout", "Paid back $")),
      el("button", {class:"x", text:"×", "aria-label":"Drop this bet", onclick: () => { mb.pending.splice(i, 1); drawImport(); }})));
  });
  box.append(ul);
  if (mb.pending.length > shown.length) box.append(el("p", {class:"sub", text:`And ${mb.pending.length - shown.length} more, saved as read.`}));
  box.append(el("div", {class:"actions", style:"justify-content:flex-start"},
    el("button", {class:"btn primary", text:`Save ${mb.pending.length} bet${mb.pending.length === 1 ? "" : "s"}`, onclick: () => {
      const r = BETLOG.add(mb.pending.map(b => ({...b, app: b.app || mb.fileApp || null})));
      mb.pending = [];
      mb.msg = `Saved ${r.added} new bet${r.added === 1 ? "" : "s"}${r.updated ? `, settled ${r.updated} that were open` : ""}${r.dup ? `, skipped ${r.dup} already saved` : ""}.`;
      render();
    }}),
    el("button", {class:"btn", text:"Discard", onclick: () => { mb.pending = []; mb.msg = ""; drawImport(); }})));
  return box;
}

/* the record: tiles, running profit, by app / sport / bet size, legs, and the list */
function myBets(){
  const app = $("app");
  const all = BETLOG.list().sort((a, b) => b.date.localeCompare(a.date) || b.added.localeCompare(a.added));
  const apps = [...new Set(all.map(b => b.app || ""))];
  const list = all.filter(b => mbInWindow(b) && (!mb.app || (b.app || "") === mb.app));
  const s = BETLOG.summary(list);
  const box = panel("My bets", null);
  box.append(el("div", {class:"bar-row", style:"justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px"},
    el("p", {class:"sub", style:"margin:0", text:"Every bet you've brought in from your apps, plus tracked bets from the Props page once they settle (when they have a stake)."}),
    el("div", {class:"bar-row"},
      apps.length > 1 ? (() => { const sel = el("select", {class:"inline", "aria-label":"Filter by app"}, el("option", {value:"", text:"All apps"}),
        ...apps.map(k => el("option", {value:k, text:appLabel(k || null), selected: k === mb.app ? "" : false}))); sel.onchange = () => { mb.app = sel.value; render(); }; return sel; })() : null,
      seg(MB_WINDOWS, mb.win, w => { mb.win = w; store.set("tradescale:mybets-window", w); render(); }))));
  if (!all.length){
    box.append(el("p", {class:"empty", text:"No bets yet. Add some below: screenshots of settled bets, your app's history file, pasted text, or one by hand."}));
    app.append(box, importPanel());
    return;
  }
  const bk = s.exp != null ? ` (odds implied ${pct(s.exp)})` : "";
  box.append(el("div", {class:"tiles"},
    tile("Record", s.settled ? `${s.w}-${s.l}${s.push ? "-" + s.push : ""}` : "–", s.settled ? `${s.settled} settled${s.cash ? `, ${s.cash} cashed out` : ""}` : "nothing settled yet"),
    tile("Profit", moneyS(s.profit), s.staked ? `on ${money2(s.staked)} staked` : "add stakes to see profit", s.settled >= 5 ? (s.profit >= 0 ? "good" : "bad") : ""),
    tile("ROI", s.roi != null ? `${signed(s.roi * 100, 1)}%` : "–", "profit per dollar staked", s.roi != null && s.settled >= 5 ? (s.roi >= 0 ? "good" : "bad") : ""),
    tile("Win rate", pct1(s.rate), s.rate != null ? `won and lost bets${bk}` : ""),
    tile("Open", String(s.open), s.open ? `${money2(s.openStake)} riding` : "no open bets")));
  const chart = lineChart(BETLOG.byDay(list), v => moneyS(v), v => (v < 0 ? "−$" : "$") + Math.abs(Math.round(v)), (n, run) => `Running profit, ${moneyS(run)} after ${n} days`);
  if (chart) box.append(el("h3", {text:"Running profit"}), chart);
  app.append(box);
  // where it's coming from
  const rows = gs => gs.map(g => [g.label, `${g.w}-${g.l}${g.push ? "-" + g.push : ""}`, pct1(g.rate), money2(g.staked), moneyS(g.profit), g.roi != null ? `${signed(g.roi * 100, 1)}%` : "–", String(g.open)]);
  const head = k => [k, "Record", "Win rate", "Staked", "Profit", "ROI", "Open"];
  const byApp = BETLOG.groupBy(list, b => b.app || "").map(g => ({...g, label: appLabel(g.k || null)}));
  const bySize = BETLOG.groupBy(list, b => BETLOG.legsBucket(b.n)).map(g => ({...g, label: g.k}));
  const bySport = BETLOG.groupBy(list, b => b.sport || "").map(g => ({...g, label: g.k ? NAME[g.k] || g.k : "Mixed or unknown"}));
  const parts = el("section", {class:"panel"}, el("h2", {text:"Where you win and lose"}));
  if (byApp.length > 1 || !mb.app) parts.append(el("h3", {text:"By app"}), table(head("App"), rows(byApp)));
  parts.append(el("h3", {text:"Singles and parlays"}), table(head("Bet"), rows(bySize)));
  if (bySport.length > 1 || (bySport[0] && bySport[0].k)) parts.append(el("h3", {text:"By sport"}), table(head("Sport"), rows(bySport)));
  // the site's picks: bets whose every leg was a side the site picked, against the rest
  const follow = list.filter(followsSite), other = list.filter(b => !followsSite(b));
  if (follow.length){
    const f = BETLOG.summary(follow), o = BETLOG.summary(other);
    parts.append(el("h3", {text:"Bets that followed the site's picks"}),
      el("p", {class:"sub", text:"Bets where every leg is a player and side the Props page picked that day (at any line), against all your other bets."}),
      table(["", "Bets", "Record", "Profit", "ROI"], [["Followed the picks", String(follow.length), `${f.w}-${f.l}`, moneyS(f.profit), f.roi != null ? `${signed(f.roi * 100, 1)}%` : "–"],
        ["Everything else", String(other.length), `${o.w}-${o.l}`, moneyS(o.profit), o.roi != null ? `${signed(o.roi * 100, 1)}%` : "–"]]));
  }
  app.append(parts);
  // legs: which kinds of picks hit, from bets that say so (won bets, singles, tracked legs) and the site's own grading
  const legs = list.filter(b => b.result !== "open" || b.legs.some(l => l.res)).flatMap(b => b.legs.map(l => ({l, b, r: legResult(l, b)}))).filter(x => x.r === "W" || x.r === "L");
  if (legs.length >= 3){
    const lab = l => l.key ? `${NAME[l.sport] ? NAME[l.sport] + " " : ""}${((LABEL[l.sport] || {})[l.key]) || l.key}` : l.market ? `${NAME[l.sport] || ""} ${MARKET[l.market] || l.market}`.trim() : null;
    const g = {};
    legs.forEach(x => { const k = lab(x.l); if (!k) return; (g[k] = g[k] || []).push(x); });
    const rws = Object.entries(g).map(([k, xs]) => ({k, n: xs.length, w: xs.filter(x => x.r === "W").length, o: xs.filter(x => (x.l.side || "over") === "over")}))
      .sort((a, b) => b.n - a.n).slice(0, 12);
    if (rws.length) app.append(panel("Which picks hit", "Legs graded from your bets (every leg of a won parlay hit; a lost single missed) and, for parlays that lost, from the box scores the site grades its own picks with. Legs the reader couldn't place aren't counted.",
      el("div", {class:"an-bars"}, ...rws.map(r => bullet(r.k, r.w / r.n, BREAK_EVEN, `${r.w} of ${r.n} hit`, "Tick: 52.4%, what a -110 leg needs")))));
  }
  app.append(betList(list));
  app.append(importPanel());
}
function betList(list){
  const box = panel("Your bets", null);
  const shown = list.filter(b => !mb.res || b.result === mb.res);
  const resSel = el("select", {class:"inline", "aria-label":"Filter by result"}, el("option", {value:"", text:"Every result"}),
    ...BETLOG.RESULTS.map(r => el("option", {value:r, text:RES_LABEL[r], selected: r === mb.res ? "" : false})));
  resSel.onchange = () => { mb.res = resSel.value; mb.show = 25; render(); };
  box.append(el("div", {class:"bar-row", style:"justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px"},
    el("p", {class:"sub", style:"margin:0", text:`${shown.length} bet${shown.length === 1 ? "" : "s"}, newest first. Change a result here when an open bet settles.`}),
    el("div", {class:"bar-row"}, resSel,
      el("button", {class:"btn small", text:"Export CSV", onclick: () => {
        const blob = new Blob([BETLOG.toCSV(BETLOG.list())], {type:"text/csv"}), a = el("a", {href: URL.createObjectURL(blob), download:`my-bets-${BETLOG.today()}.csv`});
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }}),
      el("button", {class:"btn small", text: mb.wipe ? "Tap again to delete every bet" : "Delete all", onclick: () => {
        if (!mb.wipe){ mb.wipe = true; render(); setTimeout(() => { if (mb.wipe){ mb.wipe = false; render(); } }, 4000); return; }
        mb.wipe = false; BETLOG.clear(); render();
      }}))));
  const ul = el("ul", {class:"mb-list"});
  shown.slice(0, mb.show).forEach(b => {
    const p = BETLOG.profit(b);
    const res = el("select", {"aria-label":"Result"}, ...BETLOG.RESULTS.map(r => el("option", {value:r, text:RES_LABEL[r], selected: r === b.result ? "" : false})));
    res.onchange = () => { BETLOG.update(b.id, {result: res.value, payout: null}); render(); };
    const legsUl = b.legs.length > 1 ? el("ul", {class:"plegs"}, ...b.legs.map(l => {
      const r = legResult(l, b);
      return el("li", {class: r === "W" ? "r-won" : r === "L" ? "r-lost" : ""}, el("span", {class:"ic", text: r === "W" ? "✓" : r === "L" ? "✕" : r === "P" ? "=" : "○"}), el("span", {class:"pl-txt", text:l.text || l.name}));
    })) : null;
    ul.append(el("li", {class:`mb-row res-${b.result}`},
      el("div", {class:"mb-main"},
        el("div", {class:"mb-top"}, el("strong", {text: b.n > 1 ? `${b.n}-leg parlay` : b.legs[0] ? b.legs[0].text || b.legs[0].name : b.desc}),
          el("span", {class:"tag", text: appLabel(b.app)}), b.bonus ? el("span", {class:"tag", text:"Bonus bet"}) : null),
        el("small", {text:`${fmtDate(b.date)}${b.odds != null ? `, ${amerS(b.odds)}` : ""}${b.stake != null ? `, ${money2(b.stake)} staked` : ""}${b.result !== "open" && BETLOG.returned(b) != null ? `, paid back ${money2(BETLOG.returned(b))}` : ""}`}),
        legsUl),
      el("div", {class:"mb-res"}, el("b", {class: p > 0 ? "pos" : p < 0 ? "neg" : "", text: b.result === "open" ? "Open" : moneyS(p)}), res),
      el("button", {class:"x", text:"×", "aria-label":"Delete this bet", onclick: () => { BETLOG.remove(b.id); render(); }})));
  });
  box.append(ul);
  if (shown.length > mb.show) box.append(el("div", {class:"actions", style:"justify-content:flex-start"}, el("button", {class:"btn", text:`Show more (${shown.length - mb.show} left)`, onclick: () => { mb.show += 50; render(); }})));
  box.append(el("p", {class:"why", text:"Saved in this browser only. Use Export CSV to back them up or move them to another device (upload the file there as a History file)."}));
  return box;
}
// a short "your bets" panel on the all-sports overview
function myBetsTeaser(){
  const all = BETLOG.list(); if (!all.length) return null;
  const s = BETLOG.summary(all);
  return panel("My bets", "Your own bets, from your apps' history and the Props tracker.",
    el("div", {class:"tiles"}, tile("Record", s.settled ? `${s.w}-${s.l}` : "–", `${s.settled} settled`), tile("Profit", moneyS(s.profit), s.staked ? `on ${money2(s.staked)}` : "", s.settled >= 5 ? (s.profit >= 0 ? "good" : "bad") : ""),
      tile("ROI", s.roi != null ? `${signed(s.roi * 100, 1)}%` : "–", "per dollar staked"), tile("Open", String(s.open), "")),
    el("div", {class:"actions", style:"justify-content:flex-start"}, el("button", {class:"btn", text:"See all my bets", onclick: () => go("mine")})));
}

/* ---------- boot ---------- */
function renderSports(){
  const nav = $("sports"); nav.innerHTML = "";
  [["mine","My bets"], ...SPORTS].forEach(([id, label]) => nav.append(el("button", {text:label, "data-sport":id, "aria-pressed": String(sport === id), onclick: () => go(id)})));
}
function go(sp){
  sport = sp; gameDays = 3; store.set("tradescale:analytics-sport", sp);
  history.replaceState(null, "", sp === "all" ? location.pathname : `#sp=${sp}`);
  render(); window.scrollTo({top:0, behavior:"smooth"});
}
function render(){
  renderSports();
  $("app").innerHTML = "";
  if (sport === "mine") myBets(); else if (sport === "all") overview(); else sportView(sport);
}
(async () => {
  const h = new URLSearchParams(location.hash.slice(1)).get("sp");
  const known = x => NAME[x] || x === "mine";
  sport = known(h) ? h : (known(store.get("tradescale:analytics-sport")) ? store.get("tradescale:analytics-sport") : "all");
  const w = store.get("tradescale:analytics-window"); if (WINDOWS.some(x => x[0] === w)) win = w;
  try { A = await getJSON("data/analytics.json"); }
  catch(e){ A = {picks:[], parlays:[], models:{}, college:{}}; }
  const n = (A.picks || []).filter(r => r[3] !== "leg").length;
  $("status").textContent = A.updated ? `${n.toLocaleString()} picks tracked since ${fmtDate(A.since)}, updated ${ago(A.updated)}.` : "Analytics start with the next daily update.";
  render();
})();
})();
