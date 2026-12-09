// Energy per tonne of products, by factory (web/data/europe/energy.json, pipeline/build/energy.py): what the German
// sugar factories' EMAS environmental statements print — the Group's seven sites and Nordzucker's five — and the average
// Nordzucker prints for its sites. Per tonne of products is the one yardstick both companies publish; it is not per tonne
// of beet or of sugar. Mounted by the Climate advisor; the Watchlist's energy and price items point here.
import { t, isDe, nf } from "../../../i18n.js";
import { esc, fin } from "../core/util.js";
import { createTable } from "../core/table.js";
import { rowsHighlight } from "../core/data.js";
import { section, tiles } from "../core/view.js";
import { chip } from "../../../ui/related.js";
import { notesList } from "./energyMeta.js";

const nm = (f) => (isDe() && f.name_de) || f.name;
const f2 = (v) => (fin(v) ? nf(v, 2) : "–");
const pc = (v) => (fin(v) ? `${nf(v, 1)} %` : "–");
const sgn = (v) => (fin(v) ? `${v >= 0 ? "+" : "−"}${nf(Math.abs(v), 0)} %` : "–");
const gwh = (v) => (fin(v) ? nf(v / 1000, 0) : "–");

export async function mountEnergy(ctx) {
  const { app, el, link, data } = ctx;
  const E = await app.loadData("energy");
  if (!E?.factories?.length) {
    el.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">${esc(t("The figures of the environmental statements are not part of this data build."))}</p>`);
    return;
  }
  const y = String(E.latest);
  const nz = E.nordzucker || {};
  const mine = (E.benchmarks || {}).group_sugar_sites || {};
  const theirs = (E.benchmarks || {}).nordzucker_sites || {};
  const sites = data?.levels?.sites;
  const siteOf = (r) => (r?.owner === "group" ? sites?.allRows?.find((x) => x.key === r.id) : null);
  // A rival's name in the data starts with its company ("Nordzucker Uelzen"): the column beside says the company.
  const short = (r) => (r.owner === "rival" ? nm(r).replace(/^Nordzucker\s+/i, "") : nm(r));
  const whole = (r) => !r.sugar_only; // a site the statement shares with other plants of the Group

  const body = section(el, { origin: "mixed", title: t("Energy and emissions per tonne of products"), note: esc(isDe() ? E.basis_de : E.basis_en) });
  body.insertAdjacentHTML("beforeend", tiles([
    { label: t("Group's sugar-only sites, {}", [y]), value: f2(mine.intensity), sub: `${t("MWh per tonne of products")} · ${t("{} factories", [mine.factories])}`, color: "#c9a45c" },
    { label: t("Nordzucker's average, {}", [nz.year]), value: f2(nz.intensity), sub: t("MWh per tonne of products"), color: "#8fb4d8" },
    { label: t("Energy above that average"), value: gwh((E.benchmarks || {}).gap?.mwh), sub: t("GWh a year, all five sites together"), color: "#d0603a" },
    { label: t("Renewable share"), sub: `${t("Group's sugar-only sites")} ${pc(mine.renewable_share)} · Nordzucker ${pc(theirs.renewable_share)}`, value: pc(mine.renewable_share), color: "#9bb84a" },
  ]));
  const rows = E.factories.map((f) => {
    const d = f.years[y] || {};
    return { ...f, key: f.id, d, latest: d.intensity, vs: fin(d.intensity) && fin(nz.intensity) ? (d.intensity / nz.intensity - 1) * 100 : null };
  });
  createTable(body, {
    caption: t("Energy per tonne of products by factory"), rows, sort: { key: "latest", dir: "desc" }, maxHeight: 360,
    columns: [
      { key: "name", label: t("Factory"), align: "l", width: "minmax(0,1fr)", value: (r) => nm(r), text: (r) => `${short(r)}${whole(r) ? " †" : ""}`,
        tip: (r) => [whole(r) ? (isDe() ? r.site_note_de : r.site_note_en) : "", t("{}: {} GWh of energy", [y, gwh(r.d.energy_mwh)]),
          ...E.years.filter((yy) => yy !== +y).map((yy) => t("{}: {} MWh per tonne of products", [yy, f2(r.years[String(yy)]?.intensity)]))].filter(Boolean).join(" · ") },
      { key: "owner", label: t("Company"), short: isDe() ? "Unter&shy;nehmen" : null, align: "l", width: "78px", value: (r) => r.owner, text: (r) => (r.owner === "group" ? "Südzucker" : "Nordzucker") },  // "Unternehmen" is a hair wider than its column in German: it breaks with a hyphen
      ...E.years.map((yy, k) => ({ key: `y${yy}`, label: `${yy} · ${t("MWh/t")}`, width: "58px", value: (r) => r.years[String(yy)]?.intensity, text: (r) => f2(r.years[String(yy)]?.intensity),
        hideBelow: [560, 430][k] })),  // the earlier years give way on a narrow dock or a phone; they stay in the name's tip
      { key: "vs", label: t("vs average"), width: "82px", value: (r) => r.vs, text: (r) => sgn(r.vs), tip: () => t("{} against the average Nordzucker prints for its sites ({})", [y, f2(nz.intensity)]) },  // wide enough for "Abweichung vom Mittel" on two lines
      { key: "renew", label: t("Renewable"), value: (r) => r.d.renewable_share, text: (r) => pc(r.d.renewable_share), hideBelow: 560 },
      { key: "co2", label: t("t CO₂e/t"), value: (r) => r.d.co2e_per_t, text: (r) => f2(r.d.co2e_per_t), hideBelow: 480 },
    ],
    onHover: (r) => { const row = siteOf(r); link.hover(row ? rowsHighlight(sites, [row], { dim: true }) : null); },
    onClick: (r) => { const row = siteOf(r); if (row) sites.focus(row); },
  });
  const statements = [...new Map(E.factories.map((f) => [f.source_url, f])).values()];
  body.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("† A whole site: the statement covers other plants of the Group too (hover the name)."))}</p>
    <p class="adv-note">${esc(t("Nordzucker's statements also print the beet its sites process per tonne of products: their average comes to {} MWh per tonne of beet. The Group's statements name no beet quantity, so there is no such figure for its factories.", [f2(nz.energy_per_t_beet)]))}
    <span class="rel-chips">${chip("dataset", "factory-energy")}</span></p>
    <p class="adv-note">${esc(t("The statements:"))} ${statements.map((f) => `<a href="${esc(f.source_url)}" target="_blank" rel="noopener">${esc(nm(f))}</a>`).join(", ")}</p>`);
  // The Group's factories outside Germany: no statement prints figures per tonne of products for them, so they are not in the
  // table; what their companies publish about their fuels and projects is listed here, as recorded.
  const outside = [...(E.projects || [])].sort((a, b) => nm(a).localeCompare(nm(b), isDe() ? "de" : "en"));
  if (outside.length) {
    body.insertAdjacentHTML("beforeend", `<details class="src-more"><summary>${esc(t("Fuels and projects at the Group's factories outside Germany ({})", [outside.length]))}</summary>
      <p class="adv-note">${esc(t("No environmental statement prints figures per tonne of products for these sites. What their companies publish about fuels and projects, as recorded:"))}</p>
      ${outside.map((p) => `<p class="adv-note"><b>${esc(nm(p))}</b></p>${notesList(p.notes)}`).join("")}
      <p class="adv-note"><span class="rel-chips">${chip("dataset", "factory-energy")}</span></p></details>`);
  }
}
