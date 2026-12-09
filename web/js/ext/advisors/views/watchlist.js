// Watchlist advisor (the Steward of the Harvest's watch): the issues and opportunities that printed rules find in the
// Group's beet and factories (web/data/europe/watchlist.json, pipeline/build/watchlist.py), with the hand-written
// readings above them. Every item carries its figures, whether they are published, derived (arithmetic on published
// figures), model (the catchment model) or estimate (a published figure carried further with a stated assumption), the rule
// that raised it and its sources; the suggestion is the app's reading, marked as such — not a decision of the Group's. Where
// an advisor shows the figures behind a rule in full, the item links to it.
import { t, isDe, bi } from "../../../i18n.js";
import { esc } from "../core/util.js";
import { section, segmented } from "../core/view.js";
import { tiles } from "./common.js";
import { originBadge } from "../../../ui/provenance.js";
import { safeUrl } from "../../../ui/site.js";
import { chip } from "../../../ui/related.js";

const KIND = { issue: ["Issue", "#d0603a"], risk: ["Risk", "#e3b23c"], opportunity: ["Opportunity", "#9bb84a"], strength: ["Strength", "#8fb4d8"] };
const BASIS = { model: "model", derived: "derived", published: "published", estimate: "estimate" };
// The advisor that shows the figures behind a rule in full (energyTable.js in the Climate advisor; the Sourcing advisor's tables).
const ADVISOR_OF = { energy_high: "climate", gas_price_high: "climate", power_price_high: "climate", co2_gap: "climate", sugar_decline: "sourcing", extractable_low: "sourcing",
  yield_low: "sourcing", yield_high: "sourcing", short_campaign: "sourcing", long_campaign: "sourcing", beet_margin_behind: "sourcing", beet_margin_lead: "sourcing" };
const OPEN = { climate: "Open the Climate advisor", sourcing: "Open the Sourcing advisor" };
const txt = (o, k) => (isDe() ? o[`${k}_de`] : o[`${k}_en`]) || o[`${k}_en`] || "";

