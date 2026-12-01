/* Betting apps: names, and where to send you to place a bet in each one.
   Sportsbooks have no public API to link an account or fill a bet slip from another site, so "open in the app" goes to the
   best place each app's own web address can reach: the exact bet when the odds feed carries its link, otherwise the app's
   page for that sport. On a phone these addresses open the installed app (iOS and Android hand them to it), and the bet is
   copied first so you can paste it into the app's search. Used by props.html (open buttons) and analytics.html (My bets). */
const APPLINK = (() => {
  // The Odds API's book keys (the keys the rest of the site uses), with display names
  const NAMES = {fanduel:"FanDuel", draftkings:"DraftKings", betmgm:"BetMGM", williamhill_us:"Caesars", espnbet:"ESPN BET",
    fanatics:"Fanatics", betrivers:"BetRivers", hardrockbet:"Hard Rock Bet", bovada:"Bovada", betonlineag:"BetOnline", fliff:"Fliff",
    prizepicks:"PrizePicks", underdog:"Underdog", pick6:"DK Pick6", sleeper:"Sleeper", betr_us_dfs:"Betr", ballybet:"Bally Bet",
    betparx:"betPARX", espn:"ESPN", other:"Other"};
  // each app's sport pages (site sport keys: nfl nba nhl mlb cfb cbb ufc soc cri); "" is the app's home page
  const PAGES = {
    fanduel: {"": "https://sportsbook.fanduel.com/", nfl:"navigation/nfl", nba:"navigation/nba", nhl:"navigation/nhl", mlb:"navigation/mlb",
      cfb:"navigation/ncaaf", cbb:"navigation/ncaab", ufc:"navigation/ufc", soc:"soccer"},
    draftkings: {"": "https://sportsbook.draftkings.com/", nfl:"leagues/football/nfl", nba:"leagues/basketball/nba", nhl:"leagues/hockey/nhl",
      mlb:"leagues/baseball/mlb", cfb:"leagues/football/ncaaf", cbb:"leagues/basketball/ncaab", ufc:"leagues/mma/ufc", soc:"sports/soccer", cri:"sports/cricket"},
    betmgm: {"": "https://sports.betmgm.com/en/sports", nfl:"/football-11", cfb:"/football-11", nba:"/basketball-7", cbb:"/basketball-7",
      nhl:"/ice-hockey-12", mlb:"/baseball-23", ufc:"/mma-45", soc:"/soccer-4", cri:"/cricket-22"},
    williamhill_us: {"": "https://www.caesars.com/sportsbook-and-casino"},
    espnbet: {"": "https://espnbet.com/"},
    fanatics: {"": "https://sportsbook.fanatics.com/"},
    betrivers: {"": "https://www.betrivers.com/"},
    hardrockbet: {"": "https://www.hardrock.bet/"},
    bovada: {"": "https://www.bovada.lv/sports/", nfl:"football/nfl", nba:"basketball/nba", nhl:"hockey/nhl", mlb:"baseball/mlb",
      cfb:"football/college-football", cbb:"basketball/college-basketball", ufc:"ufc-mma", soc:"soccer", cri:"cricket"},
    betonlineag: {"": "https://www.betonline.ag/sportsbook/", nfl:"football/nfl", nba:"basketball/nba", nhl:"hockey/nhl", mlb:"baseball/mlb",
      cfb:"football/ncaa", cbb:"basketball/ncaa"},
    fliff: {"": "https://www.getfliff.com/"},
    prizepicks: {"": "https://app.prizepicks.com/"},
    underdog: {"": "https://underdogfantasy.com/pick-em/higher-lower"},
    pick6: {"": "https://pick6.draftkings.com/"},
    sleeper: {"": "https://sleeper.com/"},
    betr_us_dfs: {"": "https://www.betr.app/"},
    ballybet: {"": "https://play.ballybet.com/"},
    betparx: {"": "https://www.betparx.com/"},
  };
  const name = (k, feedNames) => (feedNames && feedNames[k]) || NAMES[k] || (k ? String(k).replace(/_/g, " ") : "");
  // the app's page for a sport (its home page when it has no page for that sport), or null for an app we don't know
  function sportPage(app, sp){
    const P = PAGES[app]; if (!P) return null;
    const tail = sp && P[sp];
    return tail ? P[""] + tail : P[""];
  }
  // where "Open in <app>" goes: the feed's own link for the bet when it has one (a book's event or bet-slip link), else the sport page
  function url(app, sp, link){
    if (link && /^https:\/\//i.test(link)) return link;
    return sportPage(app, sp);
  }
  // how far the link goes, for the button's tooltip
  const reach = (app, sp, link) => link && /^https:\/\//i.test(link) ? `Opens this bet in ${name(app)}`
    : PAGES[app] && sp && PAGES[app][sp] ? `Opens ${name(app)} to this sport`
    : `Opens ${name(app)}`;
  return {NAMES, PAGES, name, url, sportPage, reach};
})();
if (typeof module !== "undefined") module.exports = APPLINK;
