// Top-bar reports (this fork): click a Group figure in the top bar for a Civ-style dropdown with its
// definition, what makes it up, and country / site leaderboards.
//
// The first half is pure data (statDefs, buildReport): plain objects from nation.json, states.json and cities.json,
// no DOM, so it is easy to check from the console (`window.__app.reports`). The second half renders.
//
// Every figure the report shows beside the total is the selected fiscal year's. main.js applyYear() puts that
// year's totals and segment figures into `nation`; history.json holds the Group's other series per fiscal year and
// the staff by area; `cities` are the sites of that year (state.cities), so the site leaderboards rank what is on
// the map. nation.extra's staff, beet, greenhouse-gas and previous-year figures describe the latest report only:
// they stand in for a figure while that report's year is shown, and for no other.
import { compact, decimal, esc, int } from "../format.js";
import { hasIcon } from "../icons.js";
import { icon, glyph } from "./icon.js";
import { pick, t, nf } from "../i18n.js";
import { cityName, segmentName } from "./site.js";

const TOP = 8;
// A related map lens for some reports (shown only when lenses.json has it).
const LENS_FOR = { population: "site_distance", food: "beet_area", production: "beet_production" };
// The advisor dashboard (ext/advisors) that explores each report further; buttons show only when the advisors
// extension is installed.
const ADVISOR_FOR = {
  population: [{ id: "people" }],
  food: [{ id: "agriculture" }],
  production: [{ id: "agriculture" }, { id: "market" }],
  gold: [{ id: "economy" }],
  science: [{ id: "knowledge" }],
  climate: [{ id: "climate" }],
  dividend: [{ id: "economy" }],
};
const advisorApp = () => (typeof window !== "undefined" && window.__app?.hasMode?.("advisor") ? window.__app : null);

