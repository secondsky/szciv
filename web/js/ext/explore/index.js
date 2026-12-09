// Explore: one way into everything the map holds, sorted into six areas, each entry marked with whose data it is.
//
//   Themes     the questions that cut across the app (web/data/europe/topics.json): each theme's lenses, advisors,
//              Boardroom roles, Library datasets and Almanac pages side by side
//   Map        every lens, the Group's first and the public ones after, and the map layers
//   Places     the countries with Group sites, and their sites
//   Numbers    the advisors and the Library's datasets by group
//   History    the timeline, the Heritage advisor, the Almanac's history and the dated events by era
//   Boardroom  the eight role dashboards
//
//   top-bar button "Explore", key E, URL hash #explore=<area> (or #explore=themes:<theme>)
//   app.explore = {open(area?, focus?), close(), toggle(), isOpen}
// It also fills the top-bar search with lenses, datasets, advisors, roles, Almanac pages, themes, events and rivals.
// Nothing here is data of its own: every list is read from the files the other parts of the app load.
import { esc } from "../../format.js";
import { icon, glyph } from "../../ui/icon.js";
import { bi, isDe, pick, t } from "../../i18n.js";
import { originBadge } from "../../ui/provenance.js";
import { boardFile, chip, installRelated, libraryIndex, membersOf, openRelated, topics } from "../../ui/related.js";
import { GLOBE } from "../../app/scene.js";
import { kindIcon } from "../../ui/site.js";

const AREAS = [
  { id: "themes", name: "Themes", icon: "map" },
  { id: "map", name: "Map", icon: "layers" },
  { id: "places", name: "Places", icon: "pop" },
  { id: "numbers", name: "Numbers", icon: "pedia" },
  { id: "history", name: "History", icon: "book" },
  { id: "board", name: "Boardroom", icon: "g-people" },
];
const ORIGINS = [["all", "All data"], ["group", "Südzucker data"], ["external", "Public data"]];
// The kinds of a theme's members, as the theme card lists them.
const MEMBER_HEAD = { lens: "On the map", advisor: "Advisors", role: "Boardroom", dataset: "Library", pedia: "Almanac" };
const firstSentence = (s) => { const m = String(s || "").match(/^.*?[.!?](\s|$)/); return (m ? m[0] : String(s || "")).trim(); };
const fyLabel = (y) => `${y}/${String(y + 1).slice(-2)}`;

function injectCss() {
  if (document.getElementById("explore-css")) return;
  const l = document.createElement("link");
  l.id = "explore-css";
  l.rel = "stylesheet";
  l.href = new URL("../../../css/explore.css", import.meta.url).href;
  document.head.appendChild(l);
}

