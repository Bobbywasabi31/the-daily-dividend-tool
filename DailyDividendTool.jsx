import { useState, useMemo, useCallback } from "react";

const YEAR = new Date().getFullYear();
const MONTH_DAYS = Array.from({length:12},(_,m)=>new Date(YEAR,m+1,0).getDate());
const DOW_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const dkey = d => `${d.getMonth()+1}-${d.getDate()}`;

// ─── Market calendar: weekends and NYSE holidays never pay ────────────────────
function nthWeekday(y, m, dow, n) { // m 0-11; n>0 = nth weekday of the month, n<0 = last
  if (n > 0) { const first = new Date(y, m, 1); return new Date(y, m, 1 + (dow - first.getDay() + 7) % 7 + 7*(n-1)); }
  const last = new Date(y, m+1, 0); return new Date(y, m, last.getDate() - (last.getDay() - dow + 7) % 7);
}
function observed(d) {
  const w = d.getDay();
  return w === 6 ? new Date(d.getFullYear(), d.getMonth(), d.getDate()-1)
       : w === 0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate()+1) : d;
}
function easterSunday(y) {
  const a=y%19, b=Math.floor(y/100), c=y%100, d=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25), g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30, i=Math.floor(c/4), k=c%4, l=(32+2*e+2*i-h-k)%7, m=Math.floor((a+11*h+22*l)/451);
  return new Date(y, Math.floor((h+l-7*m+114)/31)-1, ((h+l-7*m+114)%31)+1);
}
function marketHolidays(y) {
  const e = easterSunday(y);
  return new Set([
    new Date(y,0,1).getDay() === 6 ? null : observed(new Date(y,0,1)), // no make-up day when Jan 1 is a Saturday
    nthWeekday(y,0,1,3), nthWeekday(y,1,1,3),                          // MLK Day, Presidents Day
    new Date(y, e.getMonth(), e.getDate()-2),                          // Good Friday
    nthWeekday(y,4,1,-1), observed(new Date(y,5,19)), observed(new Date(y,6,4)),
    nthWeekday(y,8,1,1), nthWeekday(y,10,4,4), observed(new Date(y,11,25)),
  ].filter(Boolean).map(dkey));
}
const HOLIDAYS = marketHolidays(YEAR);
const isBusinessDay = d => d.getDay() > 0 && d.getDay() < 6 && !HOLIDAYS.has(dkey(d));
const BUSINESS_DAYS = [];
for (let d = new Date(YEAR,0,1); d.getFullYear() === YEAR; d.setDate(d.getDate()+1)) if (isBusinessDay(d)) BUSINESS_DAYS.push(dkey(d));
const BUSINESS_SET = new Set(BUSINESS_DAYS);

// A payment due on a closed day moves to the next business day.
// payDay 30 or 31 means the last business day of the month.
function payDate(m, day) {
  if (day >= 30) { const d = new Date(YEAR, m, 0); while (!isBusinessDay(d)) d.setDate(d.getDate()-1); return dkey(d); }
  const d = new Date(YEAR, m-1, Math.min(day, MONTH_DAYS[m-1]));
  while (!isBusinessDay(d)) d.setDate(d.getDate()+1);
  return d.getFullYear() === YEAR ? dkey(d) : null;
}
function payDatesFor(s) {
  if (!(s.yield > 0)) return [];
  const out = new Set();
  if (s.freq === "weekly") {
    for (let d = new Date(YEAR,0,1); d.getFullYear() === YEAR; d.setDate(d.getDate()+1)) {
      if (d.getDay() !== s.payDow) continue;
      const p = new Date(d); while (!isBusinessDay(p)) p.setDate(p.getDate()+1);
      if (p.getFullYear() === YEAR) out.add(dkey(p));
    }
  } else if (s.payDay) {
    const months = s.freq === "monthly" ? [1,2,3,4,5,6,7,8,9,10,11,12] : (s.payMonths || []);
    months.forEach(m => { const k = payDate(m, s.payDay); if (k) out.add(k); });
  }
  return [...out];
}