const fin = Number.isFinite;
const ratio = (a, b) => (fin(a) && fin(b) && b > 0 ? a / b : null);
export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${decimal(Math.abs(g * 100).toFixed(d))}%` : "–");

// Counts to three significant figures (leaderboards: 1.12M vs 1.11M rather than 1.1M twice).
export function count3(n) {
  if (!fin(n)) return "–";
  const a = Math.abs(n);
  const sig = (d, unit) => decimal((n / d).toFixed(a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2)) + unit;
  if (a >= 1e12) return sig(1e12, "T");
  if (a >= 1e9) return sig(1e9, "B");
  if (a >= 1e6) return sig(1e6, "M");
  if (a >= 1e4) return sig(1e3, "K");
  return int(n);
}

const euros = (m) => (fin(m) ? `€${compact(m * 1e6)}` : "–"); // millions of euro → "€8.35B"; not published → a dash
const tonnes = (t_) => (fin(t_) ? `${compact(t_)} t` : "–");

// Formats a value of a stat by its unit (nation.json `yields[].unit`).
export function fmtStat(def, v) {
  if (!fin(v)) return "–";
  switch (def.unit) {
    case "EUR": return "€" + compact(v);
    case "EUR/share": return "€" + decimal(v.toFixed(2));
    case "t": return compact(v) + " t";
    case "rate": return decimal((v * 100).toFixed(1)) + "%";
    default: return compact(v);
  }
}

// Every top-bar stat in display order: the yields from nation.json (population first).
export function statDefs(nation) {
  return (nation?.yields || []).map((y) => ({
    key: y.key,
    label: pick(y, "label"),
    label_de: y.label_de || y.label,
    name: pick(y, "label"),
    color: y.color,
    yield: y,
    unit: y.unit,
    description: pick(y, "description"),
    description_de: y.description_de || "",
    source: nation?.vintage || "",
    value: y.key === "population" ? nation?.nation?.population ?? null : nation?.nation?.yields?.[y.key] ?? null,
  }));
}

// Areas the leaderboards rank: countries (index into states.json = world.json states) and sites (cities.json), in
// the interface language.
function areas(states, cities) {
  const st = (Array.isArray(states) ? states : [])
    .map((o, i) => (o ? { kind: "state", ref: i, name: pick(o, "name") || o.abbr || "?", sub: o.abbr || "", o } : null))
    .filter(Boolean);
  const metros = (Array.isArray(cities) ? cities : [])
    .filter((c) => c && c.cell != null)
    .map((c) => ({ kind: "city", ref: c.id, name: cityName(c), sub: (c.states || []).join("–"), o: c }));
  return { st, metros };
}

// Top TOP rows by valueOf(o); null values are skipped. opts: {asc, fmt, exact (full-precision text for the tooltip), subOf}
function rank(list, valueOf, { asc = false, fmt = count3, exact = int, subOf = null } = {}) {
  return list
    .map((r) => ({ r, v: valueOf(r.o) }))
    .filter((x) => fin(x.v))
    .sort((a, b) => (asc ? a.v - b.v : b.v - a.v))
    .slice(0, TOP)
    .map(({ r, v }, i) => ({ rank: i + 1, kind: r.kind, ref: r.ref, name: r.name, sub: subOf ? subOf(r.o) : r.sub, value: v, text: fmt(v), exact: exact ? exact(v) : "" }));
}

/**
 * The report for one stat, as plain data:
 * {key, def, total, totalText, context: [str], definition, source,
 *  breakdown: {title, note, groups: [{title, rows: [{label, full, iconId, emoji, value, text, sub, tone, strong}]}], collapseAfter} | null,
 *  boards: {note, modes: [{id, label, hint, states: [row], metros: [row]}]},   row: {rank, kind, ref, name, sub, value, text}
 *  lens: {id, name} | null}
 */
export function buildReport(key, { nation, states, cities, lenses, history } = {}) {
  const def = statDefs(nation).find((d) => d.key === key);
  if (!def) return null;
  const n = nation.nation || {};
  const x = nation.extra || {};
  const { st, metros } = areas(states, cities);
  const fmt = (v) => fmtStat(def, v);
  const rep = {
    key, def, total: def.value, totalText: fmt(def.value), context: [], definition: def.description, source: def.source,
    breakdown: null, boards: { note: "", statesNote: "", modes: [] }, lens: null,
  };
  const lensId = LENS_FOR[key];
  const lens = lensId && Array.isArray(lenses) ? lenses.find((l) => l.id === lensId) : null;
  if (lens) rep.lens = { id: lens.id, name: pick(lens, "name"), unit: pick(lens, "unit") || "", vintage: "" };

  // The Group's series of the selected fiscal year (a value the report of that year does not state is null), and the
  // nation.extra figures, which are the latest report's.
  const H = history && Array.isArray(history.years) ? history : null;
  const idx = H ? Math.max(0, H.years.indexOf(nation.fy)) : -1;
  const latest = !H || idx === H.years.length - 1;
  const series = (name, at = idx) => {
    const s = H?.series?.[name];
    const scope = s && Object.keys(s)[0];
    return scope && at >= 0 ? s[scope][at] ?? null : null;
  };
  const extra = (v) => (latest && fin(v) ? v : null);
  const area = H?.staff_by_area?.[nation.fy] || null;
  const countryName = (abbr) => pick((Array.isArray(states) ? states : []).find((o) => o && o.abbr === abbr) || {}, "name") || abbr;

  const fy = nation.fy || "";
  switch (key) {
    case "population": {
      const headcount = extra(x.staff?.headcount), rdStaff = extra(x.staff?.rd);
      if (headcount != null && rdStaff != null) rep.context.push(t("{} people in total (headcount), {} of them in research and development", [nf(headcount), nf(rdStaff)]));
      const parts = [
        ["germany", () => countryName("DE")],
        ["eastern_europe", () => t("Eastern Europe")],
        ["other_eu", () => t("other EU countries")],
        ["abroad", () => t("outside the EU")],
        ["other_countries", () => t("outside the EU")],
      ].map(([k, label]) => [label, area?.[k]]).filter(([, v]) => fin(v));
      if (parts.length) rep.context.push(parts.map(([label, v]) => `${label()}: ${nf(v)}`).join(" · "));
      const segs = x.segments || {};
      const rows = Object.keys(SEGMENT_METRIC).filter((k) => fin(segs[k]?.employees)).map((k) => {
        const s = ratio(segs[k].employees, rep.total);
        return { label: segmentName(k), iconId: SEGMENT_METRIC[k], emoji: "•", value: segs[k].employees, text: nf(segs[k].employees), sub: s != null ? t("{} of the Group", [pctText(s)]) : "" };
      });
      if (rows.length) rep.breakdown = { title: t("Employees by segment (full-time equivalents)"), groups: [{ rows }] };
      // "Most sites": the sites of the selected fiscal year, counted by their country — the directory's all-years
      // counts would rank Poland's 14 in a year the Group had none there.
      const byState = new Map();
      for (const c of metros) for (const ab of c.o.states || []) byState.set(ab, (byState.get(ab) || 0) + 1);
      rep.boards.modes = [
        { id: "sites", label: t("Most sites"), hint: t("Group production, research and administrative sites on the map in this fiscal year."), states: rank(st, (o) => byState.get(o.abbr) ?? null), metros: rank(metros, (c) => c.size) },
        { id: "staff", label: t("Most staff"), hint: t("Group staff by country, where the annual report states it."), states: rank(st, (o) => (o.abbr === "DE" ? area?.germany ?? null : null)), metros: [] },
      ];
      break;
    }
    case "food": {
      const areaHa = series("beet_area") ?? extra(x.beet?.area_ha);
      const yieldHa = series("beet_yield") ?? extra(x.beet?.yield_t_ha);
      const days = series("campaign_days") ?? extra(x.beet?.campaign_days);
      const bits = [areaHa != null ? t("{} ha of beet", [nf(areaHa)]) : "", yieldHa != null ? t("{} t/ha", [nf(yieldHa, 1)]) : "", days != null ? t("{} campaign days", [nf(days)]) : ""].filter(Boolean);
      if (bits.length) rep.context.push(bits.join(" · "));
      rep.boards.modes = [{ id: "abs", label: t("Most beet"), hint: t("Sugar beet harvested in the country (Eurostat, latest year)."), states: rank(st, (o) => o.yields?.food, { fmt: tonnes }), metros: [] }];
      break;
    }
    case "production": {
      // Sugar content: the sugar segment's figure of the selected fiscal year.
      const content = series("sugar_content") ?? extra(x.beet?.sugar_content_pct);
      if (fin(n.yields?.food) && fin(n.yields?.production)) rep.context.push(t("{} of the beet's weight{}", [pctText(n.yields.production / n.yields.food), content != null ? " " + t("({}% sugar content)", [nf(content, 1)]) : ""]));
      rep.boards.modes = [{ id: "abs", label: t("Most sugar"), hint: t("White-sugar equivalent of the beet harvested in the country (Eurostat: beet × sugar content)."), states: rank(st, (o) => o.yields?.production, { fmt: tonnes }), metros: [] }];
      break;
    }
    case "gold": {
      // The Group's operating EBITDA and operating result of that fiscal year, as its report states them — not the
      // sum of whichever segments are listed (two missing figures summed to "€0 · €0", and before 2005/06 the split
      // the reports print is no segment figure at all). One the report does not state is a dash.
      const ebitda = series("ebitda"), result = series("operating_result");
      if (ebitda != null || result != null) rep.context.push(t("Operating EBITDA {} · operating result {}{}", [euros(ebitda), euros(result), fy ? t(", fiscal year {}", [fy]) : ""]));
      const segs = x.segments || {};
      const rows = Object.keys(SEGMENT_METRIC).filter((k) => fin(segs[k]?.revenues)).map((k) => {
        const s = ratio(segs[k].revenues * 1e6, rep.total); // segment figures are in millions of euro, the total in euro
        return { label: segmentName(k), iconId: SEGMENT_METRIC[k], emoji: "•", value: segs[k].revenues * 1e6, text: euros(segs[k].revenues), sub: s != null ? t("{} of revenues", [pctText(s)]) : "" };
      });
      if (rows.length) rep.breakdown = { title: t("Revenues by segment"), groups: [{ rows }] };
      rep.boards.modes = [
        { id: "abs", label: t("Largest economies"), hint: t("GDP of the country (Eurostat, current prices)."), states: rank(st, (o) => o.yields?.gold, { fmt: (v) => euros(v / 1e6) }), metros: [] },
        { id: "regions", label: t("Site regions"), hint: t("GDP of the NUTS-2 region around each site (Eurostat, current prices)."), states: [], metros: rank(metros, (c) => c.gdp, { fmt: (v) => euros(v / 1e6) }) },
      ];
      break;
    }
    case "science": {
      // The R&D staff is published for the latest report only; the costs are the top-bar figure of the year.
      const rdStaff = extra(x.staff?.rd);
      if (rdStaff != null) rep.context.push(t("{} people work in research and development", [nf(rdStaff)]));
      rep.boards.modes = [{ id: "rd", label: t("Research sites"), hint: t("Group sites with research and development on location, by size."), states: [], metros: rank(metros, (c) => (c.plants || []).some((p) => p.has_rd) ? c.size : null) }];
      break;
    }
    case "climate": {
      // Scope 1 and 2 separately, and the change since the base year, are published for the latest report only; the
      // top bar's total is the selected year's.
      const ghg = x.ghg || {};
      const scope1 = extra(ghg.scope1), scope2 = extra(ghg.scope2_market);
      if (scope1 != null && scope2 != null) rep.context.push(t("Scope 1 {} t · scope 2 (market-based) {} t CO2e", [nf(scope1), nf(scope2)]));
      const now = scope1 != null && scope2 != null ? scope1 + scope2 : null;
      const base = fin(extra(ghg.base_scope1)) && fin(extra(ghg.base_scope2_market)) ? ghg.base_scope1 + ghg.base_scope2_market : null;
      if (now > 0 && base > 0) rep.context.push(t("{} since {}", [signedPct(now / base - 1), ghg.base_year || t("the base year")]));
      break;
    }
    case "dividend": {
      // The previous year's dividend from the series, where the series has that year (it starts in 1989/90).
      const prev = H && idx > 0 ? series("dividend", idx - 1) : null;
      if (prev != null) rep.context.push(t("Previous year ({}): €{}", [H.years[idx - 1], decimal(prev.toFixed(2))]));
      break;
    }
    default:
      break;
  }
  // A ranking with nothing to rank in this fiscal year is not offered.
  rep.boards.modes = rep.boards.modes.filter((m) => m.states.length || m.metros.length);
  return rep;
}

const pctText = (s) => `${decimal((s * 100).toFixed(1))}%`;
// The top-bar icon of the segment a breakdown row belongs to.
const SEGMENT_METRIC = { sugar: "y-food", special: "y-production", cropenergies: "r-hydro", starch: "y-food", fruit: "y-culture" };

// ---------------------------------------------------------------------------------------------------------------
// DOM

const defIcon = (def, size) => (def.yield ? glyph(def.yield, size) : icon(def.iconId, def.emoji, { size }));

function barsHtml(bd, expanded) {
  const all = bd.groups.flatMap((g) => g.rows);
  const max = Math.max(0, ...all.map((r) => Math.abs(r.value)));
  let shown = 0;
  const limit = bd.collapseAfter && !expanded ? bd.collapseAfter : Infinity;
  const groups = bd.groups
    .map((g) => {
      const rows = g.rows
        .filter(() => shown++ < limit)
        .map((r) => {
          const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
          const ic = r.iconId || r.emoji ? `<span class="yr-bic" aria-hidden="true">${icon(r.iconId, r.emoji, { size: 15 })}</span>` : "";
          const tip = [r.full || r.label, r.sub, r.text].filter(Boolean).join(" · ");
          return `<div class="yr-bar${r.strong ? " strong" : ""}${ic ? "" : " noic"}" title="${esc(tip)}">
            ${ic}<span class="yr-bl">${esc(r.label)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
            <span class="yr-bv${r.tone ? " " + r.tone : ""}">${esc(r.text)}</span>
            <span class="yr-track"><i class="${r.tone || ""}" style="width:${w.toFixed(1)}%"></i></span></div>`;
        })
        .join("");
      if (!rows) return "";
      return `${g.title ? `<h4>${esc(g.title)}</h4>` : ""}${rows}`;
    })
    .join("");
  const more = bd.collapseAfter && all.length > bd.collapseAfter
    ? `<button class="yr-more" data-more aria-expanded="${expanded}">${expanded ? esc(t("Show fewer")) : esc(t("Show all {}", [all.length]))}</button>` : "";
  return groups + more;
}

function boardHtml(rows) {
  if (!rows?.length) return `<p class="muted yr-empty">${esc(t("No data."))}</p>`;
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.value)));
  return `<ol class="yr-list">${rows
    .map((r) => {
      const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
            const tip = t("Open {}", [r.name]) + (r.exact && r.exact !== r.text ? ` (${r.exact})` : "");
      return `<li><button class="yr-row" data-kind="${r.kind}" data-ref="${esc(r.ref)}" title="${esc(tip)}">
        <span class="yr-rk">${r.rank}</span>
        <span class="yr-nm">${esc(r.name)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
        <span class="yr-v">${esc(r.text)}</span>
        <span class="yr-track"><i style="width:${w.toFixed(1)}%"></i></span></button></li>`;
    })
    .join("")}</ol>`;
}

/**
 * Wire the top-bar buttons (rendered by topbar.js with data-report="<key>") to the dropdown #yield-report.
 * opts: {nation, states, cities (every site, for the rows), lenses (array), lensVintage,
 *        citiesOfYear() → the sites of the selected fiscal year, history() → history.json,
 *        onState(index), onCity(city), onLens(lensId)}
 */
export function initYieldReports(opts) {
  const bar = document.getElementById("yields");
  const pop = document.getElementById("yield-report");
  const none = { open() {}, close() {}, toggle() {}, get isOpen() { return false; }, build: () => null };
  if (!bar || !pop) return none;
  const data = { nation: opts.nation, states: opts.states, cities: opts.cities, lenses: opts.lenses, lensVintage: opts.lensVintage };
  const cityById = new Map((opts.cities || []).map((c) => [String(c.id), c]));
  const cache = new Map();
  const build = (key) => {
    if (!cache.has(key)) cache.set(key, buildReport(key, { ...data, cities: opts.citiesOfYear?.() || data.cities, history: opts.history?.() || null }));
    return cache.get(key);
  };
  // The report is rebuilt for every fiscal year; a control inside it that had the focus (a mode button, the close
  // button) would go with the old markup and the focus fall to <body>. It is found again by what it is and does.
  function focusAgain() {
    const a = document.activeElement;
    if (!a || !pop.contains(a)) return null;
    const sel = a.tagName.toLowerCase() + Object.keys(a.dataset).sort().map((k) => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join("")
      + [...a.classList].map((c) => `.${CSS.escape(c)}`).join("");
    // Looked up after the rebuild: the control that had the focus is a detached node by then.
    return () => (pop.querySelector(sel) || pop).focus({ preventScroll: true });
  }
  let current = null; // {key, btn, rep}
  let tab = opts.states?.length ? "states" : "metros"; // remembered across reports
  let mode = "abs";
  let expanded = false;

  const buttons = () => [...bar.querySelectorAll("[data-report]")];
  const isMobile = () => matchMedia("(max-width: 700px)").matches;

  function position() {
    if (!current) return;
    const top = document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 40;
    pop.style.top = Math.round(top) + (isMobile() ? 0 : 6) + "px";
    if (isMobile()) {
      pop.style.left = "";
      return;
    }
    const r = current.btn.getBoundingClientRect();
    const w = pop.offsetWidth || 440;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left - 14));
    pop.style.left = Math.round(left) + "px";
  }

  function render() {
    const { rep } = current;
    const def = rep.def;
    const modes = rep.boards.modes;
    if (!modes.some((m) => m.id === mode)) mode = modes[0]?.id || "abs";
    const m = modes.find((x) => x.id === mode);
    const hasStates = modes.some((x) => x.states.length), hasMetros = modes.some((x) => x.metros.length);
    if (tab === "states" && !hasStates && hasMetros) tab = "metros";
    pop.style.setProperty("--yc", def.color || "var(--gold-bright)");
    pop.innerHTML = `
      <div class="yr-head">
        <span class="yr-ic" style="color:${esc(def.color)}">${defIcon(def, 26)}</span>
        <div class="yr-titles"><div class="yr-kind">${esc(t("Group report"))}</div><h2 id="yr-title">${esc(def.name)}</h2></div>
        <button class="icon-btn yr-close" aria-label="${esc(t("Close report (Esc)"))}" title="${esc(t("Close (Esc)"))}">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="yr-total"><b style="color:${esc(def.color)}">${esc(rep.totalText)}</b>
        ${rep.context.length ? `<ul class="yr-ctx">${rep.context.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
      ${rep.definition ? `<p class="yr-def">${esc(rep.definition)}</p>` : ""}
      ${rep.source ? `<div class="yr-src">${esc(t("Source: {}", [rep.source]))}</div>` : ""}
      ${rep.breakdown ? `<section class="yr-sec"><h3>${esc(rep.breakdown.title)}</h3>
        ${rep.breakdown.note ? `<p class="yr-note">${esc(rep.breakdown.note)}</p>` : ""}
        <div class="yr-bars">${barsHtml(rep.breakdown, expanded)}</div></section>` : ""}
      ${modes.length ? `<section class="yr-sec"><h3>${esc(t("Leaderboards"))}</h3>
        <div class="yr-controls">
          <div class="yr-tabs" role="tablist" aria-label="${esc(t("Levels"))}">
            <button role="tab" id="yr-tab-states" data-tab="states" aria-controls="yr-board" aria-selected="${tab === "states"}" tabindex="${tab === "states" ? 0 : -1}" ${hasStates ? "" : "disabled"}>${esc(t("Countries"))}</button>
            <button role="tab" id="yr-tab-metros" data-tab="metros" aria-controls="yr-board" aria-selected="${tab === "metros"}" tabindex="${tab === "metros" ? 0 : -1}" ${hasMetros ? "" : "disabled"}>${esc(t("Sites"))}</button>
          </div>
          ${modes.length > 1 ? `<div class="yr-modes" role="group" aria-label="${esc(t("Ranking"))}">${modes
            .map((x) => `<button data-mode="${x.id}" aria-pressed="${x.id === mode}">${esc(x.label)}</button>`).join("")}</div>` : ""}
        </div>
        <p class="yr-note yr-hint">${esc(hintText(m))}</p>
        <div id="yr-board" role="tabpanel" aria-labelledby="yr-tab-${tab}">${boardHtml(m?.[tab])}</div></section>` : ""}
      ${rep.lens ? `<div class="yr-foot"><p class="yr-note yr-lens-note">${esc(t("Related measure, not this total: {}.", [pick(rep.lens, "unit") || pick(rep.lens, "name")]))}</p>
        <button class="btn yr-lens" data-lens="${esc(rep.lens.id)}">${icon("layers", "🗺️", { size: 14 })}${esc(t("Related map: {} lens", [pick(rep.lens, "name")]))}</button></div>` : ""}
      ${advisorButtons(rep.key)}`;
  }

  // "Open advisor" buttons (ext/advisors): a full dashboard on the report's subject, named as the advisors name it.
  function advisorButtons(key) {
    const app = advisorApp();
    const list = app ? ADVISOR_FOR[key] || [] : [];
    if (!list.length) return "";
    const name = (id) => pick((app.advisors?.list || []).find((a) => a.id === id) || {}, "name") || id;
    return `<div class="yr-foot yr-adv">${list.map((a) => {
      const n = name(a.id);
      return `<button class="btn yr-advisor" data-advisor="${esc(a.id)}" title="${esc(t("Open the {} advisor: charts, tables and the map linked together", [n]))}">${icon("g-people", "👥", { size: 14 })}${esc(t("Open advisor: {}", [n]))}</button>`;
    }).join("")}</div>`;
  }

  // The ranking's hint, plus (on the States tab) which states are ranked.
  function hintText(m) {
    const parts = [m?.hint || ""];
    if (tab === "states" && current.rep.boards.statesNote) parts.push(current.rep.boards.statesNote);
    return parts.filter(Boolean).join(" ");
  }

  // Re-render the leaderboard only (keeps focus on the control that changed it).
  function renderBoard() {
    const m = current.rep.boards.modes.find((x) => x.id === mode);
    pop.querySelectorAll("[data-tab]").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    pop.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    const hint = pop.querySelector(".yr-hint");
    if (hint) hint.textContent = hintText(m);
    const board = pop.querySelector("#yr-board");
    if (board) {
      board.setAttribute("aria-labelledby", `yr-tab-${tab}`);
      board.innerHTML = boardHtml(m?.[tab]);
    }
  }

  function open(key, btn) {
    const rep = build(key);
    if (!rep) return;
    if (current && current.btn !== btn) current.btn.setAttribute("aria-expanded", "false");
    if (!current || current.key !== key) {
      expanded = false;
      mode = "abs"; // each report opens on its main ranking; the States / Metros tab is remembered
    }
    current = { key, btn, rep };
    for (const b of buttons()) b.classList.toggle("open", b === btn);
    btn.setAttribute("aria-expanded", "true");
    pop.setAttribute("aria-labelledby", "yr-title");
    render();
    pop.hidden = false;
    pop.scrollTop = 0;
    position();
    // Keep the anchor visible when the bar has scrolled (narrow screens).
    btn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    pop.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!current) return;
    // The bar's buttons are rebuilt for every fiscal year: the report's anchor is the button as it is now.
    const btn = buttons().find((b) => b.dataset.report === current.key) || current.btn;
    btn.setAttribute("aria-expanded", "false");
    btn.classList.remove("open");
    current = null;
    pop.hidden = true;
    pop.innerHTML = "";
    if (restoreFocus && document.contains(btn)) btn.focus();
  }

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-report]");
    if (!btn) return;
    if (current?.btn === btn) close();
    else open(btn.dataset.report, btn);
  });

  pop.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || !current) return;
    if (t.classList.contains("yr-close")) return close();
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      return renderBoard();
    }
    if (t.dataset.mode) {
      mode = t.dataset.mode;
      return renderBoard();
    }
    if (t.hasAttribute("data-more")) {
      expanded = !expanded;
      const bars = pop.querySelector(".yr-bars");
      if (bars) bars.innerHTML = barsHtml(current.rep.breakdown, expanded);
      pop.querySelector("[data-more]")?.focus();
      return;
    }
    if (t.dataset.advisor) {
      const app = advisorApp();
      const params = { id: t.dataset.advisor, ...(t.dataset.industry ? { industry: t.dataset.industry } : {}) };
      close(false);
      return app?.setMode("advisor", params);
    }
    if (t.dataset.lens) {
      const id = t.dataset.lens;
      close();
      return opts.onLens?.(id);
    }
    if (t.dataset.kind === "state") {
      close(false);
      return opts.onState?.(Number(t.dataset.ref));
    }
    if (t.dataset.kind === "city") {
      const city = cityById.get(t.dataset.ref);
      if (!city) return close();
      close(false);
      return opts.onCity?.(city);
    }
  });

  // The report is a non-modal popover that logically follows its stat button: Shift+Tab from its first control
  // goes back to the button, Tab past its last control closes it and moves on to whatever follows the button.
  const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
  const visible = (el) => el.getClientRects().length > 0 && !el.closest("[hidden]");
  pop.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || !current) return;
    const inside = [...pop.querySelectorAll(FOCUSABLE)].filter(visible);
    const first = inside[0], last = inside.at(-1);
    if (e.shiftKey && (e.target === pop || e.target === first)) {
      e.preventDefault();
      current.btn.focus();
    } else if (!e.shiftKey && (e.target === last || !inside.length)) {
      const all = [...document.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !pop.contains(el));
      const next = all[all.indexOf(current.btn) + 1];
      e.preventDefault();
      close(!next);
      next?.focus();
    }
  });
  // From the button, Tab goes into the open report rather than to the next stat.
  bar.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !current || e.target !== current.btn) return;
    const first = [...pop.querySelectorAll(FOCUSABLE)].find(visible);
    if (!first) return;
    e.preventDefault();
    first.focus();
  });
  // Focus moving anywhere else (search via "/" or Cmd+K, the share button, Tab elsewhere) closes the report, so
  // only one popover is ever open.
  document.addEventListener("focusin", (e) => {
    if (current && !pop.contains(e.target) && e.target !== current.btn) close(false);
  });

  // Tabs: arrow keys move between them (WAI-ARIA tabs pattern).
  pop.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("[role=tab]");
    if (!t || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...pop.querySelectorAll("[role=tab]:not([disabled])")];
    let i = tabs.indexOf(t);
    if (i < 0 || tabs.length < 2) return;
    i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault();
    tab = tabs[i].dataset.tab;
    renderBoard();
    tabs[i].focus();
  });

  document.addEventListener("pointerdown", (e) => {
    if (current && !pop.contains(e.target) && !e.target.closest?.("[data-report]")) close(false);
  });
  window.addEventListener("resize", position);
  bar.addEventListener("scroll", position, { passive: true });
  document.getElementById("topbar")?.addEventListener("scroll", position, { passive: true });

  return {
    open(key) {
      const btn = buttons().find((b) => b.dataset.report === key);
      if (btn) open(key, btn);
    },
    close,
    toggle(key) {
      if (current?.key === key) close();
      else this.open(key);
    },
    build,
    /** Forget the cached reports (the figures changed: another fiscal year) and redraw an open one — with the control that had the focus. */
    refresh() {
      cache.clear();
      if (!current) return;
      const again = focusAgain();
      const top = pop.scrollTop;
      render();
      pop.scrollTop = top;
      again?.();
    },
    get isOpen() { return !!current; },
    get key() { return current?.key ?? null; },
  };
}