export function install(app) {
  injectCss();
  const relatedReady = installRelated(app);
  // The Boardroom is a view of the Europe map (ext/boardroom installs it there only): its area exists where the app has it.
  const areas = AREAS.filter((a) => a.id !== "board" || app.board);
  const areaIds = new Set(areas.map((a) => a.id));
  // "Public data" is offered where the map has any: a scene that carries the Group's data alone has none (the land's
  // outlines are its one public source, and the Almanac names them).
  const origins = ORIGINS.filter(([id]) => id !== "external" || app.scene?.statistics !== false);
  const st = { area: "themes", focus: null, origin: "all", q: "" };
  // The other map, with the fiscal year of this one (app.year — the address bar follows the view a tick later) and a
  // country (its code) or a site (by the key of one of its plants) chosen.
  const toOtherMap = (key, value) => {
    const h = new URLSearchParams();
    if (app.year != null) h.set("fy", String(app.year));
    h.set(key, value);
    return app.scene.otherUrl({ city: null, hash: "#" + h.toString() });
  };
  let restoreFocus = null;

  const modal = document.createElement("div");
  modal.id = "explore";
  modal.className = "modal";
  modal.hidden = true;
  modal.innerHTML = `<div class="modal-card panel explore-card" role="dialog" aria-modal="true" aria-labelledby="ex-title">
      <button class="close icon-btn" data-close aria-label="${esc(t("Close Explore"))}">✕</button>
      <nav class="ex-nav" aria-label="${esc(t("Explore areas"))}"><div class="hd" id="ex-title">${esc(t("Explore"))}</div>
        ${areas.map((a) => `<button type="button" data-area="${a.id}">${icon(a.icon, "•", { size: 15 })}<span>${esc(t(a.name))}</span></button>`).join("")}</nav>
      <div class="ex-main">
        <div class="ex-tools">
          <div class="ex-origin" role="radiogroup" aria-label="${esc(t("Whose data"))}">${origins.map(([id, label]) => `<button type="button" role="radio" data-origin="${id}" aria-checked="false">${id === "all" ? "" : originBadge(id, { size: 13 })}<span>${esc(t(label))}</span></button>`).join("")}</div>
          <input type="search" class="ex-filter" placeholder="${esc(t("Filter this list"))}" aria-label="${esc(t("Filter this list"))}" autocomplete="off" spellcheck="false">
        </div>
        <div class="ex-body" tabindex="-1"></div>
      </div></div>`;
  document.body.appendChild(modal);
  const card = modal.querySelector(".explore-card");
  const nav = modal.querySelector(".ex-nav");
  const body = modal.querySelector(".ex-body");
  const filter = modal.querySelector(".ex-filter");

  // --- what each area lists ----------------------------------------------------------------------------------------
  const okOrigin = (o) => st.origin === "all" || !o || o === st.origin || (o === "mixed");
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const okText = (...parts) => !st.q || parts.some((p) => norm(p).includes(norm(st.q)));
  const row = ({ kind, id, label, sub = "", origin = null, extra = "", glyphHtml = "", attrs = "" }) =>
    `<button type="button" class="ex-row" data-go="${esc(kind)}" data-id="${esc(id)}" ${attrs}>
      <span class="ex-ic">${glyphHtml || icon("search", "•", { size: 16 })}</span>
      <span class="ex-main-t"><b>${esc(label)}</b>${sub ? `<span class="ex-sub">${esc(sub)}</span>` : ""}</span>
      <span class="ex-side">${extra}${origin ? originBadge(origin) : ""}</span></button>`;
  const block = (title, html, note = "") => (html ? `<section class="ex-block"><h3>${esc(title)}</h3>${note ? `<p class="ex-note">${esc(note)}</p>` : ""}<div class="ex-list">${html}</div></section>` : "");
  const empty = () => `<p class="ex-empty">${esc(t("Nothing here matches the filter."))}</p>`;

  function themesHtml() {
    const list = topics();
    if (!list.length) return `<p class="ex-empty">${esc(t("Loading…"))}</p>`;
    const cards = list.map((tp) => {
      const ms = membersOf(tp).filter((m) => m.kind !== "place");
      const groups = Object.keys(MEMBER_HEAD).map((kind) => {
        const chips = ms.filter((m) => m.kind === kind).map((m) => chip(m.kind, m.id, { withKind: false })).filter(Boolean);
        return chips.length ? `<div class="ex-tg"><span class="ex-tg-h">${esc(t(MEMBER_HEAD[kind]))}</span><div class="rel-chips">${chips.join("")}</div></div>` : "";
      }).join("");
      if (!okText(bi(tp, "name"), bi(tp, "question"), groups.replace(/<[^>]+>/g, " "))) return "";
      if (!groups && !app.scene?.statistics) return ""; // everything the theme links to is public data of the Europe map
      return `<article class="ex-theme${st.focus === tp.id ? " focus" : ""}" id="ex-theme-${esc(tp.id)}">
        <h3>${esc(bi(tp, "name"))}</h3><p class="ex-q">${esc(bi(tp, "question"))}</p>${groups}</article>`;
    }).join("");
    return `<p class="ex-intro">${esc(t("Each theme is one question, with everything in the app that answers it: the lenses that colour the map, the advisors and Boardroom roles that read the figures, and the datasets of the Library."))}</p>${cards || empty()}`;
  }

  function mapHtml() {
    const lf = app.data.lenses || {};
    const groups = lf.groups || [];
    const byGroup = (gid) => (lf.lenses || []).filter((l) => l.group === gid && okOrigin(l.origin) && okText(pick(l, "name"), pick(l, "description")));
    const lensRow = (l) => row({ kind: "lens", id: l.id, label: pick(l, "name"), sub: firstSentence(pick(l, "description")), origin: l.origin,
      extra: l.year ? `<span class="ex-year">${esc(String(l.year))}</span>` : "", glyphHtml: glyph(l, 18) });
    const half = (origin, title) => groups.filter((g) => (g.origin || "external") === origin)
      .map((g) => block(`${title} · ${pick(g, "name")}`, byGroup(g.id).map(lensRow).join(""))).join("");
    const toggles = (app.ui.mapToggles?.() || []).filter((m) => okText(m.label)).map((m) =>
      row({ kind: "toggle", id: m.id, label: t(m.label), sub: m.on ? t("Shown on the map: click to hide") : t("Hidden: click to show"), extra: `<span class="ex-switch${m.on ? " on" : ""}" aria-hidden="true"></span>`, glyphHtml: icon("terrain", "•", { size: 16 }), attrs: `role="switch" aria-checked="${m.on}"` })).join("");
    const html = half("group", t("Südzucker data")) + half("mixed", t("Südzucker data set against public data")) + half("external", t("Public data")) + block(t("Map layers"), toggles);
    return html || empty();
  }

  function placesHtml() {
    const states = app.data.states || [];
    const cities = app.state.cities || app.data.cities || [];
    const by = new Map();
    for (const c of cities) {
      if (c.state_index == null) continue;
      if (!by.has(c.state_index)) by.set(c.state_index, []);
      by.get(c.state_index).push(c);
    }
    const blocks = [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([si, cs]) => {
      const s = states[si] || {};
      const name = pick(s, "name") || cs[0].country;
      const sites = cs.filter((c) => okText(name, pick(c, "name"), pick(c, "full")));
      if (!sites.length) return "";
      const country = row({ kind: "state", id: si, label: name, sub: t("{} Group sites · the country's panel", [cs.length]), glyphHtml: icon("terrain", "•", { size: 16 }) });
      const siteRows = sites.sort((a, b) => pick(a, "name").localeCompare(pick(b, "name"))).map((c) =>
        `<button type="button" class="ex-site" data-go="city" data-id="${esc(c.id)}">${esc(pick(c, "name"))}</button>`).join("");
      return `<section class="ex-block"><div class="ex-list">${country}</div><div class="ex-sites">${siteRows}</div></section>`;
    }).join("");
    const yearText = app.year != null ? fyLabel(app.year) : t("latest");
    // A country's panel sets the Group's sites against public statistics on the Europe map and lists the Group's own
    // data alone on the world map, where no rival factories are drawn either: the switch is not offered there.
    const intro = `<p class="ex-intro">${esc(app.scene?.statistics
      ? t("The countries where the Group has sites in the fiscal year the map shows ({}), each with its sites. A country's panel sets the Group's sites against its public statistics.", [yearText])
      : t("The countries where the Group has sites in the fiscal year the map shows ({}), each with its sites. A country's panel lists what the Group has there; this map carries no public statistics.", [yearText]))}</p>`;
    // The Group's plants beyond this map (offmap.json): listed here, drawn on the other map. A country's row opens it there.
    const off = app.data.offmap;
    const byAbroad = new Map();
    for (const p of Array.isArray(off) ? off : []) {
      if (!byAbroad.has(p.country_code)) byAbroad.set(p.country_code, { code: p.country_code, name: pick(p, "country"), n: 0 });
      byAbroad.get(p.country_code).n += 1;
    }
    const abroad = byAbroad.size ? block(t("Outside the Europe map"), [...byAbroad.values()].sort((a, b) => b.n - a.n)
      .map((c) => row({ kind: "abroad", id: c.code, label: c.name, sub: `${c.n === 1 ? t("1 plant") : t("{} plants", [c.n])} · ${t("World map")}`, origin: "group", glyphHtml: GLOBE })).join(""),
      t("Listed here because they lie beyond this map; the world map shows them where they are.")) : "";
    const rivals = app.data.rivals?.items?.length && okText(t("Rivals")) ? block(t("Other producers"), row({ kind: "toggle", id: "rivals", label: t("Rivals"), sub: t("Factories of other sugar producers in Europe, on the map"), origin: "external", glyphHtml: icon("k-sugar_factory", "•", { size: 16 }) })
      + row({ kind: "pedia", id: "Rivals", label: t("Rivals in the Almanac"), sub: t("Every company and factory, with sources"), glyphHtml: icon("pedia", "•", { size: 16 }) })) : "";
    return intro + (blocks || empty()) + abroad + rivals;
  }

  function numbersHtml() {
    const advs = (app.advisors?.list || []).filter((a) => okOrigin(a.origin) && okText(a.name, a.name_de, a.blurb, a.blurb_de))
      .map((a) => row({ kind: "advisor", id: a.id, label: (isDe() && a.name_de) || a.name, sub: (isDe() && a.blurb_de) || a.blurb, origin: a.origin,
        glyphHtml: `<i class="ex-dot" style="background:${esc(a.color)}"></i>` })).join("");
    const lib = libraryIndex();
    const sets = lib ? (lib.groups || []).map((g) => block(`${t("Library")} · ${bi(g, "name")}`, lib.datasets.filter((d) => d.group === g.id && okOrigin(d.origin) && okText(bi(d, "title"), bi(d, "description")))
      .map((d) => row({ kind: "dataset", id: d.id, label: bi(d, "title"), sub: firstSentence(bi(d, "description")), origin: d.origin,
        extra: `<span class="ex-year">${esc(t("{} rows", [Number(d.rows || 0).toLocaleString(isDe() ? "de-DE" : "en-US")]))}</span>`, glyphHtml: icon("pedia", "•", { size: 16 }) })).join(""))).join("") : "";
    const pages = (app.scene?.statistics ? ["Yields", "Sugar market", "Group companies", "Sources"] : ["The world map", "Group companies", "Sources"]).filter((p) => okText(t(p))).map((p) => row({ kind: "pedia", id: p, label: t(p), sub: t("Almanac page"), glyphHtml: icon("pedia", "•", { size: 16 }) })).join("");
    return (block(t("Advisors"), advs, t("Each advisor reads one part of the figures and colours the map to match.")) + sets + block(t("Almanac"), pages)) || empty();
  }

  // A dated event opens the Heritage advisor where the scene has it (it reads the Europe map's wonders) and the
  // timeline elsewhere; the events themselves are the Group's own and are on both maps.
  const hasHeritage = (app.advisors?.list || []).some((a) => a.id === "heritage");
  const openEvent = () => (hasHeritage ? app.advisors.open("heritage") : app.timeTravel?.open?.());

  function historyHtml() {
    const h = app.data.history || {};
    const tools = [
      okText(t("Timeline")) && row({ kind: "timeline", id: "open", label: t("Timeline"), sub: t("Travel through the fiscal years {}: sites, figures and the year's events", [h.years ? `${h.years[0]}–${h.years.at(-1)}` : ""]), origin: "group", glyphHtml: icon("book", "⏳", { size: 16 }) }),
      hasHeritage && okText(t("Heritage")) && row({ kind: "advisor", id: "heritage", label: t("Heritage"), sub: t("Eras, dated events and the works that carry them"), origin: "mixed", glyphHtml: icon("w-landmark", "•", { size: 16 }) }),
      okText(t("History")) && row({ kind: "pedia", id: "History", label: t("History"), sub: t("Almanac page"), glyphHtml: icon("pedia", "•", { size: 16 }) }),
    ].filter(Boolean).join("");
    const events = h.events || [];
    const eras = (h.eras || []).map((era) => {
      const evs = events.filter((e) => e.year >= era.from && e.year <= era.to && okText(String(e.year), bi(e, "title"), bi(e, "text")));
      if (!evs.length) return "";
      return block(`${era.from}–${era.to} · ${pick(era, "name")}`, evs.map((e) => row({ kind: "event", id: `${e.year}`, label: bi(e, "title"), sub: firstSentence(bi(e, "text")),
        extra: `<span class="ex-year">${esc(e.date || String(e.year))}</span>`, glyphHtml: icon("book", "•", { size: 14 }) })).join(""));
    }).join("");
    return block(t("Ways in"), tools) + (eras || empty());
  }

  function boardHtml() {
    const roles = app.board?.roles?.length ? app.board.roles : boardFile()?.roles || [];
    const html = roles.filter((r) => okText(bi(r, "name"), bi(r, "question"))).map((r) =>
      row({ kind: "role", id: r.id, label: bi(r, "name"), sub: bi(r, "question"), origin: "mixed", glyphHtml: icon("g-people", "•", { size: 16 }) })).join("");
    return `<p class="ex-intro">${esc(t("Eight role dashboards: what each member of a board would ask first, answered from the published record. Figures the app derives are marked, and the what-if is never stored in a link."))}</p>${html ? block(t("Roles"), html) : roles.length ? empty() : `<p class="ex-empty">${esc(t("Loading…"))}</p>`}`;
  }

  const RENDER = { themes: themesHtml, map: mapHtml, places: placesHtml, numbers: numbersHtml, history: historyHtml, board: boardHtml };

  function render() {
    nav.querySelectorAll("[data-area]").forEach((b) => {
      const on = b.dataset.area === st.area;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
    modal.querySelectorAll("[data-origin]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.origin === st.origin)));
    body.innerHTML = RENDER[st.area]();
    if (st.focus) body.querySelector(`#ex-theme-${CSS.escape(st.focus)}`)?.scrollIntoView({ block: "start" });
  }

  // --- what a click does -----------------------------------------------------------------------------------------
  function go(kind, id) {
    if (kind === "toggle") {
      const m = (app.ui.mapToggles?.() || []).find((x) => x.id === id);
      app.ui.setMapToggle?.(id, !m?.on);
      render();
      return;
    }
    close(false);
    if (kind === "state") app.selectState(+id, { fly: true });
    else if (kind === "city") app.selectCity(id, { fly: true });
    else if (kind === "timeline") app.timeTravel?.open?.();
    else if (kind === "event") { app.setYear(+id); openEvent(); }
    else if (kind === "abroad") location.href = toOtherMap("state", String(id));
    else openRelated(kind, id);
  }

  nav.addEventListener("click", (e) => {
    const b = e.target.closest("[data-area]");
    if (b) { st.area = b.dataset.area; st.focus = null; render(); body.scrollTop = 0; app.hash.update(); }
  });
  modal.querySelector(".ex-origin").addEventListener("click", (e) => {
    const b = e.target.closest("[data-origin]");
    if (b) { st.origin = b.dataset.origin; render(); }
  });
  filter.addEventListener("input", () => { st.q = filter.value.trim(); render(); });
  body.addEventListener("click", (e) => {
    if (e.target.closest("[data-rel]")) { close(false); return; } // a theme's chip: ui/related.js follows it
    const b = e.target.closest("[data-go]");
    if (b) go(b.dataset.go, b.dataset.id);
  });
  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close]")) close(); });
  modal.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, input, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  function open(area, focus = null) {
    if (area && areaIds.has(area)) st.area = area;
    st.focus = focus;
    if (modal.hidden) restoreFocus = document.activeElement;
    modal.hidden = false;
    // Opening Explore is a first step like any other: the lines for a first visit have done their work.
    const welcome = document.getElementById("orientation");
    if (welcome && !welcome.hidden) welcome.querySelector("[data-close]")?.click();
    render();
    (nav.querySelector("[data-area].active") || card.querySelector("[data-close]"))?.focus();
    app.hash.update();
    // The themes and the Library arrive a moment later on a first open.
    relatedReady.then(() => { if (!modal.hidden) render(); });
  }
  function close(restore = true) {
    if (modal.hidden) return false;
    modal.hidden = true;
    if (restore && restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
    app.hash.update();
    return true;
  }

  app.ui.addTopButton({ id: "btn-explore", icon: "map", label: t("Explore"), title: t("Explore: every view and dataset, by theme (E)"), onClick: () => (modal.hidden ? open() : close()) });
  app.hash.register("explore", {
    get: () => (modal.hidden ? null : st.focus ? `${st.area}:${st.focus}` : st.area),
    set(v) {
      if (!v) { close(false); return; }
      const [area, focus] = String(v).split(":");
      if (!areaIds.has(area)) return;
      open(area, focus && /^[a-z0-9_-]{1,40}$/.test(focus) ? focus : null);
    },
  });
  app.explore = { open, close, toggle: () => (modal.hidden ? open() : close()), get isOpen() { return !modal.hidden; } };

  // --- the top-bar search learns everything the hub lists ----------------------------------------------------------
  const search = app.search;
  if (!search?.register) return;
  const L = (o) => originBadge(o, { size: 13 });
  const feedLenses = () => search.register("lens", (app.data.lenses?.lenses || []).map((l) => ({
    id: l.id, label: pick(l, "name"), sub: t("Lens"), keys: `${l.name} ${l.name_de || ""}`, icon: "layers", badge: L(l.origin), run: () => app.setLens(l.id) })));
  const feedAdvisors = () => search.register("advisor", (app.advisors?.list || []).map((a) => ({
    id: a.id, label: (isDe() && a.name_de) || a.name, sub: t("Advisor"), keys: `${a.name} ${a.name_de} ${a.role} ${a.role_de}`, icon: "g-people", badge: L(a.origin), run: () => app.advisors.open(a.id) })));
  // The Boardroom's roles: found where the Boardroom is installed (a view of the Europe map).
  const feedRoles = () => search.register("role", !app.board ? [] : (app.board.roles?.length ? app.board.roles : boardFile()?.roles || []).map((r) => ({
    id: r.id, label: bi(r, "name"), sub: t("Boardroom"), keys: `${r.id} ${r.name_en} ${r.name_de}`, icon: "g-people", badge: L("mixed"), run: () => app.board.open(r.id) })));
  const PEDIA = ["About this map", "Yields", "Sites", "Brands", "Group companies", "Countries", "Terrain", "Lenses", "History", "Resources", "Wonders", "Rivals", "Sugar market", "Boardroom", "Sources"];
  search.register("pedia", (app.pedia?.pages?.() || PEDIA).map((p) => ({ id: p, label: t(p), sub: t("Almanac"), keys: p, icon: "pedia", run: () => app.pedia.open(p) })));
  const feedTopics = () => search.register("topic", topics().map((tp) => ({
    id: tp.id, label: bi(tp, "name"), sub: t("Theme"), keys: `${tp.name_en} ${tp.name_de} ${tp.question_en} ${tp.question_de}`, icon: "search", run: () => open("themes", tp.id) })));
  const feedLibrary = () => search.register("dataset", (libraryIndex()?.datasets || []).map((d) => ({
    id: d.id, label: bi(d, "title"), sub: t("Library"), keys: `${d.title_en} ${d.title_de}`, icon: "pedia", badge: L(d.origin), run: () => app.advisors?.open("library", { dataset: d.id }) })));
  const feedEvents = () => search.register("event", (app.data.history?.events || []).map((e) => ({
    id: `${e.year}-${e.title_en}`, label: bi(e, "title"), sub: `${t("Event")} · ${e.date || e.year}`, keys: `${e.year} ${e.title_en} ${e.title_de || ""}`, icon: "book",
    run: () => { app.setYear(e.year); openEvent(); } })));
  // The Group's plants beyond this map (offmap.json): found here by plant, town and country; one opens on the other
  // map, where it is drawn — the address names it by the key of a plant.
  const feedAbroad = (d) => search.register("abroad", (Array.isArray(d) ? d : []).map((p) => ({
    id: p.key, label: pick(p, "title"), sub: `${pick(p, "town")}, ${pick(p, "country")} · ${t("World map")}`,
    keys: `${p.title_de || ""} ${p.town_de || ""} ${p.country_de || ""} ${p.key}`, iconHtml: kindIcon(p.kind, 16), badge: L("group"),
    run: () => { location.href = toOtherMap("city", String(p.key)); } })));
  const feedRivals = (d) => search.register("rival", (d?.items || []).map((r) => ({
    id: r.key, label: r.name, sub: `${t("Rival")} · ${r.town || ""}, ${pick(r, "country")}`, keys: `${r.town || ""} ${r.company}`, icon: "k-sugar_factory", badge: L("external"),
    run: () => { app.ui.setMapToggle?.("rivals", true); if (Number.isFinite(r.x)) app.flyTo(r.x, r.y, Math.max(app.cam.scale, app.cam.fitScale * 4)); } })));
  // A fiscal year ("1990", "2017/18") travels there.
  const years = (app.data.history?.years || []).map((fy) => +String(fy).split("/")[0]).filter(Number.isFinite);
  search.register("year", years.map((y) => ({ id: String(y), label: `${t("Fiscal year")} ${fyLabel(y)}`, sub: t("Travel to this year"), keys: `${y} ${fyLabel(y)}`, icon: "book", run: () => app.setYear(y) })));
  feedLenses();
  feedEvents();
  relatedReady.then(() => { feedTopics(); feedLibrary(); feedRoles(); });
  app.on("extensions", () => { feedAdvisors(); feedRoles(); });
  app.on("data", ({ name, data }) => { if (name === "rivals" && data?.items?.length) feedRivals(data); if (name === "offmap" && data?.length) feedAbroad(data); if (name === "board") feedRoles(); });
  if (app.data.rivals?.items?.length) feedRivals(app.data.rivals);
  if (app.data.offmap?.length) feedAbroad(app.data.offmap);
}
