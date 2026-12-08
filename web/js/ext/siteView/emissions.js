// Emissions of a site's installations (web/data/europe/emissions.json, pipeline/build/emissions.py): verified and freely
// allocated tonnes of CO2 equivalent in the EU emissions trading by calendar year, the pollutant releases and waste of
// the German register, and the permits under the Industrial Emissions Directive. Everything as published; a year
// without a figure is a gap, never zero; a figure the register marks as an estimate says so.
import { esc, int, num as fnum } from "../../format.js";
import { t } from "../../i18n.js";
import { safeUrl, srcLinks } from "../../ui/site.js";
import { seriesChart } from "../advisors/core/series.js";

const kt = (tonnes) => (tonnes == null ? "–" : `${fnum(Math.round(tonnes / 1000))} kt CO2e`);
const ETS_URL = "https://dlsclimabi.blob.core.windows.net/public-data/eutlpublic_prod/extracts/_all_extracts/operators_yearly_activity/operators_yearly_activity_daily.csv.gz";
// The registry's activity in a few words (its own wording is the tooltip).
const ACTIVITY = [[/^combustion/i, "combustion"], [/lime|dolomite/i, "lime kiln"], [/bulk chemicals/i, "bulk chemicals"], [/cement/i, "cement"]];
const activityLabel = (text) => { const hit = ACTIVITY.find(([re]) => re.test(text || "")); return hit ? t(hit[1]) : ""; };

// A quantity of the pollutant register as published in kilograms, shown in tonnes from 1 t up (exact: 1 t = 1,000 kg).
const release = (q, unit) => (q == null ? "–" : unit === "kg" && Math.abs(q) >= 1000 ? `${fnum(q / 1000, 1)} t` : `${fnum(q)} ${unit}`);
// "estimated" after a figure the register marks as one (pollutant rows with estimated: true); the rule is the tooltip.
const estimate = (on) => (on ? ` <span class="lq est" title="${esc(t("The register marks this figure as an estimate."))}">${esc(t("estimated"))}</span>` : "");

const tile = (label, value, sub) => `<div class="cv-stat"><div class="cv-stat-top"><span class="sl">${esc(label)}</span><span class="sv"><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></div></div>`;

/** The section's HTML; wireEmissions(el, app, city) draws the chart into it. Three things are told apart: the file is
 *  still being loaded (index.js draws the section again when it arrives), this build has no such file, and the site has
 *  no installation in any of the registers. */
