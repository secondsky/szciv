import { esc, int, compact } from "../format.js";
import { FOREIGN, isOutlineCanvas } from "../world.js";
import { formatLensValue } from "./lenses.js";
import { glyph } from "./icon.js";
import { pick, t } from "../i18n.js";
import { divisionName } from "./site.js";

const box = () => document.getElementById("tooltip");

// Names of the terrain tables are English in world.json; the dictionary has them ("Mixed forest" → "Mischwald").
const nameOf = (table, id) => { const n = table.find((x) => x.id === id)?.name; return n ? t(n) : ""; };
// A county (NUTS-2 region) is a proper name: shown in its own element, never matched by a translation template.
const county = (raw, i) => (raw.county[i] >= 0 ? `<span translate="no">${esc(pick(raw.counties[raw.county[i]], "name"))}, </span>` : "");
const stateName = (raw, o) => `<span translate="no">${esc(pick(raw.states[o], "name"))}</span>`;
const siteHead = (city) => `<b>${esc(pick(city, "name"))}</b>${city.ruin ? ` <span class="lq closed">${esc(t("ruins"))}</span>` : ""} <span class="muted">· ${esc(t("size {}", [city.size ?? "–"]))}</span>`;

// A land hex in words: [what it is (cover and relief, world.json's tables), its elevation]. The cell tooltip's first
// line — and a row of the site panel, for readers who have no pointer to hover with.
export function terrainOf(w, i) {
  if (isOutlineCanvas(w)) return [t("Land"), ""]; // outlines only: no elevation model is sampled, so every land hex is the same
  const raw = w.raw;
  const cover = w.cover[i] > 0 ? nameOf(w.tables.cover, w.cover[i]) : null;
  const relief = w.relief[i] > 0 ? nameOf(w.tables.relief, w.relief[i]) : null;
  const terrain = [cover, relief].filter(Boolean).join(" · ") || relief || t("Land");
  return [terrain, t("{} m", [int(raw.elev[i])])];
}

export function showCellTooltip(mx, my, w, i, lens, showResources = true) {
  const raw = w.raw;
  const lines = [];
  const city = w.cityByCell.get(i);
  if (city) lines.push(`${siteHead(city)} <span class="muted">· ${esc(pick(city, "full"))}</span>`);

  const wt = w.water[i];
  if (wt) {
    const depth = !isOutlineCanvas(w) && raw.elev[i] < 0 ? ` <span class="muted">· ${esc(t("{} m deep", [int(-raw.elev[i])]))}</span>` : "";
    lines.push(`<b>${esc(nameOf(w.tables.water, wt) || t("Water"))}</b>${depth}`);
  } else {
    const [terrain, elevation] = terrainOf(w, i);
    lines.push(`<b>${esc(terrain)}</b>${elevation ? ` <span class="muted">· ${esc(elevation)}</span>` : ""}`);
  }
  const o = raw.owner[i];
  if (o >= 0) {
    lines.push(`${county(raw, i)}${stateName(raw, o)}`);
    if (lens) lines.push(`${glyph(lens, 13)} <span translate="no">${esc(pick(lens, "name"))}</span>: <b>${esc(formatLensValue(lens, lens.values[i]))}</b>`);
  } else if (o === FOREIGN) {
    lines.push(`<span class="muted">${esc(t(isOutlineCanvas(w) ? "Land outside the states of this map" : "Outside the statistical map of Europe"))}</span>`);
  }
  const res = showResources && w.resources?.byCell.get(i);
  if (res) {
    for (const it of res.slice(0, 4)) {
      const type = w.resources.typeById.get(it.type);
      const amount = it.value == null ? "" : Math.abs(it.value) < 1e6 ? int(it.value) : compact(it.value);
      const val = amount ? ` · ${amount}${type.unit ? " " + esc(type.unit) : ""}` : "";
      const kind = it.name && it.name !== type.name ? ` <span class="muted">· ${esc(pick(type, "name"))}${val}</span>` : `<span class="muted">${val}</span>`;
      lines.push(`<span style="color:${esc(type.color || "#efe4c6")}">${glyph(type, 13)}</span> ${esc(it.name || pick(type, "name"))}${kind}`);
    }
    if (res.length > 4) lines.push(`<span class="muted">${esc(t("+{} more", [res.length - 4]))}</span>`);
  }
  if (city) lines.push(`<span class="muted">${esc(t("Click to open the site"))}</span>`);
  else if (o >= 0) lines.push(`<span class="muted">${esc(t("Click to open {}", [pick(raw.states[o], "name")]))}</span>`);
  show(mx, my, lines.join("<br>"));
}



/**
 * A tooltip with ready-made content: a string is HTML (escape any data yourself with format.js esc), {text} is
 * plain text. Used for registered static layers' tooltip(item).
 */
export function showHtmlTooltip(mx, my, content) {
  if (content == null || content === "") return hideTooltip();
  const html = typeof content === "string" ? content : esc(content.text ?? "");
  show(mx, my, html);
}

export function showCityTooltip(mx, my, city) {
  const plants = city.plants || [];
  show(mx, my, `${siteHead(city)}<br><span class="muted">${esc(pick(city, "full"))} · ${esc(city.divisions.map((d) => divisionName(d)).join(", "))}</span><br><span class="muted">${esc(t("Click to open the site"))}${
    plants.length ? " " + esc(plants.length === 1 ? t("(1 plant)") : t("({} plants)", [plants.length])) : ""}</span>`);
}

function show(mx, my, html) {
  const el = box();
  el.innerHTML = html;
  el.hidden = false;
  const r = el.getBoundingClientRect();
  el.style.left = Math.max(4, Math.min(window.innerWidth - r.width - 8, mx + 16)) + "px";
  el.style.top = Math.max(4, Math.min(window.innerHeight - r.height - 8, my + 16)) + "px";
}

export function hideTooltip() {
  box().hidden = true;
}
