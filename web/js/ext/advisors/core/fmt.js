// Number formatting for the advisor kit, built on web/js/format.js.
// Formats follow lenses.json / counties.json: int | usd | pct (0..1 fraction) | float | minutes | years | km2 | text,
// plus a few of our own: money (compact $), signed (signed %), lq (×1.23), mw, count, ratio (×4.2), and this fork's
// eur (€67,300) and tonnes (24.8M t).
import { ABBREV, compact, decimal, dollars, int, locale, money, pct } from "../../../format.js";
import { fin } from "./util.js";

export { compact, dollars, int, money, pct };

export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${decimal(Math.abs(g * 100).toFixed(d))}%` : "–");

// Counts to three significant figures (1.12M vs 1.11M rather than 1.1M twice).
export function count3(n) {
  if (!fin(n)) return "–";
  const a = Math.abs(n);
  const ab = ABBREV();
  const sig = (d, unit) => decimal((n / d).toFixed(a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2)) + ab.space + ab[unit];
  if (a >= 1e12) return sig(1e12, "T");
  if (a >= 1e9) return sig(1e9, "B");
  if (a >= 1e6) return sig(1e6, "M");
  if (a >= 1e4) return sig(1e3, "K");
  return int(n);
}

export const mw = (v) => (fin(v) ? (Math.abs(v) >= 10000 ? `${decimal((v / 1000).toFixed(v >= 1e5 ? 0 : 1))} GW` : `${int(v)} MW`) : "–");

/** Full-ish text for a value in a given format (tables, tooltips). */
export function fmtValue(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  switch (format) {
    case "int": case "count": return Math.abs(v) >= 1e6 ? count3(v) : int(v);
    case "usd": return Math.abs(v) >= 1e6 ? money(v) : dollars(v);
    case "money": return money(v);
    case "pct": return pct(v);
    case "signed": return signedPct(v);
    case "lq": return `×${decimal(v.toFixed(2))}`;
    case "ratio": return `×${decimal(v.toFixed(1))}`;
    case "minutes": return `${decimal(v.toFixed(1))} min`;
    case "years": return `${decimal(v.toFixed(1))}${locale() === "de-DE" ? " J." : " yrs"}`;
    case "km2": return `${int(v)} km²`;
    case "mw": return mw(v);
    case "eur": return `€${int(v)}`;
    case "tonnes": return `${count3(v)} t`;
    case "float": return Math.abs(v) >= 100 ? int(v) : Math.abs(v) >= 10 ? decimal(v.toFixed(1)) : decimal(v.toFixed(2));
    default:
      if (unit === "MW") return mw(v);
      return Math.abs(v) >= 1e4 ? count3(v) : Math.abs(v) >= 100 ? int(v) : decimal(v.toFixed(2));
  }
}

/** Compact text for a table cell, so numbers fit narrow columns: $121K, 9.4M, +2.1%, 12.3%, 4,210 km². */
export function fmtCell(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  const a = Math.abs(v);
  switch (format) {
    case "int": case "count": return a >= 1e4 ? count3(v) : int(v);
    case "usd": return a >= 1e4 ? `$${count3(v)}` : dollars(v);
    case "money": return money(v);
    case "km2": return a >= 1e5 ? `${count3(v)} km²` : `${int(v)} km²`;
    case "float": return a >= 1e4 ? count3(v) : fmtValue(format, v, unit);
    default: return fmtValue(format, v, unit);
  }
}

/** Short text for axis ticks and chips. */
export function fmtShort(format, v) {
  if (!fin(v)) return "–";
  switch (format) {
    case "usd": case "money": return money(v);
    case "pct": return `${decimal(String(+(v * 100).toFixed(Math.abs(v) < 0.1 && v !== 0 ? 1 : 0)))}%`;
    case "signed": return `${v > 0 ? "+" : v < 0 ? "−" : ""}${decimal(String(+Math.abs(v * 100).toFixed(1)))}%`;
    case "lq": case "ratio": return `×${decimal(String(+v.toFixed(1)))}`;
    case "mw": return mw(v);
    case "minutes": case "years": return String(+v.toFixed(0));
    case "eur": case "tonnes": return compact(v);
    default: return Math.abs(v) >= 1000 ? compact(v) : String(+v.toPrecision(3));
  }
}

/** Parse "1.5M", "250k", "12%", "$80K", "-3%" into a number in the field's units (pct → fraction). */
export function parseNum(text, format) {
  if (text == null) return null;
  let raw = String(text).trim().replace(/^−/, "-").replace(/[€$\s]/g, "");
  // German writes 1,5 and 1.000; English 1.5 and 1,000.
  if (locale() === "de-DE") raw = raw.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  let s = raw.replace(/,/g, "");
  if (!s) return null;
  let isPct = false;
  if (s.endsWith("%")) { isPct = true; s = s.slice(0, -1); }
  const m = /^(-?\d*\.?\d+)([kmbt]?)$/i.exec(s);
  if (!m) return null;
  let v = parseFloat(m[1]) * ({ "": 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 })[m[2].toLowerCase()];
  if ((format === "pct" || format === "signed") && (isPct || Math.abs(v) > 1)) v /= 100;
  return v;
}
