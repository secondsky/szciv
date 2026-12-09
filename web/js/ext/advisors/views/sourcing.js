// Sourcing advisor (the Master of the Harvest): the Group's sugar factories set against the beet Eurostat counts around
// them — where the Group's catchments harvest less than its own growers do on average, and where beet grows well
// with no Group factory near. Everything here stands on web/data/europe/sourcing.json (pipeline/build/sourcing.py):
// the catchments are a model (nearest factory of any company within 80 km), marked as such wherever a figure comes
// from them; what the Group or a growers' association published for a factory is shown beside them, never mixed in.
// Round 5 added to a factory's detail what is published beside the beet: its energy per tonne of products (energy.json,
// the German factories' EMAS environmental statements), the record on SBR and Stolbur for its Land (sourcing.json), and —
// as a table of its own — the beet contract terms companies across Europe published (the Library's dataset).
// The weighted score is a what-if: its weights are the reader's, its formula is printed, and it is never stored or linked.
import { t, isDe, nf, pick } from "../../../i18n.js";
import { esc, fin } from "../core/util.js";
import { createTable } from "../core/table.js";
import { seriesChart } from "../core/series.js";
import { segmented } from "../core/view.js";
import { section } from "../core/view.js";
import { lensRow, tiles } from "./common.js";
import { originBadge } from "../../../ui/provenance.js";
import { safeUrl } from "../../../ui/site.js";
import { internalOf, internalTable, loadCsvFile, loadInternal, onInternalChange } from "../../../ui/internal.js";
import { chip } from "../../../ui/related.js";
import { loadDataset } from "../core/libdata.js";
import { notesList } from "./energyMeta.js";

const MODEL = () => `<span class="src-model" title="${esc(t("A model: nearest factory of any company within the catchment radius, Eurostat beet in it"))}">${esc(t("model"))}</span>`;
const ha = (v) => (fin(v) ? `${nf(v)} ha` : "–");
const tha = (v) => (fin(v) ? `${nf(v, 1)} t/ha` : "–");
const pc = (v, d = 1) => (fin(v) ? `${nf(v * 100, d)} %` : "–");
const sgn = (v) => (fin(v) ? `${v >= 0 ? "+" : "−"}${nf(Math.abs(v), 1)} %` : "–");
const km = (v) => (fin(v) ? `${nf(v)} km` : "–");
const nm = (r) => (isDe() && r.name_de) || r.name;
// A factory carries its country's name in both languages (sourcing.json: country, country_de); a region carries the country's ISO code
// and a contract term its English name — both name the country through the map's states, which hold the name in both languages.
const countryNamer = (states) => {
  const byCode = new Map((states || []).map((s) => [s.abbr, s]));
  const byName = new Map((states || []).map((s) => [s.name, s]));
  return (r) => (isDe() && r.country_de) || pick(byCode.get(r.country) || byName.get(r.country) || {}, "name") || r.country || "";
};
// The figures published for a factory, by the metric names of the research file.
const METRIC = { beet_area_ha: "Beet area", contracted_area_ha: "Contracted area", beet_yield_t_ha: "Beet yield", sugar_content_pct: "Sugar content",
  sugar_yield_t_ha: "Sugar yield", beets_processed_t: "Beets processed", beets_harvested_t: "Beets harvested", beets_received_t: "Beets received",
  beets_processed_planned_t: "Beets processed (planned)", campaign_days: "Campaign days", campaign_days_planned: "Campaign days (planned)",
  campaign_days_typical: "Campaign days (typical)", growers: "Growers", daily_slicing_t: "Daily slicing", slicing_capacity_t_day: "Slicing capacity",
  catchment_radius_km: "Catchment radius", catchment_capacity_area_ha: "Catchment area", soil_tare_pct: "Soil tare", truck_deliveries: "Truck deliveries",
  beets_delivered_by_truck_t: "Beets delivered by truck", fields_delivered_per_day: "Fields delivered per day" };