// Yields and pay dates are estimates as of 2026-12-14
const STOCKS = [
  // ─── MONTHLY ─────────────────────────────────────────────────────────────
  { ticker:"O",    name:"Realty Income",              freq:"monthly",    yield:5.5,  sector:"REIT",     taxClass:"qualified", payDay:15 },
  { ticker:"MAIN", name:"Main Street Capital",        freq:"monthly",    yield:5.6,  sector:"BDC",      taxClass:"ordinary", payDay:15, note:"Excludes supplementals" },
  { ticker:"STAG", name:"STAG Industrial",            freq:"quarterly",    yield:4.3,  sector:"REIT",     taxClass:"mixed", payMonths:[1,4,7,10], payDay:15, note:"Now pays quarterly" },
  { ticker:"AGNC", name:"AGNC Investment",            freq:"monthly",    yield:17.8, sector:"mREIT",    taxClass:"ordinary", payDay:12 },
  { ticker:"LTC",  name:"LTC Properties",             freq:"monthly",    yield:5.3,  sector:"REIT",     taxClass:"mixed", payDay:31 },
  { ticker:"ADC",  name:"Agree Realty",               freq:"monthly",    yield:4.5,  sector:"REIT",     taxClass:"mixed", payDay:14 },
  { ticker:"PSEC", name:"Prospect Capital",           freq:"monthly",    yield:35.9, sector:"BDC",      taxClass:"ordinary", payDay:21, note:"Price at 52-week low · high risk" },
  { ticker:"EPR",  name:"EPR Properties",             freq:"monthly",    yield:6.2,  sector:"REIT",     taxClass:"mixed", payDay:15 },
  { ticker:"JEPI", name:"JPMorgan Equity Prem ETF",   freq:"monthly",    yield:8.2,  sector:"ETF",      taxClass:"mixed", payDay:3 },
  { ticker:"JEPQ", name:"JPMorgan Nasdaq Eq ETF",     freq:"monthly",    yield:13.0, sector:"ETF",      taxClass:"mixed", payDay:3 },
  { ticker:"QYLD", name:"Global X Nasdaq Covered",    freq:"monthly",    yield:12.8, sector:"ETF",      taxClass:"ordinary", payDay:27 },
  { ticker:"RYLD", name:"Global X Russell 2000",      freq:"monthly",    yield:12.5, sector:"ETF",      taxClass:"ordinary", payDay:27 },
  { ticker:"XYLD", name:"Global X S&P 500 Covered",   freq:"monthly",    yield:10.6, sector:"ETF",      taxClass:"ordinary", payDay:27 },
  { ticker:"SEMB", name:"iShares JPM EM Bond ETF",    freq:"monthly",    yield:5.9,  sector:"Bond ETF", taxClass:"ordinary", payDay:30, note:"London listing · approx. pay date" },
  { ticker:"STHS", name:"PIMCO Short-Term HY Bond",   freq:"monthly",    yield:7.1,  sector:"Bond ETF", taxClass:"ordinary", payDay:30, note:"London listing · approx. pay date" },
  { ticker:"SSHY", name:"PIMCO STHY Corp Bond USD",   freq:"monthly",    yield:7.2,  sector:"Bond ETF", taxClass:"ordinary", payDay:30, note:"London listing · approx. pay date" },
  { ticker:"VUSC", name:"Vanguard USD Corp 1-3yr",    freq:"monthly",    yield:4.3,  sector:"Bond ETF", taxClass:"ordinary", payDay:30, note:"London listing · approx. pay date" },
  { ticker:"VGOV", name:"Vanguard U.K. Gilt",         freq:"monthly",    yield:4.6,  sector:"Bond ETF", taxClass:"ordinary", payDay:30, note:"London listing · approx. pay date" },
  // Gap-fillers
  { ticker:"PDI",  name:"PIMCO Dynamic Income",       freq:"monthly",    yield:19.6, sector:"CEF",      taxClass:"ordinary", payDay:4 },
  { ticker:"PTY",  name:"PIMCO Corp & Income Opp",    freq:"monthly",    yield:14.1,  sector:"CEF",      taxClass:"ordinary", payDay:4 },
  { ticker:"UTF",  name:"Cohen & Steers Infra",       freq:"monthly",    yield:8.0,  sector:"CEF",      taxClass:"mixed", payDay:31 },
  { ticker:"PGP",  name:"PIMCO Global StocksPLUS",    freq:"monthly",    yield:11.0, sector:"CEF",      taxClass:"ordinary", payDay:4 },
  { ticker:"GOOD", name:"Gladstone Commercial",       freq:"monthly",    yield:13.4,  sector:"REIT",     taxClass:"mixed", payDay:31 },
  { ticker:"OXLC", name:"Oxford Lane Capital",        freq:"monthly",    yield:43.1, sector:"CEF",      taxClass:"ordinary", payDay:31, note:"Price down sharply · high risk" },
  { ticker:"GOF",  name:"Guggenheim Strategic Opp",   freq:"monthly",    yield:25.6, sector:"CEF",      taxClass:"mixed", payDay:31 },
  { ticker:"PFN",  name:"PIMCO Income Strategy II",   freq:"monthly",    yield:14.6, sector:"CEF",      taxClass:"ordinary", payDay:4 },
  { ticker:"ARDC", name:"Ares Dynamic Credit",        freq:"monthly",    yield:12.3,  sector:"CEF",      taxClass:"ordinary", payDay:30 },
  { ticker:"SDIV", name:"Global X SuperDividend",     freq:"monthly",    yield:11.3, sector:"ETF",      taxClass:"mixed", payDay:10 },
  { ticker:"HRZN", name:"Horizon Technology Finance", freq:"monthly",    yield:23.2, sector:"BDC",      taxClass:"ordinary", payDay:15, note:"Cut to $0.06 for Jan–Mar 2027" },
  { ticker:"GAIN", name:"Gladstone Investment",       freq:"monthly",    yield:7.2,  sector:"BDC",      taxClass:"ordinary", payDay:31 },
  { ticker:"LAND", name:"Gladstone Land",             freq:"monthly",    yield:8.9,  sector:"REIT",     taxClass:"mixed", payDay:31 },
  { ticker:"GLAD", name:"Gladstone Capital",          freq:"monthly",    yield:10.3,  sector:"BDC",      taxClass:"ordinary", payDay:31 },
  { ticker:"TPVG", name:"TriplePoint Venture Growth", freq:"quarterly",    yield:26.0, sector:"BDC",      taxClass:"ordinary", payMonths:[3,6,9,12], payDay:30, note:"Excludes $0.06 supplemental" },
  { ticker:"AWF",  name:"AllianceBernstein Global HI",freq:"monthly",    yield:8.5,  sector:"CEF",      taxClass:"ordinary", payDay:18 },
  { ticker:"CSWC", name:"Capital Southwest",          freq:"monthly",    yield:9.9,  sector:"BDC",      taxClass:"ordinary", payDay:31, note:"Excludes supplemental" },
  { ticker:"DIV",  name:"Global X SuperDiv US ETF",   freq:"monthly",    yield:7.0,  sector:"ETF",      taxClass:"mixed", payDay:8 },
  { ticker:"DIVO", name:"Amplify CWP Enhanced Div",   freq:"monthly",    yield:6.8,  sector:"ETF",      taxClass:"qualified", payDay:30 },
  { ticker:"ETV",  name:"Eaton Vance Tax-Managed BW", freq:"monthly",    yield:10.2,  sector:"CEF",      taxClass:"mixed", payDay:31 },
  { ticker:"QQQH", name:"NEOS Nasdaq-100 Hedged Inc", freq:"monthly",    yield:9.7,  sector:"ETF",      taxClass:"mixed", payDay:27, note:"Formerly NUSI" },
  { ticker:"KNG",  name:"FT Vest Dividend Aristocrats",freq:"monthly",   yield:8.3,  sector:"ETF",      taxClass:"qualified", payDay:31, note:"Covered calls on Div Aristocrats" },
  // ─── QUARTERLY Jan/Apr/Jul/Oct ────────────────────────────────────────────
  { ticker:"MDT",  name:"Medtronic",                  freq:"quarterly",  yield:3.1,  sector:"Health",   taxClass:"qualified", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"BEN",  name:"Franklin Resources",         freq:"quarterly",  yield:4.1,  sector:"Finance",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:9 },
  { ticker:"ROP",  name:"Roper Technologies",         freq:"quarterly",  yield:0.9,  sector:"Industr",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:19 },
  { ticker:"CNQ",  name:"Canadian Natural Resources", freq:"quarterly",  yield:3.9,  sector:"Energy",   taxClass:"qualified", payMonths:[1,4,7,10], payDay:5 },
  { ticker:"ECL",  name:"Ecolab",                     freq:"quarterly",  yield:1.1,  sector:"Industr",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"ADP",  name:"Automatic Data Processing",  freq:"quarterly",  yield:2.4,  sector:"Tech",     taxClass:"qualified", payMonths:[1,4,7,10], payDay:1 },
  { ticker:"CAH",  name:"Cardinal Health",            freq:"quarterly",  yield:0.8,  sector:"Health",   taxClass:"qualified", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"JPM",  name:"JPMorgan Chase",             freq:"quarterly",  yield:2.2,  sector:"Finance",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:31 },
  { ticker:"BNS",  name:"Bank of Nova Scotia",        freq:"quarterly",  yield:4.0,  sector:"Finance",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:27 },
  { ticker:"CB",   name:"Chubb",                      freq:"quarterly",  yield:1.1,  sector:"Finance",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:5 },
  { ticker:"SYY",  name:"Sysco",                      freq:"quarterly",  yield:2.8,  sector:"Staples",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:29 },
  { ticker:"ITW",  name:"Illinois Tool Works",        freq:"quarterly",  yield:2.5,  sector:"Industr",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"WMT",  name:"Walmart",                    freq:"quarterly",  yield:0.8,  sector:"Staples",  taxClass:"qualified", payMonths:[1,4,5,9], payDay:6 },
  { ticker:"KMB",  name:"Kimberly-Clark",             freq:"quarterly",  yield:4.9,  sector:"Staples",  taxClass:"qualified", payMonths:[1,4,7,10], payDay:5 },
  { ticker:"KO",   name:"Coca-Cola",                  freq:"quarterly",  yield:2.2,  sector:"Staples",  taxClass:"qualified", payMonths:[4,7,10,12], payDay:1 },
  { ticker:"PEP",  name:"PepsiCo",                    freq:"quarterly",  yield:4.4,  sector:"Staples",  taxClass:"qualified", payMonths:[1,3,6,9], payDay:30 },
  { ticker:"WPC",  name:"W.P. Carey",                 freq:"quarterly",  yield:5.8,  sector:"REIT",     taxClass:"mixed", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"NNN",  name:"NNN REIT",                   freq:"quarterly",  yield:6.1,  sector:"REIT",     taxClass:"mixed", payMonths:[2,5,8,11], payDay:13 },
  { ticker:"VICI", name:"VICI Properties",            freq:"quarterly",  yield:7.6,  sector:"REIT",     taxClass:"qualified",  note:"r/dividends Holy Trinity · gaming REIT", payMonths:[1,4,7,10], payDay:7 },
  // Quarterly Feb/May/Aug/Nov
  { ticker:"T",    name:"AT&T",                       freq:"quarterly",  yield:4.9,  sector:"Telecom",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:2 },
  { ticker:"VZ",   name:"Verizon",                    freq:"quarterly",  yield:5.8,  sector:"Telecom",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:1 },
  { ticker:"PG",   name:"Procter & Gamble",           freq:"quarterly",  yield:2.5,  sector:"Staples",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:16 },
  { ticker:"ABT",  name:"Abbott Labs",                freq:"quarterly",  yield:2.4,  sector:"Health",   taxClass:"qualified", payMonths:[2,5,8,11], payDay:16 },
  { ticker:"NUE",  name:"Nucor",                      freq:"quarterly",  yield:0.9,  sector:"Industr",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:10 },
  { ticker:"SBUX", name:"Starbucks",                  freq:"quarterly",  yield:2.4,  sector:"Consum",   taxClass:"qualified", payMonths:[2,5,8,11], payDay:27 },
  { ticker:"AFL",  name:"AFLAC",                      freq:"quarterly",  yield:2.2,  sector:"Finance",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:1 },
  { ticker:"PPG",  name:"PPG Industries",             freq:"quarterly",  yield:2.5,  sector:"Industr",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:11 },
  { ticker:"CAT",  name:"Caterpillar",                freq:"quarterly",  yield:1.2,  sector:"Industr",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:19 },
  { ticker:"GD",   name:"General Dynamics",           freq:"quarterly",  yield:1.7,  sector:"Defense",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:5 },
  { ticker:"RY",   name:"Royal Bank of Canada",       freq:"quarterly",  yield:2.9,  sector:"Finance",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:24 },
  { ticker:"BMO",  name:"Bank of Montreal",           freq:"quarterly",  yield:3.3,  sector:"Finance",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:26 },
  { ticker:"LOW",  name:"Lowe's Companies",           freq:"quarterly",  yield:2.2,  sector:"Consum",   taxClass:"qualified", payMonths:[2,5,8,11], payDay:3 },
  { ticker:"AAPL", name:"Apple",                      freq:"quarterly",  yield:0.3,  sector:"Tech",     taxClass:"qualified", payMonths:[2,5,8,11], payDay:16 },
  { ticker:"HTGC", name:"Hercules Capital",           freq:"quarterly",  yield:10.5, sector:"BDC",      taxClass:"ordinary", payMonths:[3,5,8,11], payDay:19, note:"Excludes supplemental" },
  { ticker:"ABBV", name:"AbbVie",                     freq:"quarterly",  yield:2.5,  sector:"Health",   taxClass:"qualified", payMonths:[2,5,8,11], payDay:16, note:"Dividend King · Skyrizi & Rinvoq" },
  // Quarterly Mar/Jun/Sep/Dec
  { ticker:"JNJ",  name:"Johnson & Johnson",          freq:"quarterly",  yield:2.1,  sector:"Health",   taxClass:"qualified", payMonths:[3,6,9,12], payDay:8 },
  { ticker:"MCD",  name:"McDonald's",                 freq:"quarterly",  yield:2.7,  sector:"Consum",   taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"XOM",  name:"ExxonMobil",                 freq:"quarterly",  yield:2.8,  sector:"Energy",   taxClass:"qualified", payMonths:[3,6,9,12], payDay:10 },
  { ticker:"CVX",  name:"Chevron",                    freq:"quarterly",  yield:3.6,  sector:"Energy",   taxClass:"qualified", payMonths:[3,6,9,12], payDay:10 },
  { ticker:"MMM",  name:"3M Company",                 freq:"quarterly",  yield:1.7,  sector:"Industr",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:11 },
  { ticker:"IBM",  name:"IBM",                        freq:"quarterly",  yield:2.5,  sector:"Tech",     taxClass:"qualified", payMonths:[3,6,9,12], payDay:10 },
  { ticker:"EMR",  name:"Emerson Electric",           freq:"quarterly",  yield:1.5,  sector:"Industr",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:10 },
  { ticker:"ADM",  name:"Archer-Daniels-Midland",     freq:"quarterly",  yield:3.3,  sector:"Staples",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:9 },
  { ticker:"TROW", name:"T. Rowe Price",              freq:"quarterly",  yield:5.4,  sector:"Finance",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:29 },
  { ticker:"SHW",  name:"Sherwin-Williams",           freq:"quarterly",  yield:0.9,  sector:"Industr",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:4 },
  { ticker:"GWW",  name:"W.W. Grainger",              freq:"quarterly",  yield:0.7,  sector:"Industr",  taxClass:"qualified", payMonths:[3,6,9,12], payDay:1 },
  { ticker:"ARCC", name:"Ares Capital",               freq:"quarterly",  yield:10.4,  sector:"BDC",      taxClass:"ordinary", payMonths:[3,6,9,12], payDay:29 },
  { ticker:"ENB",  name:"Enbridge",                   freq:"quarterly",  yield:6.0,  sector:"Energy",   taxClass:"qualified",  note:"Canadian pipeline · top Reddit pick", payMonths:[3,6,9,12], payDay:1 },
  { ticker:"META", name:"Meta Platforms",             freq:"quarterly",  yield:0.3,  sector:"Tech",     taxClass:"qualified", payMonths:[3,6,9,12], payDay:22 },
  { ticker:"AVGO", name:"Broadcom",                   freq:"quarterly",  yield:0.8,  sector:"Tech",     taxClass:"qualified", payMonths:[3,6,9,12], payDay:31, note:"11% annual dividend growth" },
  // Quarterly dividend ETFs (Mar/Jun/Sep/Dec)
  { ticker:"SCHD", name:"Schwab US Dividend Equity",  freq:"quarterly",  yield:3.1,  sector:"ETF",      taxClass:"qualified", payMonths:[3,6,9,12], payDay:14, note:"r/dividends Holy Trinity · quality+growth" },
  { ticker:"VYM",  name:"Vanguard High Dividend Yield",freq:"quarterly", yield:2.3,  sector:"ETF",      taxClass:"qualified", payMonths:[3,6,9,12], payDay:22 },
  { ticker:"SPYD", name:"SPDR S&P 500 High Dividend", freq:"quarterly",  yield:4.2,  sector:"ETF",      taxClass:"qualified", payMonths:[3,6,9,12], payDay:23 },
  { ticker:"HDV",  name:"iShares Core High Dividend",  freq:"monthly", yield:2.9,  sector:"ETF",      taxClass:"qualified", payDay:23, note:"Now pays monthly" },
  { ticker:"DGRO", name:"iShares Core Dividend Growth",freq:"quarterly", yield:2.0,  sector:"ETF",      taxClass:"qualified", payMonths:[3,6,9,12], payDay:18 },
  { ticker:"DVY",  name:"iShares Select Dividend",    freq:"quarterly",  yield:3.9,  sector:"ETF",      taxClass:"qualified", payMonths:[3,6,9,12], payDay:18 },
  // Semi-annual
  { ticker:"BTI", name:"British American Tobacco",   freq:"quarterly",yield:5.7,  sector:"Staples",  taxClass:"qualified", payMonths:[2,5,8,11], payDay:8, note:"US ADR (was BATS)" },
  { ticker:"RBGLY",   name:"Reckitt Benckiser",          freq:"semi-annual",yield:4.0,  sector:"Staples",  taxClass:"qualified", payMonths:[6,9], payDay:22, note:"Reckitt US ADR (was RB)" },
  // ─── WEEKLY ───────────────────────────────────────────────────────────────
  { ticker:"WEEK", name:"Roundhill T-Bill Weekly",    freq:"weekly", yield:3.6,  sector:"Weekly ETF", taxClass:"ordinary",  risk:"low", payDow:3 },
  { ticker:"TSYW", name:"Roundhill Treasury Bond Wkly",freq:"weekly",yield:14.2,  sector:"Weekly ETF", taxClass:"ordinary",  risk:"low", payDow:2, note:"120% TLT" },
  { ticker:"BRKW", name:"Roundhill BRK/B WeeklyPay",  freq:"weekly", yield:15.5, sector:"Weekly ETF", taxClass:"mixed",     risk:"low", payDow:2 },
  { ticker:"COSW", name:"Roundhill COST WeeklyPay",   freq:"weekly", yield:20.8, sector:"Weekly ETF", taxClass:"mixed",     risk:"low", payDow:2 },
  { ticker:"TOPW", name:"Roundhill Top WeeklyPay",    freq:"weekly", yield:36.3, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:3, note:"0% fee to May 2027" },
  { ticker:"GLDW", name:"Roundhill Gold Weekly",      freq:"weekly", yield:28.7, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"AAPW", name:"Roundhill AAPL WeeklyPay",   freq:"weekly", yield:25.6, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"MSFW", name:"Roundhill MSFT WeeklyPay",   freq:"weekly", yield:30.9, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"GOOW", name:"Roundhill GOOGL WeeklyPay",  freq:"weekly", yield:34.0, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"METW", name:"Roundhill META WeeklyPay",   freq:"weekly", yield:38.4, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"AMZW", name:"Roundhill AMZN WeeklyPay",   freq:"weekly", yield:34.9, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"NFLW", name:"Roundhill NFLX WeeklyPay",   freq:"weekly", yield:46.8, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"AVGW", name:"Roundhill AVGO WeeklyPay",   freq:"weekly", yield:53.5, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"UBEW", name:"Roundhill UBER WeeklyPay",   freq:"weekly", yield:38.9, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  { ticker:"UNHW", name:"Roundhill UNH WeeklyPay",    freq:"weekly", yield:40.6, sector:"Weekly ETF", taxClass:"ordinary",  risk:"med", payDow:2 },
  // ─── Stock Events high-dividend collection (added 2026-12-14) ─────────────
  // stockevents.app/en/collection/high_dividend · yields and pay dates are estimates
  { ticker:"OXLCO", name:"Oxford Lane 6% Preferred", freq:"monthly", yield:6.4, sector:"Pref/Note", taxClass:"ordinary", payDay:31 },
  { ticker:"OXLCL", name:"Oxford Lane 6.75% Notes", freq:"quarterly", yield:7.1, sector:"Pref/Note", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"TRMD", name:"Torm", freq:"quarterly", yield:14.7, sector:"Industr", taxClass:"mixed", payMonths:[3,6,9,12], payDay:2, note:"Variable payout · trailing yield" },
  { ticker:"SBLK", name:"Star Bulk Carriers", freq:"quarterly", yield:6.9, sector:"Industr", taxClass:"mixed", payMonths:[3,6,9,12], payDay:11, note:"Variable payout · trailing yield" },
  { ticker:"OXSQG", name:"Oxford Square 5.5% Notes", freq:"quarterly", yield:5.7, sector:"Pref/Note", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:30 },
  { ticker:"CMCSA", name:"Comcast", freq:"quarterly", yield:5.0, sector:"Telecom", taxClass:"qualified", payMonths:[1,4,7,10], payDay:27 },
  { ticker:"ADAM", name:"Adamas Trust", freq:"quarterly", yield:24.4, sector:"mREIT", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:28 },
  { ticker:"TCPC", name:"BlackRock TCP Capital", freq:"quarterly", yield:17.1, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"RILYT", name:"BRC Group 6% Notes 2028", freq:"quarterly", yield:9.4, sector:"Pref/Note", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:31 },
  { ticker:"RILYZ", name:"BRC Group 5.25% Notes 2028", freq:"quarterly", yield:9.6, sector:"Pref/Note", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:31 },
  { ticker:"PARA", name:"Parabolic Technologies", freq:"none", yield:0, sector:"Tech", taxClass:"qualified", note:"No dividend" },
  { ticker:"OCSL", name:"Oaktree Specialty Lending", freq:"quarterly", yield:10.4, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"SLRC", name:"SLR Investment", freq:"quarterly", yield:11.6, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:28 },
  { ticker:"GBDC", name:"Golub Capital BDC", freq:"quarterly", yield:11.0, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:30 },
  { ticker:"NEWT", name:"NewtekOne", freq:"quarterly", yield:8.2, sector:"Finance", taxClass:"qualified", payMonths:[1,4,7,10], payDay:1 },
  { ticker:"NEWTI", name:"NewtekOne 8% Notes", freq:"quarterly", yield:8.0, sector:"Pref/Note", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:1 },
  { ticker:"GLPI", name:"Gaming & Leisure Properties", freq:"quarterly", yield:8.9, sector:"REIT", taxClass:"mixed", payMonths:[3,6,9,12], payDay:18 },
  { ticker:"SBRA", name:"Sabra Health Care REIT", freq:"quarterly", yield:5.5, sector:"REIT", taxClass:"mixed", payMonths:[2,5,8,11], payDay:30 },
  { ticker:"ARLP", name:"Alliance Resource Partners", freq:"quarterly", yield:10.7, sector:"Energy", taxClass:"mixed", payMonths:[2,5,8,11], payDay:13, note:"MLP · K-1" },
  { ticker:"RWAY", name:"Runway Growth Finance", freq:"quarterly", yield:21.3, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:3 },
  { ticker:"FDUS", name:"Fidus Investment", freq:"quarterly", yield:9.3, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:29 },
  { ticker:"MFIC", name:"MidCap Financial Investment", freq:"quarterly", yield:12.9, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:22 },
  { ticker:"QQQX", name:"Nuveen Nasdaq 100 Overwrite", freq:"quarterly", yield:10.9, sector:"CEF", taxClass:"mixed", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"PAA", name:"Plains All American", freq:"quarterly", yield:7.1, sector:"Energy", taxClass:"mixed", payMonths:[2,5,8,11], payDay:13, note:"MLP · K-1" },
  { ticker:"NWL", name:"Newell Brands", freq:"quarterly", yield:5.0, sector:"Consum", taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"WHF", name:"WhiteHorse Finance", freq:"quarterly", yield:11.8, sector:"BDC", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:6 },
  { ticker:"REFI", name:"Chicago Atlantic RE Finance", freq:"quarterly", yield:20.8, sector:"mREIT", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"CCAP", name:"Crescent Capital BDC", freq:"quarterly", yield:14.0, sector:"BDC", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"NMFC", name:"New Mountain Finance", freq:"quarterly", yield:15.9, sector:"BDC", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"OTEX", name:"Open Text", freq:"quarterly", yield:5.3, sector:"Tech", taxClass:"qualified", payMonths:[3,6,9,12], payDay:18 },
  { ticker:"KSPI", name:"Kaspi.kz", freq:"quarterly", yield:10.5, sector:"Finance", taxClass:"mixed", payMonths:[], note:"Pay date not announced" },
  { ticker:"OPRA", name:"Opera", freq:"semi-annual", yield:6.0, sector:"Tech", taxClass:"mixed", payMonths:[1,7], payDay:15 },
  { ticker:"SHIP", name:"Seanergy Maritime", freq:"quarterly", yield:5.6, sector:"Industr", taxClass:"mixed", payMonths:[1,4,7,10], payDay:8, note:"Variable payout · trailing yield" },
  { ticker:"CGBD", name:"Carlyle Secured Lending", freq:"quarterly", yield:13.1, sector:"BDC", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:19 },
  { ticker:"ACDSF", name:"CapitaLand Ascendas REIT", freq:"semi-annual", yield:6.6, sector:"REIT", taxClass:"ordinary", payMonths:[3,9], payDay:8, note:"Pay dates approximate" },
  { ticker:"SPOK", name:"Spok", freq:"quarterly", yield:12.1, sector:"Telecom", taxClass:"qualified", payMonths:[3,6,9,12], payDay:9 },
  { ticker:"SUNS", name:"Sunrise Realty Trust", freq:"quarterly", yield:14.9, sector:"mREIT", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:15, note:"Next dividend undeclared after merger" },
  { ticker:"DMLP", name:"Dorchester Minerals", freq:"quarterly", yield:14.0, sector:"Energy", taxClass:"mixed", payMonths:[2,5,8,11], payDay:12, note:"MLP · K-1 · variable" },
  { ticker:"ACGLN", name:"Arch Capital 4.55% Preferred", freq:"quarterly", yield:7.8, sector:"Pref/Note", taxClass:"qualified", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"CSQ", name:"Calamos Strategic Total Return", freq:"monthly", yield:9.1, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"LKREF", name:"Link REIT", freq:"semi-annual", yield:6.4, sector:"REIT", taxClass:"ordinary", payMonths:[7,12], payDay:28, note:"Pay dates approximate" },
  { ticker:"SEVN", name:"Seven Hills Realty", freq:"quarterly", yield:16.1, sector:"mREIT", taxClass:"ordinary", payMonths:[2,5,8,11], payDay:12 },
  { ticker:"ESEA", name:"Euroseas", freq:"quarterly", yield:5.5, sector:"Industr", taxClass:"mixed", payMonths:[3,6,9,12], payDay:16 },
  { ticker:"SIGA", name:"SIGA Technologies", freq:"none", yield:0, sector:"Health", taxClass:"qualified", note:"Special dividends only" },
  { ticker:"COLB", name:"Columbia Banking", freq:"quarterly", yield:5.9, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:14 },
  { ticker:"TFSL", name:"TFS Financial", freq:"quarterly", yield:8.7, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:16 },
  { ticker:"NWBI", name:"Northwest Bancshares", freq:"quarterly", yield:6.1, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:17 },
  { ticker:"PAX", name:"Patria Investments", freq:"quarterly", yield:7.3, sector:"Finance", taxClass:"mixed", payMonths:[3,6,9,12], payDay:11 },
  { ticker:"CRCT", name:"Cricut", freq:"semi-annual", yield:2.1, sector:"Consum", taxClass:"qualified", payMonths:[1,7], payDay:21, note:"Excludes $0.70 special" },
  { ticker:"DOX", name:"Amdocs", freq:"quarterly", yield:5.3, sector:"Tech", taxClass:"qualified", payMonths:[1,4,7,10], payDay:29 },
  { ticker:"RMR", name:"RMR Group", freq:"quarterly", yield:11.0, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:12 },
  { ticker:"CHI", name:"Calamos Convertible Opp", freq:"monthly", yield:11.9, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"CURI", name:"CuriosityStream", freq:"quarterly", yield:13.4, sector:"Consum", taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"KREVF", name:"Keppel REIT", freq:"semi-annual", yield:6.2, sector:"REIT", taxClass:"ordinary", payMonths:[3,9], payDay:15, note:"Pay dates approximate" },
  { ticker:"CCD", name:"Calamos Dynamic Convertible", freq:"monthly", yield:12.1, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"PAGP", name:"Plains GP", freq:"quarterly", yield:6.6, sector:"Energy", taxClass:"mixed", payMonths:[2,5,8,11], payDay:13 },
  { ticker:"TOYO", name:"TOYO", freq:"none", yield:0, sector:"Tech", taxClass:"mixed", note:"No dividend" },
  { ticker:"TIGO", name:"Millicom (Tigo)", freq:"quarterly", yield:3.6, sector:"Telecom", taxClass:"mixed", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"AGNT", name:"AGNT", freq:"quarterly", yield:8.6, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:4 },
  { ticker:"CHY", name:"Calamos Convertible & High Inc", freq:"monthly", yield:11.9, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"WASH", name:"Washington Trust", freq:"quarterly", yield:6.7, sector:"Finance", taxClass:"qualified", payMonths:[1,4,7,10], payDay:9 },
  { ticker:"NVEC", name:"NVE Corp", freq:"quarterly", yield:5.2, sector:"Tech", taxClass:"qualified", payMonths:[2,5,8,11], payDay:30 },
  { ticker:"CPZ", name:"Calamos Long/Short Equity", freq:"monthly", yield:13.5, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"PEBO", name:"Peoples Bancorp", freq:"quarterly", yield:5.0, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:16 },
  { ticker:"FIBK", name:"First Interstate BancSystem", freq:"quarterly", yield:5.9, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:13 },
  { ticker:"NAVI", name:"Navient", freq:"quarterly", yield:12.0, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:18 },
  { ticker:"SBGI", name:"Sinclair", freq:"quarterly", yield:6.0, sector:"Consum", taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"LKQ", name:"LKQ", freq:"quarterly", yield:6.4, sector:"Consum", taxClass:"qualified", payMonths:[3,6,9,12], payDay:3 },
  { ticker:"CHW", name:"Calamos Global Dynamic Income", freq:"monthly", yield:10.5, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"BANX", name:"ArrowMark Financial", freq:"monthly", yield:10.0, sector:"CEF", taxClass:"mixed", payDay:31 },
  { ticker:"LIEN", name:"Chicago Atlantic BDC", freq:"quarterly", yield:16.0, sector:"BDC", taxClass:"ordinary", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"ACIC", name:"American Coastal Insurance", freq:"none", yield:0, sector:"Finance", taxClass:"qualified", note:"Special dividends only" },
  { ticker:"BSRTF", name:"BSR REIT", freq:"monthly", yield:6.6, sector:"REIT", taxClass:"ordinary", payDay:15, note:"Pay dates approximate" },
  { ticker:"FMNB", name:"Farmers National Banc", freq:"quarterly", yield:5.4, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:31 },
  { ticker:"AMSF", name:"Amerisafe", freq:"quarterly", yield:10.0, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:11 },
  { ticker:"BHFAL", name:"Brighthouse 6.25% Debentures", freq:"quarterly", yield:11.1, sector:"Pref/Note", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"ACNDF", name:"CapitaLand India Trust", freq:"semi-annual", yield:5.6, sector:"REIT", taxClass:"ordinary", payMonths:[3,9], payDay:19, note:"Pay dates approximate" },
  { ticker:"CGO", name:"Calamos Global Total Return", freq:"monthly", yield:9.9, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"FESNF", name:"First REIT", freq:"quarterly", yield:9.7, sector:"REIT", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:23, note:"Pay dates approximate" },
  { ticker:"AFYA", name:"Afya", freq:"annual", yield:5.9, sector:"Consum", taxClass:"mixed", payMonths:[4], payDay:6 },
  { ticker:"VINP", name:"Vinci Compass", freq:"quarterly", yield:7.8, sector:"Finance", taxClass:"mixed", payMonths:[3,6,9,12], payDay:11 },
  { ticker:"FRIVF", name:"Fortune REIT", freq:"semi-annual", yield:8.3, sector:"REIT", taxClass:"ordinary", payMonths:[4,9], payDay:18, note:"Pay dates approximate" },
  { ticker:"KRNY", name:"Kearny Financial", freq:"quarterly", yield:5.6, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:18 },
  { ticker:"FUND", name:"Sprott Focus Trust", freq:"quarterly", yield:6.3, sector:"CEF", taxClass:"mixed", payMonths:[3,6,9,12], payDay:29, note:"Excludes larger year-end payout" },
  { ticker:"CMWCF", name:"Cromwell Property", freq:"quarterly", yield:7.4, sector:"REIT", taxClass:"ordinary", payMonths:[2,5,8,11], payDay:15, note:"Pay dates approximate" },
  { ticker:"MCHB", name:"Mechanics Bancorp", freq:"quarterly", yield:13.7, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:10 },
  { ticker:"SHOE", name:"Shoe Station Group", freq:"quarterly", yield:6.7, sector:"Consum", taxClass:"qualified", payMonths:[1,4,7,10], payDay:20 },
  { ticker:"KRT", name:"Karat Packaging", freq:"quarterly", yield:5.0, sector:"Industr", taxClass:"qualified", payMonths:[2,5,8,11], payDay:27 },
  { ticker:"WAFDP", name:"WaFd 4.875% Preferred", freq:"quarterly", yield:8.6, sector:"Pref/Note", taxClass:"qualified", payMonths:[1,4,7,10], payDay:15 },
  { ticker:"MATW", name:"Matthews International", freq:"quarterly", yield:5.1, sector:"Industr", taxClass:"qualified", payMonths:[3,6,9,12], payDay:14 },
  { ticker:"ORMP", name:"Oramed Pharmaceuticals", freq:"none", yield:0, sector:"Health", taxClass:"qualified", note:"One-time $0.25 in Jan 2026, not recurring" },
  { ticker:"LINE", name:"Lineage", freq:"quarterly", yield:7.1, sector:"REIT", taxClass:"mixed", payMonths:[1,4,7,10], payDay:21 },
  { ticker:"MNRO", name:"Monro", freq:"none", yield:0, sector:"Consum", taxClass:"qualified", note:"Dividend suspended Nov 2026" },
  { ticker:"UNB", name:"Union Bankshares", freq:"quarterly", yield:6.7, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:5 },
  { ticker:"WEYS", name:"Weyco Group", freq:"quarterly", yield:2.5, sector:"Consum", taxClass:"qualified", payMonths:[1,4,7,10], payDay:8, note:"Excludes special" },
  { ticker:"SFD", name:"Smithfield Foods", freq:"quarterly", yield:6.8, sector:"Staples", taxClass:"qualified", payMonths:[2,5,8,11], payDay:25 },
  { ticker:"HOPE", name:"Hope Bancorp", freq:"quarterly", yield:5.2, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:20 },
  { ticker:"TBLD", name:"Thornburg Income Builder", freq:"monthly", yield:6.3, sector:"CEF", taxClass:"mixed", payDay:21 },
  { ticker:"SND", name:"Smart Sand", freq:"none", yield:0, sector:"Industr", taxClass:"qualified", note:"No recurring dividend" },
  { ticker:"KWIPF", name:"Kiwi Property", freq:"quarterly", yield:10.9, sector:"REIT", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:20, note:"Pay dates approximate" },
  { ticker:"HWCPZ", name:"Hancock Whitney 6.25% Notes", freq:"quarterly", yield:8.5, sector:"Pref/Note", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"APC", name:"ARKO Petroleum", freq:"quarterly", yield:12.6, sector:"Energy", taxClass:"qualified", payMonths:[2,5,8,11], payDay:30 },
  { ticker:"RBCAA", name:"Republic Bancorp (KY)", freq:"quarterly", yield:2.5, sector:"Finance", taxClass:"qualified", payMonths:[1,4,7,10], payDay:15, note:"Excludes $5.50 special" },
  { ticker:"MFIN", name:"Medallion Financial", freq:"quarterly", yield:6.4, sector:"Finance", taxClass:"qualified", payMonths:[2,5,8,11], payDay:19 },
  { ticker:"YUXXF", name:"Yuexiu REIT", freq:"semi-annual", yield:9.3, sector:"REIT", taxClass:"ordinary", payMonths:[5,10], payDay:23, note:"Pay dates approximate" },
  { ticker:"FRMEP", name:"First Merchants 7.5% Preferred", freq:"quarterly", yield:7.6, sector:"Pref/Note", taxClass:"qualified", payMonths:[2,5,8,11], payDay:16 },
  { ticker:"JSM", name:"Navient 6% Notes 2043", freq:"quarterly", yield:11.8, sector:"Pref/Note", taxClass:"ordinary", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"BXSY", name:"Bexil Investment Trust", freq:"quarterly", yield:6.8, sector:"CEF", taxClass:"mixed", payMonths:[3,6,9,12], payDay:28 },
  { ticker:"OFLX", name:"Omega Flex", freq:"quarterly", yield:5.8, sector:"Industr", taxClass:"qualified", payMonths:[1,4,7,10], payDay:6 },
  { ticker:"THRM", name:"Gentherm", freq:"none", yield:0, sector:"Industr", taxClass:"qualified", note:"No recurring dividend" },
  { ticker:"CMPNF", name:"Champion REIT", freq:"semi-annual", yield:5.6, sector:"REIT", taxClass:"ordinary", payMonths:[5,10], payDay:8, note:"Pay dates approximate" },
  { ticker:"CGABL", name:"Carlyle 4.625% Notes", freq:"quarterly", yield:7.9, sector:"Pref/Note", taxClass:"ordinary", payMonths:[2,5,8,11], payDay:15 },
  { ticker:"BBCP", name:"Concrete Pumping", freq:"quarterly", yield:5.3, sector:"Industr", taxClass:"qualified", payMonths:[1,4,7,10], payDay:4 },
  { ticker:"GBLI", name:"Global Indemnity", freq:"quarterly", yield:6.3, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:30 },
  { ticker:"JCAP", name:"Jefferson Capital", freq:"quarterly", yield:5.0, sector:"Finance", taxClass:"qualified", payMonths:[3,6,9,12], payDay:3 },
  { ticker:"GLIBK", name:"Liberty Capital (K)", freq:"quarterly", yield:5.5, sector:"Tech", taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"GLIBA", name:"Liberty Capital (A)", freq:"quarterly", yield:5.8, sector:"Tech", taxClass:"qualified", payMonths:[3,6,9,12], payDay:15 },
  { ticker:"GDVTZ", name:"Gould Investors", freq:"semi-annual", yield:4.9, sector:"Finance", taxClass:"mixed", payMonths:[2,9], payDay:2, note:"Pay dates approximate" },
  { ticker:"FREVS", name:"First REIT of New Jersey", freq:"quarterly", yield:2.2, sector:"REIT", taxClass:"mixed", payMonths:[3,6,9,12], payDay:13, note:"Pay dates approximate" },
  { ticker:"PWRL", name:"Powerlaw", freq:"monthly", yield:10.1, sector:"CEF", taxClass:"mixed", payDay:30 },
];

const STOCK     = Object.fromEntries(STOCKS.map(s=>[s.ticker,s]));
const PAY_DATES = Object.fromEntries(STOCKS.map(s=>[s.ticker,payDatesFor(s)]));

const T212_PIE    = ["AAPL","EMR","CVX","SEMB","PSEC","AGNC","STAG","AFL","PPG","MDT","NUE","ADM","SBUX","TROW","BEN","STHS","SHW","SSHY","VUSC","GWW","ROP","CNQ","MAIN","ECL","ADP","O","CAH","JNJ","PEP","T","PG","LTC","MCD","JPM","CAT","VGOV","IBM","GD","RBGLY","RY","BMO","BTI","BNS","CB","LOW","SYY","ITW","WMT","KMB","ADC"];
const GAP_FILLERS = ["PDI","PTY","UTF","PGP","GOOD","OXLC","GOF","PFN","ARDC","SDIV","HRZN","GAIN","LAND","GLAD","TPVG","AWF","CSWC","DIV","DIVO","ETV","QQQH"];
const REDDIT_META = ["SCHD","O","VICI","MAIN","JEPI","JEPQ","ABBV","ENB","KNG","SPYD","VYM","HDV","DGRO","DVY","META","AVGO"];
const WEEKLY_SAFE = ["WEEK","TSYW","BRKW","COSW","TOPW","GLDW","AAPW","MSFW","GOOW","METW","AMZW","NFLW","AVGW","UBEW","UNHW"];
const MAX_99      = [...new Set([...T212_PIE,...GAP_FILLERS,...REDDIT_META,"EPR","QYLD","RYLD","XYLD"])];

const MONTHS    = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const SECTOR_COLORS = {
  REIT:"#d4a853",BDC:"#8b7cf8",mREIT:"#f48c8c",ETF:"#5fc8a8",
  "Bond ETF":"#7eb8d4",CEF:"#e87ec8","Weekly ETF":"#ff8c42",
  Telecom:"#6ab0e8",Staples:"#98c97e",Health:"#f0946a",
  Energy:"#e86b6b",Industr:"#a8b0c0",Tech:"#7ec8e8",
  Consum:"#c8a8e8",Finance:"#e8c87e",Defense:"#8cb888","Pref/Note":"#b0a0d8",
};
const TAX_COLOR  = { qualified:"#5fc8a8", mixed:"#d4a853", ordinary:"#e86b6b" };
const RISK_COLOR = { low:"#5fc8a8", med:"#d4a853", high:"#e86b6b" };

// ─── Allocation mode weight multipliers ───────────────────────────────────────
const ALLOC_MODES = [
  { id:"equal",     label:"⚖ Equal",      color:"#8a9ab0" },
  { id:"safer",     label:"🛡 Safer",      color:"#5fc8a8" },
  { id:"riskier",   label:"🔥 Riskier",    color:"#e86b6b" },
  { id:"more_yield",label:"📈 More Yield", color:"#d4a853" },
  { id:"less_yield",label:"🌱 Less Yield", color:"#98c97e" },
  { id:"min_taxes", label:"🏛 Min Taxes",  color:"#8b7cf8" },
  { id:"custom",    label:"✏ Custom",      color:"#ff8c42" },
];

function getSectorWeight(sector, mode) {
  const w = {
    safer:     { REIT:1.4, BDC:0.5, mREIT:0.2, ETF:1.8, "Bond ETF":2.0, CEF:0.4, "Weekly ETF":0.2, Staples:1.6, Health:1.5, Finance:1.2, Energy:1.0, Tech:0.8, Industr:1.1, Consum:1.0, Telecom:1.3, Defense:1.2 },
    riskier:   { REIT:1.0, BDC:2.0, mREIT:2.5, ETF:0.7, "Bond ETF":0.3, CEF:2.5, "Weekly ETF":2.0, Staples:0.6, Health:0.8, Finance:1.0, Energy:1.3, Tech:0.9, Industr:0.7, Consum:0.7, Telecom:0.8, Defense:0.8 },
    min_taxes: { REIT:0.7, BDC:0.3, mREIT:0.2, ETF:2.0, "Bond ETF":0.3, CEF:0.4, "Weekly ETF":0.2, Staples:1.8, Health:1.8, Finance:1.5, Energy:1.5, Tech:1.8, Industr:1.4, Consum:1.4, Telecom:1.2, Defense:1.3 },
  }[mode];
  return w?.[sector] ?? 1.0;
}

function getWeights(portfolio, mode, customWeights) {
  if (mode === "custom") {
    const total = portfolio.reduce((s,t) => s + (customWeights[t]??1), 0);
    const norm  = {};
    portfolio.forEach(t => norm[t] = (customWeights[t]??1) / Math.max(total,0.001));
    return norm;
  }
  const raw = {};
  portfolio.forEach(t => {
    const s = STOCKS.find(x=>x.ticker===t);
    if (!s) { raw[t]=1; return; }
    let w = 1;
    if (mode === "equal")      w = 1;
    else if (mode === "more_yield") w = Math.pow(s.yield, 1.4);
    else if (mode === "less_yield") w = Math.pow(Math.max(15 - s.yield, 0.5), 1.2);
    else                       w = getSectorWeight(s.sector, mode);
    if (s.yield === 0 && mode !== "equal") w = 0; // non-payers get only the floor weight
    raw[t] = Math.max(w, 0.01);
  });
  const total = Object.values(raw).reduce((a,b)=>a+b,0);
  const norm  = {};
  Object.keys(raw).forEach(t => norm[t] = raw[t]/total);
  return norm;
}

// Each payment = that holding's annual income split evenly across its pay dates
function getPayMap(portfolio, investment, weights) {
  const map = new Map();
  portfolio.forEach(t => {
    const s = STOCK[t], dates = PAY_DATES[t] || [];
    if (!s || !dates.length) return;
    const each = investment * (weights[t] ?? 0) * s.yield / 100 / dates.length;
    dates.forEach(k => { if (!map.has(k)) map.set(k, []); map.get(k).push({ t, amt: each }); });
  });
  return map;
}

// Never used to fill gaps: payouts that were cut or are in doubt, and listings whose pay dates are only approximate
const RISK_NOTE = /high risk|suspended|cut to|undeclared|not recurring|approx/i;

// Greedy: keep adding the stock that fills the most empty business days; ties go to the lower yield
function fillGaps(portfolio, maxYield, allowWeekly) {
  const need = new Set(BUSINESS_DAYS);
  portfolio.forEach(t => (PAY_DATES[t] || []).forEach(k => need.delete(k)));
  const pool = STOCKS.filter(s => !portfolio.includes(s.ticker) && s.yield > 0 && s.yield <= maxYield
    && (allowWeekly || s.freq !== "weekly") && !RISK_NOTE.test(s.note || ""));
  const picks = [];
  for (;;) {
    let best = null, gain = 0;
    for (const s of pool) {
      if (picks.includes(s.ticker)) continue;
      const g = PAY_DATES[s.ticker].filter(k => need.has(k)).length;
      if (g > gain || (g === gain && g > 0 && s.yield < best.yield)) { best = s; gain = g; }
    }
    if (!best) break;
    picks.push(best.ticker);
    PAY_DATES[best.ticker].forEach(k => need.delete(k));
  }
  return { picks, left: [...need] };
}

const money = n => n.toLocaleString("en", { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 });

function calcAnnualIncome(portfolio, investment, weights) {
  let total = 0;
  portfolio.forEach(ticker=>{
    const s=STOCKS.find(x=>x.ticker===ticker);
    if(s) total += investment * (weights[ticker]??0) * s.yield / 100;
  });
  return total;
}

function calcTaxDrag(portfolio, weights) {
  // Rough effective tax rate estimate assuming 22% bracket
  // qualified=15%, ordinary=22%, mixed=18.5%
  const taxRate = { qualified:0.15, mixed:0.185, ordinary:0.22 };
  let weightedRate = 0;
  portfolio.forEach(t=>{
    const s=STOCKS.find(x=>x.ticker===t);
    const w=weights[t]??0;
    const rate=taxRate[s?.taxClass||"ordinary"]??0.22;
    weightedRate += w * rate;
  });
  return weightedRate;
}

const Btn=({onClick,color,children,title,active})=>(
  <button onClick={onClick} title={title} style={{padding:"5px 11px",borderRadius:5,border:`1px solid ${active?color:color+"55"}`,background:active?`${color}28`:`${color}10`,color:active?color:`${color}bb`,fontFamily:"monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.06em",whiteSpace:"nowrap",transition:"all 0.15s"}}>
    {children}
  </button>
);

export default function App(){
  const [portfolio,setPortfolio]     = useState([...MAX_99]);
  const [investment,setInvestment]   = useState(1000000);
  const [filter,setFilter]           = useState("All");
  const [search,setSearch]           = useState("");
  const [allocMode,setAllocMode]     = useState("equal");
  const [customWeights,setCustomWeights] = useState({});
  const [selDay,setSelDay]           = useState(null);
  const [gapCap,setGapCap]           = useState(12);
  const [gapWeekly,setGapWeekly]     = useState(false);
  const [gapMsg,setGapMsg]           = useState("");

  const weights      = useMemo(()=>getWeights(portfolio,allocMode,customWeights),[portfolio,allocMode,customWeights]);
  const payMap       = useMemo(()=>getPayMap(portfolio,investment,weights),[portfolio,investment,weights]);
  const annualIncome = useMemo(()=>calcAnnualIncome(portfolio,investment,weights),[portfolio,investment,weights]);
  const taxDrag      = useMemo(()=>calcTaxDrag(portfolio,weights),[portfolio,weights]);
  const afterTaxIncome = annualIncome * (1 - taxDrag);
  const dayTotal     = k => (payMap.get(k)||[]).reduce((a,x)=>a+x.amt,0);
  const paidDays     = BUSINESS_DAYS.filter(k=>payMap.has(k));
  const paidBiz      = paidDays.length;
  const gapDays      = BUSINESS_DAYS.length - paidBiz;
  const coverage     = Math.round((paidBiz/BUSINESS_DAYS.length)*100);
  const dayAmounts   = paidDays.map(dayTotal).sort((a,b)=>a-b);
  const medianDay    = dayAmounts.length ? dayAmounts[Math.floor(dayAmounts.length/2)] : 0;
  const smallestDay  = dayAmounts[0] || 0;
  const weeklyDows   = [...new Set(portfolio.map(t=>STOCKS.find(x=>x.ticker===t)).filter(s=>s?.freq==="weekly").map(s=>s.payDow))].sort();
  const weeklyDays   = new Set(portfolio.filter(t=>STOCK[t]?.freq==="weekly").flatMap(t=>PAY_DATES[t]));
  const weeklyCount  = weeklyDays.size;
  const otherCount   = paidBiz - weeklyCount;
  const hasWeekly    = portfolio.some(t=>STOCKS.find(x=>x.ticker===t)?.freq==="weekly");

  const toggle  = useCallback(t=>setPortfolio(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t]),[]);
  const addSet  = useCallback(tickers=>setPortfolio(p=>[...new Set([...p,...tickers])]),[]);
  const runFill = () => {
    const r = fillGaps(portfolio, gapCap, gapWeekly);
    addSet(r.picks);
    setGapMsg(r.picks.length
      ? `Added ${r.picks.length}: ${r.picks.join(", ")} · ${r.left.length} business day${r.left.length===1?"":"s"} still empty`
      : `Nothing to add · ${r.left.length} business day${r.left.length===1?"":"s"} can't be filled at ${gapCap}% max yield`);
  };

  const setCustomW = (ticker, val) => {
    setCustomWeights(w=>({...w,[ticker]: Math.max(0, Math.min(100, Number(val)))}));
  };

  const sectors = ["All","Weekly ETF","CEF","REIT","BDC","ETF","Bond ETF","Finance","Staples","Health","Energy","Industr","Tech","Consum","Telecom","Defense","mREIT","Pref/Note"];
  const filtered = STOCKS.filter(s=>(filter==="All"||s.sector===filter)&&(s.ticker.toLowerCase().includes(search.toLowerCase())||s.name.toLowerCase().includes(search.toLowerCase())));

  const blendedYield = (annualIncome/investment*100).toFixed(2);

  return(
    <div style={{minHeight:"100vh",background:"#0d0f14",color:"#e8dfc8",fontFamily:"'Georgia','Times New Roman',serif"}}>

      {/* ── HEADER ── */}
      <div style={{background:"linear-gradient(135deg,#161b26,#1a1f2e)",borderBottom:"1px solid #d4a85330",padding:"14px 20px 11px",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
        <div>
          <div style={{fontSize:9,letterSpacing:"0.25em",color:"#d4a853",marginBottom:1,fontFamily:"monospace"}}>DIVIDEND PORTFOLIO ARCHITECT · DATA AS OF DEC 14, 2026</div>
          <h1 style={{margin:0,fontSize:19,fontWeight:700,color:"#f0e6cc",letterSpacing:"-0.5px"}}>Daily Income Machine</h1>
        </div>
        <div style={{display:"flex",gap:4,alignItems:"center",flexWrap:"wrap"}}>
          <Btn onClick={()=>setPortfolio([...T212_PIE])}    color="#d4a853">⚡ t212</Btn>
          <Btn onClick={()=>addSet(REDDIT_META)}             color="#ff6b9d">📱 r/div</Btn>
          <Btn onClick={()=>addSet(GAP_FILLERS)}             color="#e87ec8">◆ Gaps</Btn>
          <Btn onClick={()=>addSet(WEEKLY_SAFE)}             color="#ff8c42">⚡ Weekly</Btn>
          <Btn onClick={()=>setPortfolio([...MAX_99])}       color="#5fc8a8">★ Max</Btn>
          <Btn onClick={()=>setPortfolio([])}                color="#6a7a8a">✕</Btn>
          <div style={{display:"flex",alignItems:"center",gap:4,marginLeft:4}}>
            <span style={{fontSize:10,color:"#d4a853",fontFamily:"monospace"}}>$</span>
            <input type="number" value={investment} onChange={e=>setInvestment(Number(e.target.value))} style={{background:"#0d0f14",border:"1px solid #d4a85350",borderRadius:5,color:"#f0e6cc",fontFamily:"monospace",fontSize:13,padding:"5px 8px",width:120,outline:"none"}}/>
          </div>
        </div>
      </div>

      {/* ── ALLOCATION MODE BAR ── */}
      <div style={{background:"#0a0c11",borderBottom:"1px solid #ffffff0a",padding:"8px 20px",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
        <span style={{fontSize:9,color:"#5a6a7a",fontFamily:"monospace",letterSpacing:"0.1em",marginRight:4}}>ALLOCATION MODE:</span>
        {ALLOC_MODES.map(m=>(
          <button key={m.id} onClick={()=>setAllocMode(m.id)} style={{
            padding:"4px 10px",borderRadius:4,fontSize:10,fontFamily:"monospace",cursor:"pointer",
            border:`1px solid ${allocMode===m.id?m.color:m.color+"33"}`,
            background:allocMode===m.id?`${m.color}20`:"transparent",
            color:allocMode===m.id?m.color:`${m.color}88`,
            transition:"all 0.15s",
          }}>{m.label}</button>
        ))}
        {allocMode!=="equal"&&allocMode!=="custom"&&(
          <span style={{fontSize:9,color:"#5a6a7a",fontFamily:"monospace",marginLeft:6}}>
            {allocMode==="safer"     &&"↑ Bond ETF, Staples, Health · ↓ mREIT, CEF, BDC"}
            {allocMode==="riskier"   &&"↑ CEF, mREIT, BDC · ↓ Bond ETF, Staples"}
            {allocMode==="more_yield"&&"Weight ∝ yield^1.4 — highest yielders get the most capital"}
            {allocMode==="less_yield"&&"Weight ∝ (15−yield)^1.2 — favors dividend growth over income"}
            {allocMode==="min_taxes" &&"↑ Qualified dividend ETFs & blue chips · ↓ mREIT, BDC, CEF, covered-call ETFs"}
          </span>
        )}
      </div>

      {/* ── STATS ── */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:1,background:"#1a1f2e",borderBottom:"1px solid #ffffff10"}}>
        {[
          {label:"Annual Income",   value:`$${annualIncome.toLocaleString("en",{maximumFractionDigits:0})}`,     accent:"#d4a853"},
          {label:"After-Tax Est.",  value:`$${afterTaxIncome.toLocaleString("en",{maximumFractionDigits:0})}`,   accent:"#8b7cf8"},
          {label:"Blended Yield",   value:`${blendedYield}%`,                                                     accent:"#5fc8a8"},
          {label:"Median Payday",   value:`$${money(medianDay)}`,                                                accent:"#ff8c42", sub:`Smallest $${money(smallestDay)}`},
          {label:"Business Days Paid", value:`${paidBiz}/${BUSINESS_DAYS.length}`,                               accent:coverage>=99?"#5fc8a8":coverage>=85?"#d4a853":"#e86b6b", sub:`${gapDays} gap day${gapDays===1?"":"s"} · ${coverage}%`},
        ].map((s,i)=>(
          <div key={i} style={{padding:"11px 16px",background:"#0d1018",borderRight:i<4?"1px solid #ffffff08":"none"}}>
            <div style={{fontSize:9,color:"#6a7a8a",letterSpacing:"0.1em",fontFamily:"monospace",marginBottom:3}}>{s.label.toUpperCase()}</div>
            <div style={{fontSize:20,fontWeight:700,color:s.accent,fontFamily:"monospace"}}>{s.value}</div>
            {i===4&&<div style={{marginTop:4,height:3,background:"#ffffff0e",borderRadius:2,overflow:"hidden",display:"flex"}}>
              <div style={{height:"100%",width:`${Math.round((otherCount/BUSINESS_DAYS.length)*100)}%`,background:"#d4a853"}}/>
              {hasWeekly&&<div style={{height:"100%",width:`${Math.round((weeklyCount/BUSINESS_DAYS.length)*100)}%`,background:"#ff8c42"}}/>}
            </div>}
            {i===1&&<div style={{fontSize:8,color:"#5a6a7a",fontFamily:"monospace",marginTop:2}}>Est. {Math.round(taxDrag*100)}% blended tax drag</div>}
            {s.sub&&<div style={{fontSize:8,color:"#5a6a7a",fontFamily:"monospace",marginTop:2}}>{s.sub}</div>}
          </div>
        ))}
      </div>

      {hasWeekly&&<div style={{background:"linear-gradient(90deg,#ff8c4210,transparent)",borderBottom:"1px solid #ff8c4218",padding:"4px 20px",display:"flex",alignItems:"center",gap:8}}>
        <span style={{color:"#ff8c42",fontSize:10}}>⚡</span>
        <span style={{fontSize:9,fontFamily:"monospace",color:"#cc6b28"}}>WEEKLY ETFs ACTIVE — every {weeklyDows.map(d=>DOW_NAMES[d]).join(" & ")} · Roundhill weekly ETFs, payouts vary week to week</span>
        <span style={{marginLeft:"auto",fontSize:9,fontFamily:"monospace",color:"#886622"}}>⚠ 1.2× levered — not capital-guaranteed</span>
      </div>}

      <div style={{display:"grid",gridTemplateColumns:"1fr 320px"}}>

        {/* ── CALENDAR ── */}
        <div style={{padding:"14px 16px 16px 20px",borderRight:"1px solid #ffffff08",overflowY:"auto",maxHeight:"calc(100vh - 180px)"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8,marginBottom:gapMsg?4:11}}>
            <div style={{fontSize:9,letterSpacing:"0.2em",color:"#d4a853",fontFamily:"monospace"}}>PAYMENT CALENDAR — {YEAR} · {portfolio.length} HOLDINGS · {allocMode.toUpperCase().replace("_"," ")} MODE</div>
            <div style={{display:"flex",alignItems:"center",gap:6,fontSize:9,fontFamily:"monospace",color:"#6a7a8a"}}>
              <Btn onClick={runFill} color="#e86b6b" title="Add the fewest stocks that fill the empty business days">◎ Fill gaps</Btn>
              <label style={{display:"flex",alignItems:"center",gap:3}}>max yield
                <input type="number" min={1} max={60} value={gapCap} onChange={e=>setGapCap(Number(e.target.value))} style={{width:38,background:"#0d0f14",border:"1px solid #ffffff20",borderRadius:4,color:"#e8dfc8",fontFamily:"monospace",fontSize:10,padding:"2px 4px",outline:"none"}}/>%
              </label>
              <label style={{display:"flex",alignItems:"center",gap:3,cursor:"pointer"}}>
                <input type="checkbox" checked={gapWeekly} onChange={e=>setGapWeekly(e.target.checked)}/>weekly ETFs
              </label>
            </div>
          </div>
          {gapMsg&&<div style={{fontSize:9,fontFamily:"monospace",color:"#c89090",marginBottom:9}}>{gapMsg}</div>}
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
            {MONTHS.map((month,mi)=>{
              const days=MONTH_DAYS[mi],mn=mi+1;
              const biz=BUSINESS_DAYS.filter(k=>k.startsWith(`${mn}-`));
              const count=biz.filter(k=>payMap.has(k)).length;
              const pct=Math.round((count/biz.length)*100);
              return(
                <div key={mi} style={{background:"#111420",borderRadius:7,padding:"7px 9px",border:"1px solid #ffffff08"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:3}}>
                    <span style={{fontSize:9,color:"#8a9ab0",letterSpacing:"0.12em",fontFamily:"monospace"}}>{month.toUpperCase()}</span>
                    <span style={{fontSize:9,fontFamily:"monospace",color:pct>=100?"#5fc8a8":pct>=80?"#d4a853":"#6a7a8a"}}>{count}/{biz.length}</span>
                  </div>
                  <div style={{height:2,background:"#1e2330",borderRadius:1,marginBottom:5,overflow:"hidden"}}>
                    <div style={{height:"100%",width:`${pct}%`,background:pct>=100?"#5fc8a8":pct>=80?"#d4a853":"#8b7cf8",borderRadius:1}}/>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:1.5}}>
                    {Array.from({length:days},(_,di)=>{
                      const day=di+1,key=`${mn}-${day}`,open=BUSINESS_SET.has(key),pays=payMap.get(key),amt=pays?dayTotal(key):0;
                      const base=pays?(weeklyDays.has(key)?"#ff8c42":"#d4a853"):null;
                      const alpha=pays?Math.round((0.35+0.65*Math.min(1,amt/(2*(medianDay||1))))*255).toString(16).padStart(2,"0"):"";
                      const bg=pays?base+alpha:open?"#2a1418":"#12151d";
                      const sel=selDay===key;
                      const tip=`${MONTHS[mi]} ${day}: ${pays?`$${money(amt)} from ${pays.map(p=>p.t).join(", ")}`:open?"gap, nothing pays":"market closed"}`;
                      return(<div key={di} title={tip} onClick={()=>setSelDay(sel?null:key)} style={{width:"100%",aspectRatio:"1",boxSizing:"border-box",borderRadius:1.5,background:bg,border:sel?"1px solid #f0e6cc":(!pays&&open?"1px solid #e86b6b66":"1px solid transparent"),cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:5.5,color:pays?"#0a0f18":open?"#e86b6b":"#253040",fontFamily:"monospace",fontWeight:pays?700:400}}>{day}</div>);
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Day detail */}
          {selDay&&(()=>{
            const [m,d]=selDay.split("-").map(Number);
            const open=BUSINESS_SET.has(selDay);
            const pays=(payMap.get(selDay)||[]).slice().sort((a,b)=>b.amt-a.amt);
            const fillers=open&&!pays.length?STOCKS.filter(s=>!portfolio.includes(s.ticker)&&PAY_DATES[s.ticker].includes(selDay)).sort((a,b)=>a.yield-b.yield):[];
            return(
              <div style={{marginTop:10,background:"#111420",border:"1px solid #ffffff14",borderRadius:7,padding:"9px 11px",fontFamily:"monospace"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                  <span style={{fontSize:10,color:"#f0e6cc"}}>{MONTHS[m-1]} {d}, {YEAR} · <span style={{color:pays.length?"#d4a853":open?"#e86b6b":"#6a7a8a"}}>{!open?"Market closed":pays.length?`$${money(dayTotal(selDay))} from ${pays.length} holding${pays.length===1?"":"s"}`:"Gap: nothing pays"}</span></span>
                  <button onClick={()=>setSelDay(null)} style={{background:"none",border:"none",color:"#6a7a8a",cursor:"pointer",fontSize:12}}>×</button>
                </div>
                {pays.length>0&&<div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                  {pays.map(p=><span key={p.t} style={{fontSize:9,color:"#e8dfc8",background:"#1a1f2e",borderRadius:3,padding:"2px 6px"}}>{p.t} <span style={{color:"#5fc8a8"}}>${money(p.amt)}</span></span>)}
                </div>}
                {open&&!pays.length&&<>
                  <div style={{fontSize:8,color:"#6a7a8a",letterSpacing:"0.12em",marginBottom:4}}>COULD FILL IT · RED = HIGH YIELD OR FLAGGED</div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                    {fillers.slice(0,14).map(s=>{
                      const risky=s.yield>15||RISK_NOTE.test(s.note||"");
                      return <button key={s.ticker} onClick={()=>toggle(s.ticker)} title={s.name+(s.note?` · ${s.note}`:"")} style={{fontSize:9,fontFamily:"monospace",cursor:"pointer",background:"transparent",border:`1px solid ${risky?"#e86b6b55":"#ffffff20"}`,borderRadius:3,padding:"2px 6px",color:risky?"#e86b6b":"#9aacbc"}}>+ {s.ticker} {s.yield}%</button>;
                    })}
                    {fillers.length>14&&<span style={{fontSize:9,color:"#5a6a7a"}}>+{fillers.length-14} more</span>}
                    {!fillers.length&&<span style={{fontSize:9,color:"#5a6a7a"}}>Nothing in the list pays on this day.</span>}
                  </div>
                </>}
              </div>
            );
          })()}

          {/* Legend */}
          <div style={{display:"flex",gap:14,marginTop:9,marginBottom:10,flexWrap:"wrap"}}>
            {[["#d4a853","Monthly/Quarterly"],["#ff8c42","Weekly"],["#2a1418","Gap (market open, nothing pays)"],["#12151d","Market closed"],["#5fc8a8","Qualified div"],["#d4a853","Mixed"],["#e86b6b","Ordinary income"]].map(([c,l],i)=>(
              <div key={l} style={{display:"flex",alignItems:"center",gap:4}}>
                <div style={{width:8,height:8,borderRadius:i<4?1.5:"50%",background:c,border:i===2?"1px solid #e86b6b66":i>=4?"1px solid "+c+"88":"none"}}/>
                <span style={{fontSize:8,color:"#6a7a8a",fontFamily:"monospace"}}>{l}</span>
              </div>
            ))}
            <span style={{fontSize:8,color:"#5a6a7a",fontFamily:"monospace"}}>Brighter = bigger payday · tap a day for details · pay dates are estimates</span>
          </div>

          {/* Holdings strip */}
          <div>
            <div style={{fontSize:9,letterSpacing:"0.18em",color:"#d4a853",marginBottom:7,fontFamily:"monospace"}}>HOLDINGS</div>
            {portfolio.length===0
              ? <div style={{color:"#3a4a5a",fontFamily:"monospace",fontSize:10}}>No holdings →</div>
              : <div style={{display:"flex",flexWrap:"wrap",gap:3}}>
                  {portfolio.map(ticker=>{
                    const s=STOCKS.find(x=>x.ticker===ticker); if(!s)return null;
                    const col=SECTOR_COLORS[s.sector]||"#888";
                    const tag=T212_PIE.includes(ticker)?"★":GAP_FILLERS.includes(ticker)?"◆":REDDIT_META.includes(ticker)?"📱":s.freq==="weekly"?"⚡":null;
                    const tagCol=T212_PIE.includes(ticker)?"#d4a853":GAP_FILLERS.includes(ticker)?"#e87ec8":REDDIT_META.includes(ticker)?"#ff6b9d":"#ff8c42";
                    const wPct = ((weights[ticker]??0)*100).toFixed(1);
                    const taxCol = TAX_COLOR[s.taxClass||"ordinary"];
                    return(
                      <div key={ticker} style={{display:"flex",alignItems:"center",gap:3,background:"#111420",border:`1px solid ${col}35`,borderRadius:4,padding:"3px 7px"}}>
                        {tag&&<span style={{color:tagCol,fontSize:7}}>{tag}</span>}
                        <span style={{width:5,height:5,borderRadius:"50%",background:taxCol,flexShrink:0}}/>
                        <span style={{fontSize:9,fontFamily:"monospace",color:"#e8dfc8",fontWeight:700}}>{ticker}</span>
                        {allocMode!=="equal"&&<span style={{fontSize:8,color:"#6a7a8a",fontFamily:"monospace"}}>{wPct}%</span>}
                        <span style={{fontSize:8,color:"#5fc8a8",fontFamily:"monospace"}}>{s.yield}%</span>
                        <button onClick={()=>toggle(ticker)} style={{background:"none",border:"none",color:"#e86b6b",cursor:"pointer",padding:"0",fontSize:11,lineHeight:1}}>×</button>
                      </div>
                    );
                  })}
                </div>}
          </div>
        </div>

        {/* ── SELECTOR / CUSTOM WEIGHTS ── */}
        <div style={{padding:"14px 11px",background:"#0a0c11",overflowY:"auto",maxHeight:"calc(100vh - 180px)"}}>

          {allocMode==="custom"?(
            <>
              <div style={{fontSize:9,letterSpacing:"0.18em",color:"#ff8c42",marginBottom:8,fontFamily:"monospace"}}>CUSTOM WEIGHTS — set % per holding</div>
              <div style={{fontSize:9,color:"#5a6a7a",fontFamily:"monospace",marginBottom:10}}>
                Weights auto-normalize to 100%. Higher number = more capital allocated.
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:5}}>
                {portfolio.map(ticker=>{
                  const s=STOCKS.find(x=>x.ticker===ticker); if(!s) return null;
                  const col=SECTOR_COLORS[s.sector]||"#888";
                  const w=customWeights[ticker]??1;
                  const wNorm=((weights[ticker]??0)*100).toFixed(1);
                  const income=(investment*(weights[ticker]??0)*s.yield/100);
                  return(
                    <div key={ticker} style={{background:"#111420",borderRadius:6,padding:"7px 9px",border:`1px solid ${col}30`}}>
                      <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5}}>
                        <span style={{width:6,height:6,borderRadius:"50%",background:col,flexShrink:0}}/>
                        <span style={{fontFamily:"monospace",fontSize:11,fontWeight:700,color:"#e8dfc8",flex:1}}>{ticker}</span>
                        <span style={{fontSize:9,color:"#5fc8a8",fontFamily:"monospace"}}>{s.yield}% yield</span>
                        <span style={{fontSize:9,color:"#d4a853",fontFamily:"monospace"}}>{wNorm}% of portfolio</span>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <input type="range" min={0} max={100} step={1} value={w}
                          onChange={e=>setCustomW(ticker,e.target.value)}
                          style={{flex:1,accentColor:col,height:3}}/>
                        <input type="number" min={0} max={100} value={w}
                          onChange={e=>setCustomW(ticker,e.target.value)}
                          style={{width:42,background:"#0d0f14",border:`1px solid ${col}40`,borderRadius:4,color:"#e8dfc8",fontFamily:"monospace",fontSize:11,padding:"2px 5px",outline:"none",textAlign:"right"}}/>
                        <span style={{fontSize:9,color:"#6a7a8a",fontFamily:"monospace"}}>→ ${income.toLocaleString("en",{maximumFractionDigits:0})}/yr</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ):(
            <>
              <div style={{fontSize:9,letterSpacing:"0.2em",color:"#d4a853",marginBottom:9,fontFamily:"monospace"}}>ADD HOLDINGS</div>
              <input placeholder="Search…" value={search} onChange={e=>setSearch(e.target.value)} style={{width:"100%",background:"#111420",border:"1px solid #ffffff15",borderRadius:5,color:"#e8dfc8",fontFamily:"monospace",fontSize:11,padding:"6px 10px",outline:"none",boxSizing:"border-box",marginBottom:7}}/>
              <div style={{display:"flex",flexWrap:"wrap",gap:2,marginBottom:9}}>
                {sectors.map(s=>(
                  <button key={s} onClick={()=>setFilter(s)} style={{padding:"2px 6px",borderRadius:3,border:`1px solid ${filter===s?(SECTOR_COLORS[s]||"#d4a853"):"#ffffff10"}`,background:filter===s?`${(SECTOR_COLORS[s]||"#d4a853")}18`:"transparent",color:filter===s?(SECTOR_COLORS[s]||"#d4a853"):"#6a7a8a",fontSize:8,fontFamily:"monospace",cursor:"pointer"}}>{s.toUpperCase()}</button>
                ))}
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                {filtered.map(s=>{
                  const inP=portfolio.includes(s.ticker);
                  const col=SECTOR_COLORS[s.sector]||"#888";
                  const isW=s.freq==="weekly";
                  const wPct = inP ? ((weights[s.ticker]??0)*100).toFixed(1) : null;
                  const taxCol=TAX_COLOR[s.taxClass||"ordinary"];
                  return(
                    <div key={s.ticker} onClick={()=>toggle(s.ticker)} style={{padding:"7px 9px",borderRadius:6,background:inP?"#1a1f2e":"#111420",border:`1px solid ${inP?col+"55":"#ffffff08"}`,cursor:"pointer",transition:"all 0.1s",display:"flex",alignItems:"center",gap:6}}>
                      <span style={{width:7,height:7,borderRadius:"50%",background:col,flexShrink:0,boxShadow:inP?`0 0 6px ${col}`:""}}/>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{display:"flex",alignItems:"baseline",gap:3,flexWrap:"wrap"}}>
                          <span style={{fontFamily:"monospace",fontSize:11,fontWeight:700,color:inP?"#f0e6cc":"#9aacbc"}}>{s.ticker}</span>
                          {T212_PIE.includes(s.ticker)&&<span style={{fontSize:7,color:"#d4a853"}}>t212</span>}
                          {GAP_FILLERS.includes(s.ticker)&&<span style={{fontSize:7,color:"#e87ec8"}}>gap</span>}
                          {REDDIT_META.includes(s.ticker)&&<span style={{fontSize:7,color:"#ff6b9d"}}>r/div</span>}
                          {isW&&<span style={{fontSize:7,color:RISK_COLOR[s.risk||"med"]}}>{s.risk}</span>}
                          <span style={{fontSize:7,color:taxCol}}>●</span>
                        </div>
                        <div style={{fontSize:9,color:"#5a6a7a",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.name}{s.note?` · ${s.note}`:""}</div>
                      </div>
                      <div style={{textAlign:"right",flexShrink:0}}>
                        <div style={{fontFamily:"monospace",fontSize:11,color:isW?"#ff8c42":"#5fc8a8",fontWeight:700}}>{s.yield}%</div>
                        {inP&&allocMode!=="equal"&&<div style={{fontSize:8,color:"#d4a853",fontFamily:"monospace"}}>{wPct}%</div>}
                        <div style={{fontSize:8,color:"#5a6a7a",fontFamily:"monospace"}}>{isW?"52×/yr":s.freq.slice(0,5)}</div>
                      </div>
                      <div style={{width:14,height:14,borderRadius:"50%",border:`1.5px solid ${inP?"#5fc8a8":"#3a4a5a"}`,background:inP?"#5fc8a8":"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        {inP&&<span style={{color:"#0d0f14",fontSize:9,fontWeight:700}}>✓</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
