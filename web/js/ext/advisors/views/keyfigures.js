// Key figures of the listed subsidiaries, the interim periods and the sustainability statement
// (web/data/europe/keyfigures.json, pipeline/build/keyfigures.py): shown in the Economy and the Climate advisor.
import { esc, fin, el as mk } from "../core/util.js"; // mk: an element — `el` is the view's host here
import { decimal, locale, eurM } from "../../../format.js";
import { nf, pick, bi, t, isDe } from "../../../i18n.js";
import { section, segmented, selectBox } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { safeUrl, segmentName } from "../../../ui/site.js";

const GROUPS = [["result", "Result"], ["balance", "Balance sheet"], ["ratios", "Ratios"], ["cash", "Cash flow and investment"], ["share", "The share"], ["climate", "Emissions and energy"],
  ["ghg", "Greenhouse gases"], ["energy", "Energy"], ["waste", "Waste"], ["water", "Water"], ["social", "Employees"]];

/** A figure with its unit, in the language of the interface; large units are scaled exactly (1 Mt = 1,000,000 t). Money is
 *  written the one way of web/js/format.js (−€80m, −80 Mio. €): a negative figure carries a minus sign before the amount. */
export function show(v, unit) {
  if (!fin(v)) return "–";
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  switch (unit) {
    case "EURm": return sign + eurM(a, 1);
    case "EUR": case "€": return `${sign}€${decimal(a.toFixed(2))}`;
    case "EURk": return sign + eurM(a / 1000, 2);
    case "%": return `${sign}${nf(a, 1)} %`;
    case "t CO2e": return a >= 1e6 ? `${sign}${nf(a / 1e6, 2)} Mt CO2e` : `${sign}${nf(a / 1e3, 0)} kt CO2e`;
    case "MWh": return a >= 1e6 ? `${sign}${nf(a / 1e6, 2)} TWh` : `${sign}${nf(a / 1e3, 0)} GWh`;
    case "million GJ": return `${sign}${nf(a, 2)} ${t("million GJ")}`;
    case "t": return a >= 1e6 ? `${sign}${nf(a / 1e6, 2)} Mt` : `${sign}${nf(a / 1e3, 0)} kt`;
    case "thousand shares": return locale() === "de-DE" ? `${sign}${nf(a / 1000, 2)} Mio. Aktien` : `${sign}${nf(a / 1000, 2)}m shares`;
    case "shares": return sign + nf(a);
    case "persons": return locale() === "de-DE" ? `${sign}${nf(a)} Personen` : `${sign}${nf(a)} persons`;
    default: return `${sign}${nf(a, 2)} ${unit}`;
  }
}

/** A link when the address is one (http(s) only: the data is curated, but a link builder does not trust a string). */
const link = (url, html) => (safeUrl(url) ? `<a class="adv-src" href="${esc(url)}" target="_blank" rel="noopener">${html}</a>` : "");

