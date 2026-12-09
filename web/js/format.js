/** The number format of the interface language: German writes 11.988 and 22,3, English 11,988 and 22.3. */
export const locale = () => (document.documentElement.lang === "de" ? "de-DE" : "en-US");
/** A number the way the interface language writes it, with at most `digits` decimals. */
export const num = (n, digits = 0) => (n == null || !Number.isFinite(Number(n)) ? "–" : Number(n).toLocaleString(locale(), { maximumFractionDigits: digits }));
// toFixed() always writes a decimal point; the interface language decides whether it stays one.
export const decimal = (s) => (locale() === "de-DE" ? s.replace(".", ",") : s);
// Compact thousands and millions: K / M / B / T in English (18.4K), Tsd. / Mio. / Mrd. / Bio. in German with a
// narrow space before them (18,4 Tsd.).
export const ABBREV = () => (locale() === "de-DE" ? { K: "Tsd.", M: "Mio.", B: "Mrd.", T: "Bio.", space: "\u202f" } : { K: "K", M: "M", B: "B", T: "T", space: "" });
const withUnit = (text, suffix) => text + ABBREV().space + ABBREV()[suffix];

// n / d with `digits` decimals and the unit's suffix; null when rounding reaches 1,000 of that unit (999,999 K
// is a million), so the caller goes on with the next unit.
const unit = (n, d, digits, suffix) => {
  let s = (n / d).toFixed(digits);
  if (digits === 1 && s.endsWith(".0")) s = s.slice(0, -2); // a whole number never shows ".0"
  return Math.abs(parseFloat(s)) >= 1000 ? null : withUnit(decimal(s), suffix);
};
export function compact(n) {
  if (n == null || !Number.isFinite(Number(n))) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return withUnit(decimal((n / 1e12).toFixed(a >= 1e13 ? 1 : 2)), "T");
  if (a >= 1e9) return unit(n, 1e9, a >= 1e11 ? 0 : 1, "B") || withUnit(decimal((n / 1e12).toFixed(1)), "T");
  if (a >= 1e6) return unit(n, 1e6, a >= 1e8 ? 0 : 1, "M") || unit(n, 1e9, 0, "B") || withUnit(decimal((n / 1e12).toFixed(1)), "T");
  if (a >= 1e3) return unit(n, 1e3, a >= 1e5 ? 0 : 1, "K") || unit(n, 1e6, 0, "M") || unit(n, 1e9, 0, "B") || withUnit(decimal((n / 1e12).toFixed(1)), "T");
  return a >= 100 || Number.isInteger(n) ? String(Math.round(n)) : decimal(n.toFixed(1)); // 73, 0.5
}

export const money = (n) => (n == null ? "–" : "$" + compact(n));
export const dollars = (n) => (n == null ? "–" : "$" + int(n));
export const int = (n) => (n == null || !Number.isFinite(Number(n)) ? "–" : Math.round(n).toLocaleString(locale()));
/** Billions of euro the way the language writes them: €99.2bn in English, €99,2 Mrd. in German. */
export const eurBn = (v, digits = 1) => (v == null || Number.isNaN(v) ? null : `€${num(v / 1e9, digits)}${locale() === "de-DE" ? " Mrd." : "bn"}`);
/** Millions of euro, signed, the one way the language writes them (dashboards, key figures, charts): €8,352m and −€177m
 *  in English, 8.352 Mio. € and −177 Mio. € in German — a minus sign before the amount, never a hyphen after the unit.
 *  null and NaN read "–": a figure a source does not publish is not shown as an amount. */
export const eurM = (v, digits = 0) => (v == null || !Number.isFinite(Number(v)) ? "–" : `${v < 0 ? "−" : ""}${locale() === "de-DE" ? `${num(Math.abs(v), digits)} Mio. €` : `€${num(Math.abs(v), digits)}m`}`);
/** The unit of those millions for a label: "(€m)" in English, "(Mio. €)" in German. */
export const eurMUnit = () => (locale() === "de-DE" ? "Mio. €" : "€m");
/** A date of the data (YYYY-MM-DD, YYYY-MM or YYYY) in words of the interface language: 28 February 2026. */
export const dateWords = (iso) => {
  const [y, m, d] = String(iso ?? "").split("-").map(Number);
  if (!y || !m) return String(iso ?? "");
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString(locale(), { year: "numeric", month: "long", ...(d ? { day: "numeric" } : {}), timeZone: "UTC" });
};
export const pct = (x, d = 1) => (x == null || !Number.isFinite(Number(x)) ? "–" : decimal((x * 100).toFixed(d)) + "%");

export function yieldValue(y, v) {
  return y.unit === "usd" ? money(v) : compact(v);
}

export function popShort(n) {
  const u = ABBREV();
  const sp = u.space;
  if (n >= 1e7) return int(n / 1e6) + sp + u.M;
  if (n >= 1e6) return decimal((n / 1e6).toFixed(1)) + sp + u.M;
  return int(n / 1e3) + sp + u.K;
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