const n0 = (v, d = 0) => (fin(v) ? nf(v, d) : "–");
const f2 = (v) => (fin(v) ? nf(v, 2) : "–");
const pcPct = (v) => (fin(v) ? `${nf(v, 1)} %` : "–"); // a share that is already in per cent (pc above takes a fraction)
// The figures of the disease record (the Library's dataset “SBR and Stolbur: series and estimates by region”) in words; a metric without an entry is shown
// with spaces for its underscores. The rows on fuels and projects are labelled in energyMeta.js, which the Climate advisor shares.
// The terms of the contract file (the Library's dataset “Beet contract terms across Europe”) in words.
const TERM = {
minimum_beet_price: "Minimum beet price",
  "minimum_price_guarantee": "Minimum price guarantee",
  "advance_payment": "Advance payment",
  "contract_beet_price": "Contract beet price",
  "sugar_revenue_reference": "Sugar revenue (reference)",
  "contract_beet_base_price": "Contract beet base price",
  "clamp_care_allowance": "Clamp care allowance",
  "guaranteed_price": "Guaranteed price",
  "over_beet_price": "Over-beet price",
  "fulfilment_bonus": "Fulfilment bonus",
  "organic_beet_base_price": "Organic beet base price",
  "transport_cost_avg_deduction": "Transport cost, average deduction",
  "pol_premium_per_pct": "Pol premium per %",
  "early_late_delivery_compensation": "Early/late delivery compensation",
  "advance_price_and_pulp": "Advance price and pulp",
  "proposed_contract_price": "Proposed contract price",
  "base_price": "Base price",
  "price_adjustment_threshold": "Price adjustment threshold",
  "transport_cost_deduction_franken": "Transport cost deduction (Franken)",
  "green_matter_deduction": "Green matter deduction",
  "avg_net_payout_franken": "Average net payout (Franken)",
  "raw_material_security_premium": "Raw material security premium",
  "organic_premium": "Organic premium",
  "late_delivery_premium": "Late delivery premium",
  "sbr_and_clamp_measures": "SBR and clamp measures",
  "minimum_beet_price_one-year_contract": "Minimum beet price, one-year contract",
  "pol_premium_per_pct_one-year_contract": "Pol premium per %, one-year contract",
  "minimum_beet_price_Vari_3-year_contract": "Minimum beet price, Vari three-year contract",
  "pol_premium_per_pct_Vari_3-year_contract": "Pol premium per %, Vari three-year contract",
  "minimum_beet_price_3-year_fixed_contract": "Minimum beet price, three-year fixed contract",
  "pol_premium_per_pct_3-year_fixed_contract": "Pol premium per %, three-year fixed contract",
  "pulp_payment": "Pulp payment",
  "minimum_beet_price_Chancen": "Minimum beet price, Chancen contract",
  "minimum_beet_price_Sicherheit": "Minimum beet price, Sicherheit contract",
  "quality_premium": "Quality premium",
  "base_price_BCR": "Base price BCR",
  "base_price_BCC": "Base price BCC",
  "base_price_BCA": "Base price BCA",
  "diversification_price_supplement": "Diversification price supplement",
  "final_balance_payment": "Final balance payment",
  "first_advance_payment": "First advance payment",
  "final_price": "Final price",
  "provisional_price": "Provisional price",
  "price_grid_example": "Price grid (example)",
  "regenerative_agriculture_premium": "Regenerative agriculture premium",
  "expected_beet_price": "Expected beet price",
  "average_beet_price": "Average beet price",
  "profit_sharing_threshold": "Profit sharing threshold",
  "early_late_delivery_premium_base": "Early/late delivery premium, base",
  "base_price_range": "Base price range",
  "contract_price_offered": "Contract price offered",
  "price_adjustment_slope": "Price adjustment slope",
  "minimum_price_all_in": "Minimum price, all-in",
  "over_beet_carryover_deduction": "Over-beet carry-over deduction",
  "expected_price": "Expected price",
  "first_payment": "First payment",
  "glucose_quality_penalty": "Glucose quality penalty" };
const DISEASE_METRIC = { affected_area_visual: "Area with visible symptoms", vector_pathogen_loading_rate: "Planthoppers carrying the pathogen",
  share_of_area_affected: "Share of the area affected", adjusted_sugar_yield_growth_sep_to_nov: "Sugar yield (growth September–November)",
  sbr_tolerant_seed_share: "SBR-tolerant seed", beets_with_sugar_content_topped_up: "Beet whose sugar content was topped up", compensation_value: "Value of the compensation",
  growers_compensated: "Growers compensated", sugar_content_topup_avg: "Sugar content topped up by", affected_area_min_expert_estimate: "Affected area (expert's lower estimate)",
  occurrence_note: "Occurrence", delivered_sugar_content_avg: "Sugar content of the deliveries", share_of_deliveries_with_rot_deduction: "Deliveries with a rot deduction",
  yield_loss_max: "Yield loss, at most", affected_area_estimate_suedzucker: "Affected area (Südzucker's estimate)", affected_area: "Area affected",
  sites_with_pathogen_detected: "Sites with the pathogen detected", share_of_positive_samples_double_infected: "Positive samples with both pathogens",
  sugar_content_range_affected: "Sugar content on affected fields", share_of_plants_with_symptoms: "Plants with symptoms",
  share_of_plants_with_symptoms_max: "Plants with symptoms, at most", share_of_plants_double_infected_max: "Plants with both pathogens, at most", confirmed_localities: "Confirmed sites" };
// The criteria of the what-if score: each normalised to 0–1 over the regions shown (min to max), then weighted.
const CRITERIA = [
  { id: "yield", label: "Beet yield", dir: 1, v: (r) => r.yield },
  { id: "sugar", label: "Sugar content", dir: 1, v: (r) => r.sugar_content },
  { id: "area", label: "Beet area", dir: 1, v: (r) => r.beet_ha },
  { id: "near", label: "Near a Group factory", dir: -1, v: (r) => r.km_group },
  { id: "free", label: "Not held by a rival", dir: -1, v: (r) => r.share_rival },
];
const START = { yield: 40, sugar: 20, area: 20, near: 20, free: 0 };
const VIEWS = [["all", "All regions"], ["ours", "In Group catchments"], ["notours", "Outside them"]];