/** A compact table by year: the first cell of a row is its header (the figure's name), the rest are numbers. */
const table = (head, rows) => `<div class="kf-scroll"><table class="kf-table"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${
  rows.map((r) => `<tr>${r.map((c, k) => (k ? `<td class="n">${c}</td>` : `<th scope="row">${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;

/** The Economy advisor: the listed subsidiaries by fiscal year, and the figures within the year. */
export async function mountKeyfigures(ctx) {
  const { app, el } = ctx;
  const kf = await app.loadData("keyfigures");
  if (!kf || typeof kf !== "object") { // missing or invalid: said, not shown as a fact
    el.insertAdjacentHTML("beforeend", `<p class="adv-note pad">${esc(t("The key figures of the listed subsidiaries and the interim figures are not part of this data build."))}</p>`);
    return {};
  }
  // The file names a metric `label_en` / `label_de`; one it does not name is shown under its raw name.
  const metricLabel = (m) => bi(kf.labels?.[m] || {}, "label") || m;

  // --- the listed subsidiaries ------------------------------------------------------------------------------------
  const sets = [["agrana", "AGRANA", kf.agrana], ["subgroup", t("AGRANA subgroup"), kf.subgroup], ["cropenergies", "CropEnergies", kf.cropenergies]].filter(([, , set]) => set?.metrics && Object.keys(set.metrics).length && Array.isArray(set.years));
  if (sets.length) {
    const label = (m) => bi(m || {}, "label") || "";
    const body = section(el, { origin: "group", title: t("The listed subsidiaries"), note: t("AGRANA Beteiligungs-AG and CropEnergies AG report in their own right: AGRANA's key figures for six years, the AGRANA subgroup as the Group's report consolidates it, and CropEnergies' last annual statements. Click a year to travel there.") });
    const controls = document.createElement("div");
    controls.className = "adv-row";
    const host = document.createElement("div");
    body.append(controls, host);
    let setKey = sets[0][0];
    let metric = "revenue";
    const metricSelect = selectBox(controls, { label: t("Figure"), value: metric, options: [], onChange: (v) => { metric = v; draw(); } });
    const fill = () => {
      const set = sets.find(([k]) => k === setKey)[2];
      const groups = GROUPS.filter(([g]) => Object.values(set.metrics).some((m) => m.group === g));
      metricSelect.select.innerHTML = groups.map(([g, name]) => `<optgroup label="${esc(t(name))}">${Object.entries(set.metrics).filter(([, m]) => m.group === g)
        .map(([id, m]) => `<option value="${id}"${id === metric ? " selected" : ""}>${esc(label(m))}</option>`).join("")}</optgroup>`).join("");
      metric = metricSelect.select.value;
    };
    const draw = () => {
      const [k, , set] = sets.find(([k]) => k === setKey);
      const m = set.metrics[metric];
      if (!m) return;
      const y = app.year;
      seriesChart(host, {
        years: set.years, selected: y != null ? set.years.indexOf(`${y}/${String(y + 1).slice(-2)}`) : -1, fmt: (v) => show(v, m.unit),
        series: [{ key: metric, label: `${label(m)} (${m.unit})`, values: m.values, color: k === "cropenergies" ? "#3aa865" : "#9a58d0", type: "bar" }],
        onPick: (i) => set.years.length > 1 && app.setYear(+set.years[i].split("/")[0]),
      });
    };
    if (sets.length > 1) segmented(controls, { label: t("Company"), value: setKey, options: sets.map(([k, label]) => ({ value: k, label })), onChange: (v) => { setKey = v; fill(); draw(); } });
    fill();
    draw();
    ctx.on("year", draw);
    body.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Sources: the reports of"))} ${sets.map(([, name, set]) => link(set.source_url, esc(name))).join(" ")}</p>`);
  }

  // --- within the year: the interim figures, one period at a time ---------------------------------------------------------
  // The periods are whatever the reports give (Q1, H1, 9M …), one row per fiscal year, period, segment and metric; a
  // report's prior-year column is the row with current = false. The control picks a period — the half year when there
  // is one — and the tables show its figures of the Group and of the segments, the year before beside the current one.
  const it = kf.interim;
  const rowsAll = Array.isArray(it?.rows) ? it.rows : [];
  const P = it?.periods || {};
  const GENERIC = "The prior-year column of each report is shown beside the current one. Values as published, in € million unless stated.";
  const body2 = section(el, { origin: "group", title: t("Within the year: interim figures"), note: t(GENERIC) });
  if (!rowsAll.length) {
    body2.innerHTML = `<p class="adv-empty">${esc(t("No data."))}</p>`;
    return {};
  }
  // The periods the file describes, in its order, that have rows; a period it does not describe follows under its code.
  const periods = [...Object.keys(P).filter((p) => rowsAll.some((r) => r.period === p)), ...[...new Set(rowsAll.map((r) => r.period))].filter((p) => !(p in P))];
  const pName = (p) => bi(P[p] || {}, "label") || p;
  let period = periods.includes("H1") ? "H1" : periods[0];
  if (periods.length > 1) {
    const row = mk("div", "adv-row");
    body2.appendChild(row);
    segmented(row, { label: t("Period"), value: period, options: periods.map((p) => ({ value: p, label: pName(p) })), onChange: (v) => { period = v; drawPeriod(); } });
  }
  const host2 = document.createElement("div");
  body2.appendChild(host2);
  const drawPeriod = () => {
    const rows = rowsAll.filter((r) => r.period === period);
    const years = [...new Set(rows.map((r) => r.fiscal_year))].sort();
    const cur = years.filter((y) => rows.some((r) => r.fiscal_year === y && r.current)).at(-1) ?? years.at(-1); // the report of the current year, else the latest
    const shown = years.filter((y) => y <= cur).slice(-2); // it, and the year it compares with
    const val = (fy, seg, m) => rows.find((r) => r.fiscal_year === fy && (r.segment || null) === seg && r.metric === m)?.value ?? null;
    const unitOf = (m) => rows.find((r) => r.metric === m)?.unit ?? "";
    const cells = (seg, ms) => ms.flatMap((m) => shown.map((y) => esc(show(val(y, seg, m), unitOf(m)))));
    const group = [...new Set(rows.filter((r) => !r.segment).map((r) => r.metric))];
    const segs = [...new Set(rows.map((r) => r.segment).filter(Boolean))];
    const segMetrics = [...new Set(segs.flatMap((s) => rows.filter((r) => r.segment === s).map((r) => r.metric)))];
    host2.innerHTML = (group.length ? table([t("Figure"), ...shown.map((y) => `${pName(period)} ${y}`)], group.map((m) => [metricLabel(m), ...cells(null, [m])])) : "")
      + (segs.length && segMetrics.length ? `<h4 class="kf-h4">${esc(t("Segments in the {}", [pName(period)]))}</h4>`
        + table([t("Segment"), ...segMetrics.flatMap((m) => shown.map((y) => `${metricLabel(m)} ${y}`))], segs.map((s) => [segmentName(s), ...cells(s, segMetrics)])) : "");
    // The period's months as the file states them: its German when it has one (months_de), else the dictionary's entry for
    // the English; English left untranslated is marked as such for a screen reader.
    const months = pick(P[period] || {}, "months"), txt = months ? t(months) : "";
    const note = body2.parentElement.querySelector(".adv-note");
    note.innerHTML = `${esc(pName(period))}${txt ? ` = <span${isDe() && txt === months ? ' lang="en"' : ""}>${esc(txt)}</span>` : ""}. ${esc(t(GENERIC))}`;
  };
  drawPeriod();
  body2.insertAdjacentHTML("beforeend", `<p class="adv-note">${(it.source_urls || []).filter(safeUrl).map((u) => link(u, esc(t("source")))).join(" ")}</p>`);
  return {};
}