export async function mount(ctx) {
  const { app, el, link } = ctx;
  const W = await app.loadData("watchlist");
  if (!W?.items) {
    el.innerHTML = `<p class="adv-empty pad">${esc(t("The Watchlist is not part of this data build."))}</p>`;
    return {};
  }
  const S = await app.loadData("sourcing");
  const count = (k) => W.items.filter((i) => i.kind === k).length;
  el.insertAdjacentHTML("beforeend", tiles(Object.entries(KIND).map(([k, [label, color]]) => ({ label: t(label === "Opportunity" ? "Opportunities" : `${label}s`), value: String(count(k)), sub: t("raised by the rules"), color }))));
  el.insertAdjacentHTML("beforeend", `<p class="adv-callout">${esc(t("The suggestions are the app's reading of public figures, by printed rules — not decisions or views of the Südzucker Group. Every item says which figures it rests on and whether they are published, derived, modelled or estimated."))}</p>`);

  // --- the readings -----------------------------------------------------------------------------------------------
  const nBody = section(el, { origin: "mixed", title: t("The reading"), note: esc(t("Written by hand from the figures below, dated; each cited figure is checked on every build, and a note whose figures have moved is marked.")) });
  nBody.innerHTML = W.notes.map((n) => `<article class="wl-note${n.stale?.length ? " stale" : ""}">
      <h4>${esc(txt(n, "title"))}</h4>
      ${n.stale?.length ? `<p class="wl-stale">${esc(t("Figures have moved since this was written ({}): read with care.", [n.stale.map((s) => s.ref.split(":").slice(1).join(" ")).join(", ")]))}</p>` : ""}
      <p>${esc(txt(n, "text"))}</p>
      <p class="wl-meta">${esc(t("Written {}", [n.date]))} · ${esc(t("{} figures cited", [n.cites.length]))} <span class="rel-chips">${(n.links || []).map((l) => chip(l.kind, l.id)).join("")}</span></p>
    </article>`).join("");

  // --- the items ----------------------------------------------------------------------------------------------------
  const lBody = section(el, { origin: "mixed", title: t("Issues and opportunities"), note: esc(t("Click an item to see it on the map. “Rule” shows the threshold that raised it.")) });
  const ctl = document.createElement("div");
  ctl.className = "adv-row";
  lBody.appendChild(ctl);
  const list = document.createElement("div");
  list.className = "wl-list";
  lBody.appendChild(list);
  const state = { area: "all", kind: "all" };
  const rules = new Map(W.rules.map((r) => [r.id, r]));
  const factories = new Map((S?.factories || []).map((f) => [f.id, f]));
  const cellsOf = (sub) => {
    if (sub.cells) return sub.cells;
    if (!S) return [];
    const k = S.factories.findIndex((f) => f.id === sub.id);
    return S.cells.filter((c, i) => S.cell_factory[i] === k);
  };
  const hi = (it) => ({ cells: new Set(cellsOf(it.subject)), dimOthers: true, color: KIND[it.kind][1] });
  function draw() {
    const rows = W.items.filter((i) => (state.area === "all" || i.area === state.area) && (state.kind === "all" || i.kind === state.kind));
    list.innerHTML = rows.length ? rows.map((it, k) => {
      const [label, color] = KIND[it.kind];
      const r = rules.get(it.rule);
      const src = it.sources.map((s) => { const u = safeUrl(s); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace(/^www\./, ""))}</a>` : esc(t(s)); }).join(", ");  // a named source (not an address) in the interface language
      return `<article class="wl-item" data-i="${k}" style="--wl:${color}" tabindex="0">
        <div class="wl-head"><span class="wl-kind">${esc(t(label))}</span><span class="wl-sev" aria-label="${esc(t("severity {} of 3", [it.severity]))}">${"●".repeat(it.severity)}${"○".repeat(3 - it.severity)}</span>
          <span class="src-model">${esc(t(BASIS[it.basis] || it.basis))}</span><span class="wl-area">${esc(bi(W.areas[it.area], "name"))}</span></div>
        <h4>${esc(txt(it, "title"))}</h4>
        <p>${esc(txt(it, "text"))}</p>
        <details><summary>${esc(t("Rule"))}</summary><p>${esc(txt(r, "rule"))}</p></details>
        <p class="wl-meta">${esc(t("Sources"))}: ${src}${it.subject.type === "factory" && factories.has(it.subject.id) ? ` · <button type="button" class="adv-link" data-site="${esc(it.subject.id)}">${esc(t("Open the site"))}</button>` : ""}${ADVISOR_OF[it.rule] ? ` · <button type="button" class="adv-link" data-adv="${ADVISOR_OF[it.rule]}">${esc(t(OPEN[ADVISOR_OF[it.rule]]))}</button>` : ""}</p>
      </article>`;
    }).join("") : `<p class="adv-empty">${esc(t("No item fits the filter."))}</p>`;
    list.__rows = rows;
  }
  const areaOpts = [{ value: "all", label: t("All") }, ...Object.keys(W.areas).map((a) => ({ value: a, label: bi(W.areas[a], "name") }))];
  segmented(ctl, { label: t("Area"), value: state.area, options: areaOpts, onChange: (v) => { state.area = v; draw(); } });
  const ctl2 = document.createElement("div");
  ctl2.className = "adv-row";
  lBody.insertBefore(ctl2, list);
  segmented(ctl2, { label: t("Kind"), value: state.kind, options: [{ value: "all", label: t("All") }, ...Object.entries(KIND).map(([k, [l]]) => ({ value: k, label: t(l) }))], onChange: (v) => { state.kind = v; draw(); } });
  draw();
  const itemOf = (e) => { const a = e.target.closest?.(".wl-item"); return a ? list.__rows[+a.dataset.i] : null; };
  list.addEventListener("pointerover", (e) => { const it = itemOf(e); link.hover(it ? hi(it) : null); });
  list.addEventListener("pointerleave", () => link.hover(null));
  list.addEventListener("click", (e) => {
    const s = e.target.closest("[data-site]");
    if (s) { app.selectCity(s.dataset.site, { fly: true }); return; }
    const a = e.target.closest("[data-adv]");
    if (a) { ctx.switchTo(a.dataset.adv); return; }
    if (e.target.closest("summary, a, details")) return;
    const it = itemOf(e);
    if (!it) return;
    link.base(hi(it));
    app.flyTo(it.subject.x, it.subject.y, Math.max(app.cam.scale, app.cam.fitScale * 2.5));
  });
  list.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.classList?.contains("wl-item")) e.target.click(); });

  el.insertAdjacentHTML("beforeend", `<footer class="adv-sources"><h4>${esc(t("Read with care"))}</h4><ul class="adv-caveats">
    <li>${esc(t("Items marked “model” rest on the nearest-factory catchments, which can differ from a factory's real catchment by a factor of two where it is published (Offstein's growers farm about 23,000 ha; the model gives 9,255 ha)."))}</li>
    <li>${esc(t("“Derived” figures are computed from published data: BISZ weekly values averaged per campaign, campaign days from start and end dates, weather summarised from daily ERA5 data."))}</li>
    <li>${esc(t("Items marked “estimate” carry a published figure further with a stated assumption — a factory's energy use from its beet volume at Nordzucker's average of 0.22 MWh per tonne of beet, or a saving from closing a gap. They are orders of magnitude, not figures of the Group's."))}</li>
    <li>${esc(t("Disease areas count where SBR or Stolbur were found, even on single plants (JKI); they do not measure the loss."))}</li>
  </ul>${originBadge("mixed", { label: true })}</footer>`);
  return {};
}