export function emissionsHtml(city, app) {
  const data = app.data.emissions;
  if (data === undefined) return `<p class="cv-note">${esc(t("The figures of the registers are being loaded…"))}</p>`;
  if (!data || typeof data !== "object" || !data.sites) return `<p class="cv-note">${esc(t("The figures of the EU emissions trading, the German pollutant register and the IED permits are not part of this data build."))}</p>`;
  // A site's record holds the registers it appears in; each block is drawn only when the record has it (a site may have
  // permits and no installation in the emissions trading).
  const s = data.sites[city.id];
  if (!s || (!s.ets?.years && !s.prtr?.pollutants?.length && !s.ied)) return `<p class="cv-note">${esc(t("No installation of this site is in the EU emissions trading register, the German pollutant register or the IED permit register."))}</p>`;
  const years = (data.years || []).map(String);
  const e = s.ets?.years ? s.ets : null; // the emissions trading block
  const withFigure = e ? Object.keys(e.years).filter((y) => e.years[y][0] != null).map(Number).sort() : [];
  // The fiscal year the map shows when it has a figure, else the latest one that has.
  const y = e ? (app.year != null && e.years[String(app.year)] && e.years[String(app.year)][0] != null ? app.year : withFigure.at(-1)) : null;
  const [v, f] = e ? e.years[String(y)] || [null, null] : [null, null];
  const open = e ? e.installations.filter((i) => i.account_status !== "account closed").length : 0;
  const rows = e ? e.installations.map((i) => {
    const yrs = Object.keys(i.years).map(Number).filter((k) => i.years[k][0] != null).sort();
    return `<tr><th scope="row"><b>${esc(i.name)}</b>${i.name !== i.city ? ` <span class="muted">· ${esc(i.city)}</span>` : ""}<br><span class="muted">${esc(i.registry)}${esc(i.id)} · ${esc(activityLabel(i.activity))}</span></th>` +
      `<td class="n">${yrs.length ? `${yrs[0]}–${yrs.at(-1)}` : "–"}</td><td class="n">${i.years[String(y)]?.[0] != null ? esc(kt(i.years[String(y)][0]).replace(" CO2e", "")) : "–"}</td>` +
      `<td class="n">${i.account_status === "account closed" ? `<span class="lq closed">${esc(t("account closed"))}</span>` : `<span class="lq">${esc(t("account open"))}</span>`}</td></tr>`;
  }).join("") : "";
  const prtr = s.prtr?.pollutants ? s.prtr.pollutants.map((p) => {
    const yrs = Object.keys(p.years).map(Number).filter((k) => p.years[k] != null).sort();
    const last = yrs.at(-1);
    return { p, last, q: last != null ? p.years[last] : null };
  }).sort((a, b) => (b.q || 0) - (a.q || 0)) : [];
  const prtrRows = prtr.slice(0, 10).map(({ p, last, q }) => `<tr><th scope="row">${esc(document.documentElement.lang === "de" ? p.name_de : p.name_en)}<br><span class="muted">${esc(t(p.medium))}${p.report_type === "wastewater" ? ` · ${esc(t("wastewater"))}` : ""}${p.waste_type ? ` · ${esc(t(p.waste_type))} ${esc(t(p.treatment || ""))}` : ""}</span></th><td class="n">${last ?? "–"}</td><td class="n">${esc(release(q, p.unit))}${estimate(p.estimated === true)}</td></tr>`).join("");
  const anyEstimated = prtr.some(({ p }) => p.estimated === true);
  const ied = s.ied;
  const iedHtml = ied ? `
    <div class="sv-ied"><b>${esc(t("Industrial Emissions Directive permits"))}</b> <span class="muted">· ${esc(t("reporting year {}", [ied.latest]))} · ${esc((ied.authority || []).join(", "))}</span>
      <p class="cv-note">${esc((ied.operators || []).join("; "))}. ${esc(t("{} installations: {} in operation, {} disused, {} decommissioned", [ied.installations.length, ied.status.operating || 0, ied.status.disused || 0, ied.status.decommissioned || 0]))}</p>
      <details class="sv-note"><summary>${esc(t("The installations of the register"))}</summary><ul class="sv-ied-list">${ied.installations.map((i) => `<li>${esc(i.name)} <span class="muted">· ${esc(i.type)} · ${esc(t(i.status))}${i.activity ? ` · ${esc(i.activity)}` : ""}</span>${safeUrl(i.permit) ? ` <a class="p-src" href="${esc(i.permit)}" target="_blank" rel="noopener">${esc(t("permit"))}<span class="sr-only" translate="no">: ${esc(i.name)}</span></a>` : ""}</li>`).join("")}</ul></details>
      <div class="p-srcs">${safeUrl(ied.source_url) ? `<a class="p-src" href="${esc(ied.source_url)}" target="_blank" rel="noopener">${esc(t("source"))}<span class="sr-only">: ${esc(t("Industrial Emissions Directive permits"))}</span></a>` : ""}</div></div>` : "";
  return `${e ? `
    <div class="cv-stats sv-ets-stats">
      ${tile(t("Verified emissions"), kt(v), t("calendar year {}", [y]))}
      ${tile(t("Free allocation"), kt(f), f != null && v ? t("{} % of the verified figure", [fnum(Math.round((f / v) * 100))]) : "")}
      ${tile(t("Installations"), String(e.installations.length), t("{} with an open account, {} since {}", [open, e.installations.length - open, withFigure[0] ?? "–"]))}
    </div>
    <div class="sv-ets-chart" data-ets-chart="${esc(city.id)}"></div>
    <table class="sv-ets-table"><caption class="sr-only">${esc(t("The site's installations in the EU emissions trading"))}</caption><thead><tr><th scope="col">${esc(t("Installation"))}</th><th class="n" scope="col">${esc(t("Years"))}</th><th class="n" scope="col">${esc(t("kt CO2e {}", [y]))}</th><th class="n" scope="col">${esc(t("Account"))}</th></tr></thead><tbody>${rows}</tbody></table>
    ${s.match !== "high" ? `<p class="cv-note">${esc(t("The register does not name the site; the match of the installation to it is the research's (confidence: {}).", [s.match]))}</p>` : ""}
    <div class="p-srcs"><a class="p-src" href="${esc(ETS_URL)}" target="_blank" rel="noopener">${esc(t("source"))}<span class="sr-only">: ${esc(t("Verified emissions and free allocation by calendar year"))}</span></a></div>` : ""}
    ${s.prtr?.pollutants?.length ? `<h4 class="sv-sub">${esc(t("Pollutant releases and waste"))} <span class="muted">· ${esc(t("German pollutant register, 2007–2024"))}</span></h4>
      ${prtrRows ? `<table class="sv-ets-table"><caption class="sr-only">${esc(t("Pollutant releases and waste"))}</caption><thead><tr><th scope="col">${esc(t("Pollutant"))}</th><th class="n" scope="col">${esc(t("Year"))}</th><th class="n" scope="col">${esc(t("Quantity"))}</th></tr></thead><tbody>${prtrRows}</tbody></table>${prtr.length > 10 ? `<p class="cv-note">${esc(t("{} more in the register", [prtr.length - 10]))}</p>` : ""}` : ""}
      ${prtr.some(({ p }) => p.unit === "kg" && Math.abs(p.q || 0) >= 1000) ? `<p class="cv-note">${esc(t("Published in kilograms; shown in tonnes."))}</p>` : ""}
      ${anyEstimated ? `<p class="cv-note">${esc(t("estimated: the register marks the figure as an estimate."))}</p>` : ""}
      <div class="p-srcs">${srcLinks(s.prtr.source_urls, "p-src", 2)}</div>` : ""}
    ${iedHtml}`;
}

/** Draw the chart of verified emissions (bars) and free allocation (line) by calendar year into the section. */
export function wireEmissions(el, app, city) {
  const host = el.querySelector("[data-ets-chart]");
  const s = host && app.data.emissions?.sites?.[city.id];
  if (!s?.ets?.years) return;
  const years = app.data.emissions.years.map(String);
  const v = (y) => s.ets.years[y]?.[0] ?? null;
  const a = (y) => s.ets.years[y]?.[1] ?? null;
  const selected = app.year != null ? years.indexOf(String(app.year)) : -1;
  seriesChart(host, {
    years, selected, height: 150,
    fmt: (x) => `${Math.round(x / 1000)} kt`,
    series: [
      { key: "verified", label: t("Verified emissions"), values: years.map(v), color: "#d9823b", type: "bar" },
      { key: "free", label: t("Free allocation"), values: years.map(a), color: "#8fb8ec", type: "line" },
    ],
    onPick: (i) => app.setYear(+years[i]), // only a click travels: moving the pointer just reads a year (the line under the chart)
    title: t("Verified emissions and free allocation by calendar year"),
  });
}