/** The Climate advisor: the sustainability statement by fiscal year. */
export async function mountSustainability(ctx) {
  const { app, el } = ctx;
  const kf = await app.loadData("keyfigures");
  const sus = kf?.sustainability;
  if (!sus?.metrics || !Array.isArray(sus.years)) {
    el.insertAdjacentHTML("beforeend", `<p class="adv-note pad">${esc(t("The sustainability statement is not part of this data build."))}</p>`);
    return {};
  }
  const body = section(el, { origin: "group", title: t("The sustainability statement"), note: t("Greenhouse gases, energy, waste, water and social figures of the Group's sustainability statement: the base year 2018/19 and the years since. Values as published.") });
  for (const [group, name] of GROUPS) {
    // Every row names its figure (label_en / label_de). Within a group the figures come first and the "… of which" rows
    // after them, each as the file lists them.
    const all = Object.values(sus.metrics).filter((m) => m.group === group);
    const sub = (m) => /^\s*…/.test(bi(m, "label"));
    const metrics = [...all.filter((m) => !sub(m)), ...all.filter(sub)];
    if (!metrics.length) continue;
    body.insertAdjacentHTML("beforeend", `<h4 class="kf-h4">${esc(t(name))}</h4>` + table([t("Figure"), ...sus.years], metrics.map((m) => [bi(m, "label") || "", ...m.values.map((v) => esc(show(v, m.unit)))])));
  }
  body.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Base year 2018/19; from 2024/25 as the sustainability statement of the annual report prints it (ESRS)."))} ${
    [...new Set(Object.values(sus.metrics).map((m) => m.source_url).filter(Boolean))].map((u) => link(u, esc(t("source")))).join(" ")}</p>`);
  return {};
}