export async function mount(ctx) {
  const { app, el, link } = ctx;
  const S = await app.loadData("sourcing");
  if (!S?.factories?.length) {
    el.innerHTML = `<p class="adv-empty pad">${esc(t("The sourcing model is not part of this data build."))}</p>`;
    return {};
  }
  const ref = S.reference || {};
  const E = await app.loadData("energy"); // the German factories' EMAS environmental statements (energy.json)
  const emas = new Map((E?.factories || []).filter((f) => f.owner === "group").map((f) => [f.id, f]));
  const projects = new Map((E?.projects || []).map((f) => [f.id, f]));  // a factory outside Germany: rows on fuels and projects only
  const group = S.factories.filter((f) => f.owner === "group").map((f) => ({ ...f, emas: emas.get(f.id), projects: projects.get(f.id) })).sort((a, b) => b.beet_ha - a.beet_ha);
  const emasYear = E?.latest ? String(E.latest) : null;
  const cellsOf = new Map();
  S.cells.forEach((c, k) => {
    const f = S.factories[S.cell_factory[k]];
    if (!cellsOf.has(f.id)) cellsOf.set(f.id, []);
    cellsOf.get(f.id).push(c);
  });
  const modelHa = group.reduce((s, f) => s + f.beet_ha, 0);
  const modelYield = (() => { const w = group.filter((f) => fin(f.yield)); const a = w.reduce((s, f) => s + f.beet_ha, 0); return a ? w.reduce((s, f) => s + f.yield * f.beet_ha, 0) / a : null; })();
  const hist = app.data.history;
  const fyIdx = hist?.years?.indexOf(ref.fy) ?? -1;
  const reportedHa = fyIdx >= 0 ? hist.series?.beet_area?.sugar?.[fyIdx] : null;

  // --- the headline: the model checked against what the Group reports -----------------------------------------------
  const head = section(el, { origin: "mixed", title: t("The model against the annual report"), note: esc(t("The Group reports its beet only as one total. The model gives each Group factory the beet Eurostat counts in the hexes nearest to it (within {} km, no rival factory nearer): if its sum is close to the reported total, the catchments are a fair picture.", [S.catchment_km])) });
  head.innerHTML += tiles([
    { label: t("Beet area, annual report"), value: ha(reportedHa), sub: `${t("Group, sugar segment")} ${ref.fy || ""}`, color: "#c9a45c" },
    { label: t("Beet area in Group catchments"), value: ha(modelHa), sub: `${t("model")} · ${fin(reportedHa) ? t("{} of the reported area", [pc(modelHa / reportedHa, 0)]) : ""}`, color: "#8fb4d8" },
    { label: t("Beet yield, annual report"), value: tha(ref.beet_yield), sub: `${t("Group growers")} ${ref.fy || ""}`, color: "#c9a45c" },
    { label: t("Eurostat yield in Group catchments"), value: tha(modelYield), sub: t("model · area-weighted"), color: "#8fb4d8" },
  ]);
  head.appendChild(lensRow(ctx, [["catchment", t("Whose factory is nearest")], ["yield_vs_group", t("Yield against the Group average")], ["disease_sbr", t("SBR and Stolbur")], ["rival_distance", t("Nearest rival factory")], ["beet_distance", t("Nearest Group factory")], ["beet_yield", t("Beet yield")]]));

  // --- the Group's factories ---------------------------------------------------------------------------------------
  await loadInternal(app);
  const fBody = section(el, { origin: "mixed", title: t("The Group's factories and their catchments"), note: esc(t("Modelled beet area, yield and the country's sugar content in each catchment, and the rival companies within twice the radius. Click a factory to see its catchment on the map and what is published about it.")) });
  const detail = document.createElement("div");
  detail.className = "src-detail";
  const co = countryNamer(app.data.states);
  const place = (r) => (co(r) && co(r) !== nm(r) ? `${nm(r)}, ${co(r)}` : nm(r));  // a region that is a country ("Moldova") does not name it twice
  const hasRef = fin(ref.beet_yield);
  const refTxt = hasRef ? nf(ref.beet_yield, 1) : "";
  const vsRef = (f) => (fin(f.yield) && hasRef ? (f.yield / ref.beet_yield - 1) * 100 : null);
  // One sentence for a cell of the yield columns: what is compared with what, and how far apart the two lie.
  const vsTip = (r) => { const v = vsRef(r); if (v == null) return t("No yield for this catchment");
    return t(v >= 0 ? "The beet in {}'s catchment yields {} t/ha in the model — {} % more than the Group average of {} t/ha ({})."
                    : "The beet in {}'s catchment yields {} t/ha in the model — {} % less than the Group average of {} t/ha ({}).",
              [nm(r), n0(r.yield, 1), nf(Math.abs(v), 1), refTxt, ref.fy || ""]); };
  const fTable = createTable(fBody, {
    caption: t("The Group's factories and their modelled catchments"),
    rows: group, sort: { key: "ha", dir: "desc" }, maxHeight: 300,
    // Four columns fit the panel (about 430 px): the rest, like the count of published figures, wait for a wider one (as the energy
    // and rival columns always did) — a factory's detail lists what is published for it.
    columns: [
      { key: "name", label: t("Factory"), align: "l", width: "minmax(0,1fr)", value: (r) => nm(r), text: place, tip: place },  // the tooltip holds the whole "name, country" where the cell is cut
      { key: "ha", label: t("Beet, ha (model)"), width: "64px", hideBelow: 400, value: (r) => r.beet_ha, text: (r) => n0(r.beet_ha) },
      // The catchment's yield and the Group's average side by side ("94.8 / 81"), so that the column says itself what it compares
      { key: "yield", label: hasRef ? t("t/ha · factory / Group") : t("t/ha (model)"), width: "104px", value: (r) => r.yield, text: (r) => (hasRef ? `${n0(r.yield, 1)} / ${refTxt}` : n0(r.yield, 1)), tip: vsTip },
      { key: "vs", label: t("Deviation"), width: "80px", hideBelow: 350, value: vsRef, text: (r) => sgn(vsRef(r)), tip: vsTip },  // from the Group average of the column before: the line under the table says it
      { key: "pubha", label: t("Published ha"), value: (r) => r.published_area?.value, text: (r) => (r.published_area ? n0(r.published_area.value) : "–"), hideBelow: 560,
        tip: (r) => (r.published_area ? t("{} ({}): the model gives {} times this", [r.published_area.metric.replace(/_/g, " "), r.published_area.year, nf(r.model_ratio, 2)]) : t("No area published for this factory yet")) },
      { key: "mwh", label: `${emasYear || ""} · ${t("MWh/t")}`, value: (r) => r.emas?.years?.[emasYear]?.intensity, text: (r) => f2(r.emas?.years?.[emasYear]?.intensity), hideBelow: 560,
        tip: (r) => (r.emas ? t("EMAS environmental statement {}: {} MWh per tonne of products, {} renewable, {} t CO₂e per tonne", [emasYear, f2(r.emas.years[emasYear]?.intensity), pcPct(r.emas.years[emasYear]?.renewable_share), f2(r.emas.years[emasYear]?.co2e_per_t)]) : t("No environmental statement with energy figures for this factory")) },
      { key: "rivals", label: t("Rivals near"), value: (r) => r.neighbours.length, text: (r) => String(r.neighbours.length), hideBelow: 560 },
      { key: "pub", label: t("Published"), value: (r) => r.published.length, text: (r) => (r.published.length ? String(r.published.length) : "–"), hideBelow: 560 },
    ],
    onHover: (r) => link.hover(r ? { cells: new Set(cellsOf.get(r.id) || []), dimOthers: true, color: "#ffd36a" } : null),
    onClick: (r) => showFactory(r),
  });
  if (hasRef) fBody.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Factory / Group: the beet yield in the factory's catchment (model, on Eurostat figures) beside the Group's average yield of all its growers, as the annual report states it ({} t/ha in {}). Deviation: how far the first lies above (+) or below (−) the second.", [refTxt, ref.fy || ""]))}</p>`);
  fBody.appendChild(detail);
  // The import slot: a CSV of the Group's own figures, loaded into this tab only (data/internal_example/README.md).
  const imp = document.createElement("div");
  imp.className = "adv-row int-row";
  imp.innerHTML = `<label class="adv-mini int-load">${esc(t("Load internal figures (CSV)…"))}<input type="file" accept=".csv,text/csv" hidden></label><span class="int-msg" role="status"></span>`;
  fBody.appendChild(imp);
  let openFactory = null;
  imp.querySelector("input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { rows, errors } = await loadCsvFile(file);
    imp.querySelector(".int-msg").textContent = t("{} rows loaded into this tab only{}", [rows.length, errors.length ? ` — ${errors.slice(0, 3).join(" ")}` : ""]);
    e.target.value = "";
  });
  ctx.cleanup?.(onInternalChange(() => { if (openFactory) showFactory(openFactory); }));
  function showFactory(f) {
    openFactory = f;
    link.base({ cells: new Set(cellsOf.get(f.id) || []), dimOthers: true, color: "#ffd36a" });
    app.flyTo(f.x, f.y, Math.max(app.cam.scale, app.cam.fitScale * 3));
    const pub = [...f.published].sort((a, b) => String(b.year).localeCompare(String(a.year)));
    const metric = (m) => t(METRIC[m] || m.replace(/_/g, " "));
    detail.innerHTML = `<h4>${esc(nm(f))} <span class="src-co">${esc(co(f))}</span></h4>
      ${f.published_area ? `<p class="adv-note">${originBadge("group")} ${esc(t("Published: {} ha ({}); the model gives {} times this — read its figures for this factory with that in mind.", [n0(f.published_area.value), f.published_area.year, nf(f.model_ratio, 2)]))}</p>` : ""}
      <p class="adv-note">${MODEL()} ${esc(t("{} of beet in {} hexes, {} on average, sugar content {} (national); rivals within {} km: {}.", [ha(f.beet_ha), f.hexes, tha(f.yield), pc(f.sugar_content), S.catchment_km * 2, f.neighbours.join(", ") || t("none")]))}</p>
      ${pub.length ? `<table class="src-pub"><caption>${originBadge("group")} ${esc(t("Published for this factory"))}</caption><thead><tr><th>${esc(t("Year"))}</th><th>${esc(t("Figure"))}</th><th class="n">${esc(t("Value"))}</th><th>${esc(t("Source"))}</th></tr></thead><tbody>${pub.map((p) => {
        const u = safeUrl(p.source_url);
        const val = p.date ? esc(p.date) : `${esc(nf(p.value, p.value % 1 ? 1 : 0))} ${esc(p.unit || "")}`; // a campaign's start or end is a date
        return `<tr><td>${esc(p.year)}</td><td>${esc(metric(p.metric))}${p.confidence !== "verified" ? ` <span class="src-conf">${esc(t(p.confidence))}</span>` : ""}</td><td class="n">${val}</td><td>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc((p.source_title || u).slice(0, 48))}</a>` : ""}</td></tr>`;
      }).join("")}</tbody></table>` : `<p class="adv-empty">${esc(t("Nothing published for this factory has been found yet; the Library's dataset “Group beet by factory” lists what exists."))}</p>`}
      ${energyBlock(f)}
      ${diseaseBlock(f)}
      ${internalTable(internalOf("factory", f.id))}
      <div class="adv-row"><button type="button" class="adv-mini" data-site="${esc(f.id)}">${esc(t("Open the site"))}</button>${f.emas ? ` <button type="button" class="adv-mini" data-adv="climate">${esc(t("All German factories' energy"))}</button>` : ""}</div>`;
    detail.querySelector("[data-site]").onclick = () => app.selectCity(f.id, { fly: true });
    detail.querySelector("[data-adv]")?.addEventListener("click", () => ctx.switchTo("climate"));
  }
  // What the site's EMAS environmental statement prints: energy, renewable energy and greenhouse gases per tonne of products,
  // by year, and the rows on fuels and projects as the research recorded them (published figures; the Library keeps the quotes).
  function energyBlock(f) {
    const e = f.emas;
    if (!e?.years) return f.projects?.notes?.length ? projectsBlock(f.projects) : "";
    const years = Object.keys(e.years).sort();
    const u = safeUrl(e.source_url);
    return `<table class="src-pub"><caption>${originBadge("group")} ${esc(t("EMAS environmental statement: energy and emissions"))}</caption><thead><tr><th>${esc(t("Year"))}</th><th class="n">${esc(t("Products, t"))}</th><th class="n">${esc(t("Energy, GWh"))}</th><th class="n">${esc(t("MWh/t"))}</th><th class="n">${esc(t("Renewable"))}</th><th class="n">${esc(t("t CO₂e/t"))}</th></tr></thead><tbody>${years.map((y) => {
      const d = e.years[y];
      return `<tr><td>${esc(y)}</td><td class="n">${esc(n0(d.products_t))}</td><td class="n">${esc(fin(d.energy_mwh) ? nf(d.energy_mwh / 1000, 0) : "–")}</td><td class="n">${esc(f2(d.intensity))}</td><td class="n">${esc(pcPct(d.renewable_share))}</td><td class="n">${esc(f2(d.co2e_per_t))}</td></tr>`;
    }).join("")}</tbody></table>
      <p class="adv-note">${e.sugar_only ? "" : `${esc(isDe() ? e.site_note_de : e.site_note_en)} · `}${esc(t("per tonne of all products of the site"))}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">${esc(t("the statement"))}</a>` : ""}</p>${e.notes?.length ? `<details class="src-more"><summary>${esc(t("Fuels and energy projects, as recorded ({})", [e.notes.length]))}</summary>${notesList(e.notes)}<p class="adv-note"><span class="rel-chips">${chip("dataset", "factory-energy")}</span></p></details>` : ""}`;
  }
  // A factory of the Group outside Germany: no statement prints its energy per tonne; what its company publishes about its
  // fuels and projects is listed as recorded, each row with its source.
  function projectsBlock(p) {
    return `<div class="src-disease"><h5>${esc(t("Fuels and energy projects"))}</h5>${notesList(p.notes)}<p class="adv-note">${esc(t("No environmental statement with energy figures for this factory"))} · <span class="rel-chips">${chip("dataset", "factory-energy")}</span></p></div>`;
  }
  // What is published on SBR and Stolbur for the factory's Land and region: the Land's figure of the latest year and the record
  // of the round-5 research (verified rows; the Library's dataset holds every row with its quote).
  function diseaseBlock(f) {
    const d = f.disease;
    if (!d || !(d.ha || d.record?.length)) return "";
    const label = (m) => t(DISEASE_METRIC[m]) || t(m.replaceAll("_", " "));
    return `<div class="src-disease"><h5>${esc(t("SBR and Stolbur in {}", [d.land]))}</h5>
      ${fin(d.ha) ? `<p class="adv-note">${originBadge("external")} ${esc(t("Found on {} ha in {} (JKI; where the pathogens were found, not the loss).", [n0(d.ha), d.year]))}</p>` : ""}
      ${d.record?.length ? `<ul class="src-record">${d.record.map((r) => `<li><span class="src-y">${esc(r.year)}</span> <b>${esc(r.region)}</b> · ${esc(label(r.metric))}${r.value ? `: ${esc(r.value)} ${esc(r.unit)}` : ""}</li>`).join("")}</ul>` : ""}
      <p class="adv-note"><span class="rel-chips">${chip("dataset", "beet-disease-series")}${chip("lens", "disease_sbr")}</span></p></div>`;
  }

  // --- beet quality at the German factories (BISZ, derived) ---------------------------------------------------------
  const withQ = group.filter((f) => f.quality?.years?.length);
  if (withQ.length) {
    const qBody = section(el, { origin: "group", title: t("Beet quality at the German factories"), note: esc(t("Südzucker's own campaign data (BISZ): the sugar content of the beet delivered, week by week, averaged over each campaign weighted by the feed's weekly quantity — derived, not a published average. Extractable sugar by the New Braunschweig formula: sugar − (0.12 × (K + Na) + 0.24 × α-amino-N + 0.48) − 0.6 (mmol/100 g beet).")) });
    const years = [...new Set(withQ.flatMap((f) => f.quality.years))].sort();
    const COLORS = ["#e3b23c", "#8fb4d8", "#9bb84a", "#d0603a", "#c58fd8", "#6fcfc6", "#e8dcc0"];
    let measure = "sugar";
    const ctl = document.createElement("div");
    ctl.className = "adv-row";
    qBody.appendChild(ctl);
    const host = document.createElement("div");
    qBody.appendChild(host);
    const draw = () => seriesChart(host, {
      years: years.map(String), selected: years.length - 1, height: 200, fmt: (v) => `${nf(v, 1)} %`,
      title: measure === "sugar" ? t("Sugar content of the beet delivered, %") : t("Extractable sugar, % of the beet"),
      series: withQ.map((f, k) => ({ key: f.id, label: nm(f), color: COLORS[k % COLORS.length], type: "line",
        values: years.map((y) => { const i = f.quality.years.indexOf(y); return i >= 0 ? f.quality[measure][i] : null; }) })),
    });
    segmented(ctl, { label: t("Measure"), value: measure, options: [{ value: "sugar", label: t("Sugar content") }, { value: "extractable", label: t("Extractable sugar") }], onChange: (v) => { measure = v; draw(); } });
    draw();
    const change = withQ.map((f) => {
      const q = f.quality, n = q.years.length;
      const first = q.sugar.slice(0, 3).reduce((a, b) => a + b, 0) / Math.min(3, n), last = q.sugar.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, n);
      return { f, first, last, d: last - first };
    }).sort((a, b) => a.d - b.d);
    qBody.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Change of the sugar content, mean of the first three campaigns against the last three:"))} ${change.map((c) => `<b>${esc(nm(c.f))}</b> ${esc(`${c.d >= 0 ? "+" : "−"}${nf(Math.abs(c.d), 1)}`)}`).join(" · ")} ${esc(t("percentage points"))}.</p>`);
  }

  // --- beet against the other crops (margins.json) -------------------------------------------------------------------
  const M = await app.loadData("margins");
  if (M?.countries) {
    const mBody = section(el, { origin: "external", title: t("What a hectare earns: beet against the other crops"), note: esc(isDe() ? M.method_de : M.method_en) });
    const CROPS = [["sugar_beet", "Beet"], ["wheat", "Wheat"], ["maize", "Maize"], ["rapeseed", "Rapeseed"]];
    const rows = Object.entries(M.countries).map(([cc, d]) => {
      const years = d.years.filter((y) => d.crops.sugar_beet?.[y]?.margin != null).slice(-3);
      const mean = (crop) => { const v = years.map((y) => d.crops[crop]?.[y]?.margin).filter(fin); return v.length >= Math.min(2, years.length) && v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const bases = (field) => [...new Set(years.map((y) => d.crops.sugar_beet[y][field]))].join("; ");
      const r = { key: cc, cc, years: years.length ? `${years[0]}–${years.at(-1)}` : "", basis: bases("cost_basis"), basis_de: bases("cost_basis_de") };
      for (const [c] of CROPS) r[c] = mean(c);
      const others = CROPS.slice(1).map(([c]) => r[c]).filter(fin);
      r.lead = fin(r.sugar_beet) && others.length ? r.sugar_beet - Math.max(...others) : null;
      return r;
    }).filter((r) => fin(r.sugar_beet));
    const eur = (v) => (fin(v) ? nf(Math.round(v)) : "–");
    createTable(mBody, {
      caption: t("Gross margin per hectare by country and crop"), rows, sort: { key: "lead", dir: "asc" }, maxHeight: 320,
      columns: [
        { key: "cc", label: t("Country"), align: "l", width: "minmax(0,.8fr)", value: (r) => r.cc, text: (r) => `${r.cc} ${r.years}`, tip: (r) => `${t("Costs")}: ${isDe() && r.basis_de ? r.basis_de : r.basis}` },
        ...CROPS.map(([c, l]) => ({ key: c, label: `${t(l)}, €/ha`, value: (r) => r[c], text: (r) => eur(r[c]) })),
        { key: "lead", label: t("Beet's lead"), value: (r) => r.lead, text: (r) => (fin(r.lead) ? `${r.lead >= 0 ? "+" : "−"}${nf(Math.abs(Math.round(r.lead)))}` : "–"), tip: () => t("Beet's margin minus the best of the other three crops") },
      ],
    });
    mBody.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Mean of the latest years with a beet margin (up to three). Where a country publishes no costs of its own, the German KTBL standard costs stand in: the margin is then an estimate. A negative lead means growers earn more with another crop."))}</p>`);
  }

  // --- what buyers offer for beet: contract terms as published (the Library's dataset of round 5) ------------------------
  const terms = await loadDataset("beet-contract-terms");
  if (terms?.rows?.length) {
    const col = (k) => terms.columns.findIndex((c) => c.key === k);
    const C = Object.fromEntries(["company", "country", "year", "term", "value", "unit", "detail", "source_url"].map((k) => [k, col(k)]));
    const termName = (m) => t(TERM[m] || m.replaceAll("_", " "));
    const rows = terms.rows.filter((r) => String(r[C.unit] || "").startsWith("EUR/t")).map((r, k) => ({ key: k, year: r[C.year], company: r[C.company], country: r[C.country], term: r[C.term],
      price: r[C.value], unit: r[C.unit], detail: r[C.detail], url: r[C.source_url] }));
    const cBody = section(el, { origin: "mixed", title: t("What buyers offer for beet: contract terms"), note: esc(t("Minimum and base prices, premiums and price components that sugar companies and growers' associations published for 2020–2027, as published. The bases differ — 16 % or 18 % sugar, whole or topped beet, with or without premiums — so read the basis of a row before comparing it with another.")) });
    createTable(cBody, {
      caption: t("Beet contract terms in euros per tonne"), rows, sort: { key: "year", dir: "desc" }, maxHeight: 320, search: t("Filter terms"), searchText: (r) => `${r.company} ${r.country} ${r.term} ${r.detail}`,
      columns: [
        { key: "year", label: t("Year"), width: "54px", value: (r) => String(r.year).padStart(6, "0"), text: (r) => String(r.year) },
        { key: "company", label: t("Company"), align: "l", width: "minmax(0,1.1fr)", value: (r) => r.company, text: (r) => `${r.company}, ${co(r)}`, tip: (r) => r.detail || "" },
        { key: "term", label: t("Term"), align: "l", width: "minmax(0,1.5fr)", value: (r) => r.term, text: (r) => termName(r.term) },
        { key: "price", label: t("As published"), align: "l", width: "minmax(0,1.2fr)", value: (r) => r.price, text: (r) => String(r.price) },
        { key: "unit", label: t("Basis"), align: "l", width: "minmax(0,1.2fr)", value: (r) => r.unit, text: (r) => String(r.unit), hideBelow: 520 },
      ],
    });
    cBody.insertAdjacentHTML("beforeend", `<p class="adv-note"><span class="rel-chips">${chip("dataset", "beet-contract-terms")}</span></p>`);
  }

  // --- two plain lists, no weights ----------------------------------------------------------------------------------
  const regions = S.regions.map((r) => ({ ...r, key: r.id }));
  const below = regions.filter((r) => r.share_group >= 0.5 && fin(r.yield) && fin(ref.beet_yield) && r.yield < ref.beet_yield).sort((a, b) => a.yield - b.yield);
  const above = regions.filter((r) => r.share_group < 0.2 && fin(r.yield) && fin(ref.beet_yield) && r.yield > ref.beet_yield && r.beet_ha >= 5000).sort((a, b) => b.yield * b.beet_ha - a.yield * a.beet_ha);
  const quick = (title, note, rows, sub) => {
    const body = section(el, { origin: "mixed", title, note: esc(note) });
    body.innerHTML = rows.length ? `<div class="src-quick">${rows.slice(0, 8).map((r) => `<button type="button" class="src-q" data-reg="${esc(r.id)}">
      <b>${esc(nm(r))}</b>${co(r) && co(r) !== nm(r) ? ` <span>${esc(co(r))}</span>` : ""}<span class="v">${esc(tha(r.yield))} · ${esc(ha(r.beet_ha))}</span><span class="s">${esc(sub(r))}</span></button>`).join("")}</div>` : `<p class="adv-empty">${esc(t("No region fits."))}</p>`;
    body.addEventListener("pointerover", (e) => { const b = e.target.closest("[data-reg]"); link.hover(b ? regionHi(b.dataset.reg) : null); });
    body.addEventListener("pointerleave", () => link.hover(null));
    body.addEventListener("click", (e) => { const b = e.target.closest("[data-reg]"); if (b) focusRegion(b.dataset.reg); });
  };
  const byId = new Map(regions.map((r) => [r.id, r]));
  const regionHi = (id) => ({ cells: new Set(byId.get(id)?.cells || []), dimOthers: true, color: "#fff3c4" });
  function focusRegion(id) {
    const r = byId.get(id);
    if (!r) return;
    link.base(regionHi(id));
    app.flyTo(r.x, r.y, Math.max(app.cam.scale, app.cam.fitScale * 2.5));
  }
  quick(t("Below the Group average, inside its catchments"), t("Regions where at least half the beet lies in Group catchments and Eurostat's yield is below the Group average of {} t/ha ({}), lowest first.", [ref.beet_yield, ref.fy]),
    below, (r) => `${t("Group share")} ${pc(r.share_group, 0)} · ${sgn((r.yield / ref.beet_yield - 1) * 100)} ${t("against the Group average")}`);
  quick(t("Above the Group average, where the Group is not"), t("Regions with at least 5,000 ha of beet, under a fifth of it in Group catchments, and a yield above the Group average: by harvest, largest first. Rival-held beet is contracted to someone else."),
    above, (r) => `${t("rival")} ${pc(r.share_rival, 0)} · ${t("none")} ${pc(r.share_none, 0)} · ${km(r.km_group)} ${t("to a Group factory")}`);

  // --- the what-if score ---------------------------------------------------------------------------------------------
  const wBody = section(el, { origin: "mixed", title: t("What if: rank the regions by your own weights"), note: esc(t("A what-if, not a finding: each criterion is scaled from 0 (the lowest region shown) to 1 (the highest) and weighted as you set it; nothing of it is stored or linked.")) });
  wBody.parentElement.classList.add("src-whatif");
  const w = { ...START };
  let view = "all";
  wBody.innerHTML = `<div class="src-sliders">${CRITERIA.map((c) => `<label class="src-sl"><span class="l">${esc(t(c.label))}${c.dir < 0 ? ` <span class="src-dir">(${esc(t(c.id === "near" ? "closer is better" : "less is better"))})</span>` : ""}</span>
      <input type="range" min="0" max="100" step="5" value="${w[c.id]}" data-w="${c.id}" aria-label="${esc(t("Weight of {}", [t(c.label)]))}"><output data-o="${c.id}">${w[c.id]}</output></label>`).join("")}</div>
    <div class="adv-row src-views" role="radiogroup" aria-label="${esc(t("Regions"))}">${VIEWS.map(([id, label]) => `<button type="button" class="adv-mini" role="radio" data-view="${id}" aria-checked="${id === view}">${esc(t(label))}</button>`).join("")}
      <button type="button" class="adv-mini" data-paint>${esc(t("Show the score on the map"))}</button><button type="button" class="adv-mini" data-reset>${esc(t("Reset"))}</button></div>
    <p class="src-formula"></p><div class="src-table"></div>`;
  const formula = wBody.querySelector(".src-formula");
  const shown = () => regions.filter((r) => (view === "ours" ? r.share_group >= 0.5 : view === "notours" ? r.share_group < 0.5 : true));
  function scored() {
    const rows = shown();
    const span = Object.fromEntries(CRITERIA.map((c) => {
      const vs = rows.map(c.v).filter(fin);
      return [c.id, vs.length ? [Math.min(...vs), Math.max(...vs)] : [0, 1]];
    }));
    const total = CRITERIA.reduce((s, c) => s + w[c.id], 0) || 1;
    return rows.map((r) => {
      let s = 0, used = 0;
      for (const c of CRITERIA) {
        const v = c.v(r);
        if (!w[c.id]) continue;
        if (!fin(v)) continue; // a missing figure counts for nothing, and the weight it would have had is left out
        const [lo, hi] = span[c.id];
        const x = hi > lo ? (v - lo) / (hi - lo) : 0.5;
        s += w[c.id] * (c.dir > 0 ? x : 1 - x);
        used += w[c.id];
      }
      return { ...r, score: used ? (s / used) * 100 : null, weightUsed: used / total };
    });
  }
  const sTable = createTable(wBody.querySelector(".src-table"), {
    caption: t("Regions ranked by the what-if score"), rows: [], sort: { key: "score", dir: "desc" }, maxHeight: 340, rank: true,
    search: t("Filter regions"), searchText: (r) => `${r.name} ${r.name_de} ${r.country} ${co(r)}`,
    columns: [
      { key: "name", label: t("Region"), align: "l", width: "minmax(0,1.5fr)", value: (r) => nm(r), text: place },
      { key: "score", label: t("Score"), value: (r) => r.score, text: (r) => (fin(r.score) ? nf(r.score, 0) : "–"), tip: () => t("What-if: your weights, not a finding") },
      { key: "ha", label: t("Beet, ha"), value: (r) => r.beet_ha, text: (r) => n0(r.beet_ha) },
      { key: "yield", label: t("t/ha"), value: (r) => r.yield, text: (r) => n0(r.yield, 1) },
      { key: "sugar", label: t("Sugar"), value: (r) => r.sugar_content, text: (r) => pc(r.sugar_content), hideBelow: 400 },
      { key: "km", label: t("km to Group"), value: (r) => r.km_group, text: (r) => n0(r.km_group), hideBelow: 440 },
      { key: "own", label: t("Group / rival / none"), value: (r) => r.share_group, text: (r) => `${pc(r.share_group, 0)} / ${pc(r.share_rival, 0)} / ${pc(r.share_none, 0)}`, hideBelow: 560 },
    ],
    onHover: (r) => link.hover(r ? regionHi(r.id) : null),
    onClick: (r) => focusRegion(r.id),
  });
  let painted = false;
  function paint() {
    const n = app.w.grid.size;
    const values = new Array(n).fill(null);
    for (const r of scored()) if (fin(r.score)) for (const c of r.cells) values[c] = r.score;
    ctx.setLens({
      id: "adv-sourcing-score", group: "sourcing", origin: "mixed", name: t("What-if score of the beet regions"), icon: "k-sugar_beet", emoji: "🌱",
      unit: t("score, 0–100"), format: "int", scale: "linear", domain: [0, 100], higher_is: "good",
      ramp: ["#2a1d05", "#6b4a12", "#b8862a", "#e3c25c", "#f6ea8a", "#fffbe0"],
      description: t("A what-if, not a finding: your weights over yield, sugar content, beet area, distance to a Group factory and rival hold, by region (model catchments, Eurostat and Destatis beet)."),
      source: "", values, noLink: true,
    });
    painted = true;
  }
  function redraw() {
    const parts = CRITERIA.filter((c) => w[c.id]).map((c) => `${w[c.id]} × ${t(c.label)}${c.dir < 0 ? ` (${t("reversed")})` : ""}`);
    formula.textContent = `${t("Score")} = 100 × (${parts.join(" + ") || "0"}) ÷ ${CRITERIA.reduce((s, c) => s + w[c.id], 0)}; ${t("each criterion scaled 0–1 over the {} regions shown; a missing figure leaves its weight out.", [shown().length])}`;
    sTable.setRows(scored());
    if (painted) paint();
  }
  wBody.addEventListener("input", (e) => {
    const id = e.target.dataset?.w;
    if (!id) return;
    w[id] = +e.target.value;
    wBody.querySelector(`[data-o="${id}"]`).textContent = String(w[id]);
    redraw();
  });
  wBody.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]");
    if (v) {
      view = v.dataset.view;
      wBody.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === view)));
      redraw();
    }
    if (e.target.closest("[data-paint]")) paint();
    if (e.target.closest("[data-reset]")) {
      Object.assign(w, START);
      wBody.querySelectorAll("[data-w]").forEach((i) => { i.value = w[i.dataset.w]; wBody.querySelector(`[data-o="${i.dataset.w}"]`).textContent = String(w[i.dataset.w]); });
      redraw();
    }
  });
  redraw();

  el.insertAdjacentHTML("beforeend", `<footer class="adv-sources"><h4>${esc(t("Read with care"))}</h4><ul class="adv-caveats">
    <li>${esc(t("The catchments are a model: a factory's real catchment follows contracts, roads and history, not a straight line. Published averages are 40 to 50 km from field to factory (Roye, Offstein, Tiense Suiker)."))}</li>
    <li>${esc(t("Beet by region is Eurostat's (in Germany the Länder's, Destatis): it counts every grower's beet, the Group's and its rivals' alike."))}</li>
    <li>${esc(t("Sugar content is a national figure; the Group's own sugar content ({}) is one number for the whole segment.", [pc(ref.sugar_content)]))}</li>
    <li>${esc(t("Rival factories as researched: capacity is unpublished for most, so every factory counts alike."))}</li>
  </ul><button type="button" class="adv-link" data-pedia="Sources">${esc(t("All sources, files and checksums in the Almanac"))}</button></footer>`);
  return {};
}
