// The what-if (board.json → roles[].scenarios and scenarios): the sliders of the role's list, the eight bases the model
// stands on, and its results — each modelled and marked so. The model is the contract's, in € million:
//   Δ revenue (price)  = sugar revenues × Δ price
//   Δ revenue (volume) = beet area × beet yield × Δ yield × extraction rate × (sugar revenues ÷ sugar sold)
//                        (proportional to the change: at 0 % it is zero — a version that subtracted the sugar sold gave +€36 m at 0 %,
//                        because area × yield × extraction (3.75 Mt) is not the sugar sold (3.70 Mt); round-3 review D3-10)
//   Δ energy           = gas consumed × gas price × Δ gas                 (MWh → kWh: × 1000)
//   carbon cost        = gap × allowance price                            (an empty price: a dash, never 0)
//   modelled operating effect = Δ revenue (price) + Δ revenue (volume) − Δ energy − carbon cost
// Nothing of it goes into the link or into storage; a slider changes neither the year, nor the lens, nor the hash.
import { section } from "../advisors/core/view.js";
import { esc, fin } from "../advisors/core/util.js";
import { eurM } from "../../format.js";
import { bi, t, nf } from "../../i18n.js";
import { srcLinks } from "../../ui/site.js";
import { biMarked, derivedTag, derivedTitle, modelled, signedPct } from "./model.js";

const NB = "\u00a0";
const BASE_DERIVED = { extraction_rate: "mean_of_years", ets_gap: "gap" };
const BASE_UNIT = { EURm: (v) => eurM(v), t: (v) => `${nf(v)}${NB}t`, ha: (v) => `${nf(v)}${NB}ha`, "t/ha": (v) => `${nf(v, 1)}${NB}t/ha`, MWh: (v) => `${nf(v)}${NB}MWh`, "EUR/kWh": (v) => `${nf(v, 4)}${NB}${t("€/kWh")}`, "t/t": (v) => nf(v, 3) };
const RESULTS = [["price", "Δ revenue (price)"], ["volume", "Δ revenue (volume)"], ["energy", "Δ energy"], ["carbon", "Carbon cost"], ["effect", "Modelled operating effect"]];

/** The results of the model in € million for the slider values (shares as fractions, the allowance price in €/t or null). */
export function scenarioModel(board, v) {
  const b = board?.scenarios?.bases || {};
  const rev = b.sugar_revenues?.value, sold = b.sugar_sold?.value, area = b.beet_area?.value, yieldPerHa = b.beet_yield?.value, rate = b.extraction_rate?.value;
  const gas = b.gas_consumed?.value, gasPrice = b.gas_price?.value, gap = b.ets_gap?.value;
  const all = (...xs) => xs.every(fin);
  const price = all(rev) ? rev * v.sugar_price : null;
  const volume = all(area, yieldPerHa, rate, sold, rev) && sold > 0 ? area * yieldPerHa * v.beet_yield * rate * (rev / sold) : null;
  const energy = all(gas, gasPrice) ? (gas * 1000 * gasPrice * v.gas_price) / 1e6 : null;
  const carbon = all(gap, v.allowance_price) ? (gap * v.allowance_price) / 1e6 : null;
  const effect = [price, volume, energy, carbon].every(fin) ? price + volume - energy - carbon : null;
  return { price, volume, energy, carbon, effect };
}

const sliderLabel = (S, id) => esc(bi(S[id] || {}, "label"));

/** The section of the what-if, for the roles whose scenarios list is not empty. */
export function renderScenario(main, D) {
  const { board, role } = D;
  const ids = role.scenarios || [];
  if (!ids.length) return;
  const S = board.scenarios || {};
  const shown = ids.filter((id) => S[id]);
  const body = section(main, { title: t("What if"), note: t("A sensitivity on the latest fiscal year's figures: what a change does to the operating result, other things equal. It is a what-if, not a forecast; nothing of it is stored or linked.") });
  body.parentElement.dataset.bd = "scenario";
  if (!shown.length) { body.innerHTML = `<p class="bd-empty">${esc(t("The what-if is not part of this data build."))}</p>`; return; }
  // The start of each control: a slider at 0 %, the allowance price at the latest auction price (the base of that name), which can be changed or cleared.
  const start = (id) => (S[id].kind === "input" ? (fin(board.scenarios?.bases?.[id]?.value) ? board.scenarios.bases[id].value : null) : 0);
  const v = Object.fromEntries(shown.map((id) => [id, start(id)]));
  const show = (id) => (S[id].kind === "input" ? (fin(v[id]) ? nf(v[id], 2) : "–") : signedPct(v[id]));
  const unit = (id) => (S[id].unit === "EUR/t" ? t("€/t") : esc(S[id].unit || ""));
  body.innerHTML = `<div class="bd-scen">
    <div class="bd-sliders">${shown.map((id) => (S[id].kind === "input"
      ? `<label class="bd-slider bd-slider-num"><span class="l">${sliderLabel(S, id)}</span><input type="number" data-scen="${esc(id)}" min="${esc(S[id].min)}" max="${esc(S[id].max)}" step="${esc(S[id].step)}" value="${esc(start(id) ?? "")}" placeholder="–" aria-describedby="bd-scen-empty"><span class="u">${unit(id)}</span></label>`
      : `<label class="bd-slider"><span class="l">${sliderLabel(S, id)}</span><input type="range" data-scen="${esc(id)}" min="${esc(S[id].min)}" max="${esc(S[id].max)}" step="${esc(S[id].step)}" value="0"><output class="o" data-out="${esc(id)}">${esc(show(id))}</output></label>`)).join("")}</div>
    <p class="bd-note" id="bd-scen-empty">${esc(t("An empty allowance price leaves the carbon line and the operating effect open — a dash, never zero."))}</p>
    <table class="bd-results"><caption>${esc(t("Results, in € million"))}</caption><tbody>${RESULTS.map(([k, name]) => `<tr><th scope="row">${esc(t(name))}</th><td class="n" data-res="${k}"></td></tr>`).join("")}</tbody></table>
    <div class="bd-row"><button type="button" class="bd-btn" data-reset>${esc(t("Reset"))}</button></div>
    <details class="bd-rule bd-scen-rule"><summary data-key="bd-assumptions">${esc(t("Assumptions"))}</summary><ul>${shown.map((id) => `<li><b>${sliderLabel(S, id)}</b> ${biMarked(S[id], "assumption")}</li>`).join("")}</ul></details>
    <details class="bd-rule bd-scen-rule"><summary data-key="bd-formulas">${esc(t("Formulas"))}</summary><ul>${shown.map((id) => `<li><b>${sliderLabel(S, id)}</b> ${biMarked(S[id], "formula")}</li>`).join("")}
      <li><b>${esc(t("Modelled operating effect"))}</b> ${esc(t("Δ revenue (price) + Δ revenue (volume) − Δ energy − carbon cost."))}</li></ul></details>
    <h4 class="bd-h4">${esc(t("The bases"))}</h4>
    <ul class="bd-bases">${Object.entries(board.scenarios?.bases || {}).map(([id, b]) => {
      const kind = b.derived ? BASE_DERIVED[id] || id : null;
      const src = srcLinks(b.source_urls, "bd-src", 3);
      return `<li><span class="l">${biMarked(b, "label")}</span> <b${kind ? ` data-derived="${esc(kind)}" title="${esc(derivedTitle(board, kind))}"` : ""}>${fin(b.value) ? esc((BASE_UNIT[b.unit] || ((x) => nf(x, 2)))(b.value)) : "–"}${kind ? derivedTag(kind) : ""}</b> <span class="fy">${esc(b.fy || "")}</span>${b.page ? ` <span class="pg" title="${esc(`${b.page}: ${b.quote || ""}`)}">${esc(t("p. {}", [String(b.page).match(/\d+/)?.[0] ?? b.page]))}</span>` : ""}${src ? ` <span class="src">${src}</span>` : ""}</li>`;
    }).join("")}</ul>
  </div>`;
  const recalc = () => {
    for (const input of body.querySelectorAll("[data-scen]")) {
      const id = input.dataset.scen;
      if (S[id].kind === "input") v[id] = input.value === "" || input.value == null ? null : Number(input.value);
      else { v[id] = Number(input.value); input.setAttribute("aria-valuetext", show(id)); }
      const out = body.querySelector(`[data-out="${CSS.escape(id)}"]`);
      if (out) out.textContent = show(id);
    }
    const r = scenarioModel(board, v);
    for (const [k] of RESULTS) body.querySelector(`[data-res="${k}"]`).innerHTML = modelled(fin(r[k]) ? esc(eurM(r[k], 1)) : "–");
  };
  body.addEventListener("input", recalc);
  body.querySelector("[data-reset]").addEventListener("click", () => {
    for (const input of body.querySelectorAll("[data-scen]")) input.value = String(start(input.dataset.scen) ?? (S[input.dataset.scen].kind === "input" ? "" : 0));
    recalc();
  });
  recalc();
}
