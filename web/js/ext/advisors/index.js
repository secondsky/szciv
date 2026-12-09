// Advisors: Civ-style exploration dashboards docked beside the map, linked both ways with it.
//
//   app mode "advisor", params {id, ...}  (id = an advisor id, or none for the council picker)
//   URL hash: #advisor=<id> ("council" for the picker)
//   top-bar button "Advisors"
// Each advisor is a module in views/ exporting mount(ctx) → {onMapHover?, onMapClick?, onEscape?, destroy?}.
// ctx = {app, data, el, link, params, on(name, fn), bubbles(id, opts), tip, setResourceFilter, setShowResources,
//        switchTo(id, params)} — everything registered through ctx is undone when the view goes away.
import { buildData } from "./core/data.js";
import { createLinker, createBubbles, createMapTip } from "./core/link.js";
import { emblem } from "./core/emblems.js";
import { frameNation } from "./core/frame.js";
import { esc, el } from "./core/util.js";
import { icon } from "../../ui/icon.js";
import { t } from "../../i18n.js";
import { originBadge } from "../../ui/provenance.js";

import { SCENE, scene as sceneInfo } from "../../app/scene.js";

// `scenes` names the scenes an advisor is offered on; without it, on every one. The advisors that read a file of the
// Europe scene (its beet lenses, the sourcing model, Europe's sugar market, EU emissions trading, Europe's sugar regime,
// and the Explorer, whose columns for countries are its public statistics) stay there: the world scene shows the Group's own data only (app/scene.js).
// The Library's badge follows the scene: its datasets are the Group's alone where the scene carries no public data.
const ALL_ADVISORS = [
  { id: "economy", origin: "group", name: "Economy", role: "Treasurer", color: "#c9a43a", dark: "#3a2c08", blurb: "Revenues, results and staff of the Group by fiscal year, and its five segments.", name_de: "Wirtschaft", role_de: "Schatzmeister", blurb_de: "Umsatz, Ergebnis und Belegschaft des Konzerns nach Geschäftsjahr und in seinen fünf Segmenten.", load: () => import("./views/economy.js") },
  { id: "sites", origin: "group", name: "Sites", role: "Steward of the Hearth", color: "#d9823b", dark: "#3a1f08", blurb: "Every plant, lab and seat of the Group: by division, by country, on the map.", name_de: "Standorte", role_de: "Hofmeister", blurb_de: "Jedes Werk, jedes Labor und jeder Sitz des Konzerns: nach Division, nach Land, auf der Karte.", load: () => import("./views/sites.js") },
  { id: "abroad", origin: "group", name: "Abroad", role: "Ambassador", color: "#4fa3e0", dark: "#082a44", blurb: "The Group outside Europe: its plants, offices and companies by country, and what it publishes about them.", name_de: "Ausland", role_de: "Botschafter", blurb_de: "Der Konzern außerhalb Europas: seine Werke, Büros und Gesellschaften nach Land, und was er darüber veröffentlicht.", load: () => import("./views/abroad.js") },
  { id: "agriculture", origin: "mixed", name: "Agriculture", role: "Surveyor General", color: "#6e9a3c", dark: "#18280a", blurb: "Sugar beet in Europe and in the Group: area, yield, harvest and the lenses that show them.", name_de: "Landwirtschaft", role_de: "Oberlandvermesser", blurb_de: "Zuckerrüben in Europa und im Konzern: Fläche, Ertrag, Ernte und die Linsen, die sie zeigen.", load: () => import("./views/agriculture.js"), scenes: ["europe"] },
  { id: "watchlist", origin: "mixed", name: "Watchlist", role: "Steward of the Harvest", color: "#d0603a", dark: "#2e1006", blurb: "Issues and opportunities the rules find in the Group's beet and factories — falling sugar, low yields, long campaigns, rival pressure, beet within reach — each with its figures, rule and a suggestion.", name_de: "Beobachtungsliste", role_de: "Hüter der Ernte", blurb_de: "Probleme und Chancen, die die Regeln in den Rüben und Fabriken des Konzerns finden — sinkender Zucker, niedrige Erträge, lange Kampagnen, Druck der Wettbewerber, Rüben in Reichweite — jeweils mit Zahlen, Regel und einem Vorschlag.", load: () => import("./views/watchlist.js"), scenes: ["europe"] },
  { id: "sourcing", origin: "mixed", name: "Sourcing", role: "Master of the Harvest", color: "#9bb84a", dark: "#1e2a08", blurb: "The Group's sugar factories against the beet around them: modelled catchments, yields against the Group's own, and where beet grows well with no Group factory near.", name_de: "Rübenbezug", role_de: "Erntemeister", blurb_de: "Die Zuckerfabriken des Konzerns und die Rüben um sie herum: modellierte Einzugsgebiete, Erträge gegenüber dem eigenen Ertrag und wo Rüben gut wachsen, ohne dass eine Konzernfabrik nahe ist.", load: () => import("./views/sourcing.js"), scenes: ["europe"] },
  { id: "market", origin: "mixed", name: "Sugar Market", role: "Minister of Sugar", color: "#c46a4f", dark: "#3a140c", blurb: "The sugar the Group makes and sells by year, and Europe's beet by country.", name_de: "Zuckermarkt", role_de: "Zuckerminister", blurb_de: "Der Zucker, den der Konzern nach Jahr herstellt und verkauft, und Europas Rüben nach Land.", load: () => import("./views/market.js"), scenes: ["europe"] },
  { id: "people", origin: "group", name: "People", role: "Keeper of the Census", color: "#e8dcc0", dark: "#3a3428", blurb: "The Group's staff: by segment, by area and by year, and where it researches.", name_de: "Menschen", role_de: "Hüter der Volkszählung", blurb_de: "Die Belegschaft des Konzerns: nach Segment, nach Region und nach Jahr, und wo geforscht wird.", load: () => import("./views/people.js") },
  { id: "knowledge", origin: "group", name: "Knowledge", role: "Royal Scholar", color: "#4a86d6", dark: "#0a1c3a", blurb: "Research and development: what the Group spends and where it researches.", name_de: "Wissen", role_de: "Hofgelehrter", blurb_de: "Forschung und Entwicklung: was der Konzern ausgibt und wo er forscht.", load: () => import("./views/knowledge.js") },
  { id: "climate", origin: "mixed", name: "Climate", role: "Keeper of the Earth", color: "#3f9c82", dark: "#082a22", blurb: "Greenhouse-gas emissions, scope by scope and by year.", name_de: "Klima", role_de: "Hüter der Erde", blurb_de: "Treibhausgasemissionen, nach Scope und nach Jahr.", load: () => import("./views/climate.js"), scenes: ["europe"] },
  { id: "heritage", origin: "mixed", name: "Heritage", role: "Keeper of Wonders", color: "#c25b9a", dark: "#2e0c22", blurb: "Seven eras, the dated events of the Group and of Europe's sugar regime, and the works that carry them.", name_de: "Erbe", role_de: "Hüter der Wunder", blurb_de: "Sieben Zeitalter, die datierten Ereignisse des Konzerns und der europäischen Zuckerordnung, und die Werke, die sie tragen.", load: () => import("./views/heritage.js"), scenes: ["europe"] },
  { id: "library", origin: sceneInfo().statistics ? "mixed" : "group", name: "Library", role: "Archivist", color: "#a08a63", dark: "#2c2113", blurb: "Every research file as a table — finance, history, plants, policy, products, agriculture — each with its source and licence as recorded.", name_de: "Bibliothek", role_de: "Archivar", blurb_de: "Jede Recherchedatei als Tabelle — Finanzen, Geschichte, Werke, Politik, Produkte, Landwirtschaft — mit Quelle und Lizenz, wie vermerkt.", load: () => import("./views/library.js") },
  { id: "explorer", origin: "mixed", name: "Explorer", role: "Cartographer", color: "#9a7bc9", dark: "#1e1236", blurb: "Slice and dice every number: sites or countries, any columns, any chart.", name_de: "Erkunder", role_de: "Kartograf", blurb_de: "Jede Zahl zerkleinern: Standorte oder Länder, jede Spalte, jedes Diagramm.", load: () => import("./views/explorer.js"), scenes: ["europe"] },
];
const ADVISORS = ALL_ADVISORS.filter((a) => !a.scenes || a.scenes.includes(SCENE));
const byId = new Map(ADVISORS.map((a) => [a.id, a]));
const isDe = () => (document.documentElement.lang || "en") === "de";
const txt = (a, k) => (isDe() && a[`${k}_de`]) || a[k]; // an advisor's name, role or blurb in the interface language
// The council picker groups its advisors (any advisor not listed here is added to the last group).
const COUNCIL = (() => {
  const g = [
    { label: "The Group", label_de: "Der Konzern", ids: ["economy", "sites", "abroad", "people", "heritage"] },
    { label: "Sugar and land", label_de: "Zucker und Land", ids: ["watchlist", "agriculture", "sourcing", "market", "climate"] },
    { label: "Research", label_de: "Forschung", ids: ["knowledge"] },
    { label: "The record", label_de: "Das Archiv", ids: ["library"] },
    { label: "Your own questions", label_de: "Eigene Fragen", ids: ["explorer"] },
  ];
  const listed = new Set(g.flatMap((x) => x.ids));
  g[g.length - 1].ids.push(...ADVISORS.filter((a) => !listed.has(a.id)).map((a) => a.id));
  return g;
})();
// 460 px, narrower below 1200 px wide so the whole country still fits beside the dock (matches advisors.css).
const dockW = () => (innerWidth >= 1200 ? 460 : Math.round(Math.min(460, Math.max(340, innerWidth * 0.38))));

function injectCss() {
  if (document.getElementById("advisors-css")) return;
  const l = document.createElement("link");
  l.id = "advisors-css";
  l.rel = "stylesheet";
  l.href = new URL("../../../css/advisors.css", import.meta.url).href;
  document.head.appendChild(l);
}

export function install(app) {
  injectCss();
  let data = null, dataP = null;
  let dock = null;
  let active = null; // {adv, api, cleanup: [fn], bubbles: [b], token}
  let current = null; // advisor id or "council"
  let pendingTeardown = false;
  let token = 0;
  let lastId = null;
  let framedFor = null; // the advisor the map was last framed for
  let prevCam = null; // the camera when the advisors opened
  let fromTabs = false; // a show() that a click or an arrow on the advisor tabs started: the focus stays on the tab
  const link = createLinker(app);
  const tip = createMapTip();
  const canvas = document.getElementById("map");

  const ensureData = () => (dataP ??= Promise.resolve().then(() => (data = buildData(app))));

  // --- top-bar button ---------------------------------------------------------------------------------------------
  const btn = app.ui.addTopButton({
    id: "btn-advisors", icon: "g-people", label: "Advisors", title: "Advisors: explore the data behind the map",
    onClick: () => (app.mode === "advisor" ? app.setMode(null) : app.setMode("advisor", { id: lastId })),
  });
  if (btn) {
    btn.innerHTML = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 3 7v2h18V7z" fill="currentColor"/><path d="M5 10.5h2.6v7H5zM10.7 10.5h2.6v7h-2.6zM16.4 10.5H19v7h-2.6zM3.5 19h17v2.5h-17z" fill="currentColor"/></svg><span class="lbl">Advisors</span>`;
    btn.setAttribute("aria-pressed", "false");
  }
  app.on("mode", ({ name }) => btn?.setAttribute("aria-pressed", String(name === "advisor")));

  // --- dock shell -------------------------------------------------------------------------------------------------
  function shell() {
    dock = app.ui.dock("left", { width: dockW(), label: "Advisors" });
    if (dock.querySelector(".adv-root")) return dock.querySelector(".adv-root");
    dock.innerHTML = "";
    dock.classList.add("adv-dock");
    const root = el("div", "adv-root");
    root.innerHTML = `
      <div class="adv-grip" aria-hidden="true"></div>
      <div class="adv-head">
        <button type="button" class="adv-council-btn" data-adv="council" title="All advisors">${icon("g-people", "👥", { size: 14 })}<span>Council</span></button>
        <nav class="adv-tabs" role="tablist" aria-label="Advisors">${ADVISORS.map((a) => `<button type="button" role="tab" id="adv-tab-${a.id}" aria-controls="adv-main" data-adv="${a.id}" aria-selected="false" title="${esc(`${txt(a, "name")}: ${txt(a, "role")}`)}" style="--adv:${a.color}">${emblem(a, 30)}<span class="sr-only">${esc(txt(a, "name"))}</span></button>`).join("")}</nav>
        <button type="button" class="icon-btn adv-close" aria-label="Close the advisors (Esc)" title="Close (Esc)">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="adv-main" id="adv-main" tabindex="-1"></div>`;
    dock.appendChild(root);
    root.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.classList.contains("adv-close")) return app.setMode(null);
      if (t.dataset.adv) {
        // A tab (the strip) keeps the focus on itself; a council card hands it to the dashboard it opens.
        fromTabs = t.closest(".adv-tabs") != null;
        return switchTo(t.dataset.adv === "council" ? null : t.dataset.adv);
      }
      if (t.dataset.pedia) return app.pedia?.open?.(t.dataset.pedia);
      if (t.hasAttribute("data-frame")) return link.frame() || frameNation(app);
    });
    root.querySelector(".adv-tabs").addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const tabs = [...root.querySelectorAll(".adv-tabs [role=tab]")];
      let i = tabs.indexOf(document.activeElement);
      i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault();
      tabs[i].focus();
      fromTabs = true;
      switchTo(tabs[i].dataset.adv);
    });
    return root;
  }

  function switchTo(id, params = {}) {
    if (app.mode === "advisor" && (id || "council") === current && !Object.keys(params).length) return;
    app.setMode("advisor", { ...params, id: id || null });
  }

  // --- views ------------------------------------------------------------------------------------------------------
  function teardownView() {
    if (!active) return;
    const a = active;
    active = null;
    try { a.api?.destroy?.(); } catch (err) { console.error("advisor destroy failed", err); }
    dispose(a);
    link.clear();
    tip.hide();
  }
  // Run (and forget) a view's cleanups and bubbles; safe to call again for anything registered later.
  function dispose(a) {
    const fns = a.cleanup.splice(0).reverse(), bs = a.bubbles.splice(0);
    for (const f of fns) { try { f(); } catch (err) { console.error(err); } }
    for (const b of bs) b.destroy();
  }

  async function show(id, params) {
    const my = ++token;
    const root = shell();
    const main = root.querySelector(".adv-main");
    // The dashboard is the tabs' panel, named by its tab (or, for the council, a region of its own), and it is what gets
    // the focus when the advisors open or a council card is chosen: the focus moves into the dock it opened, and a
    // screen reader reads where it went. A tab that switched the dashboard keeps the focus.
    const keepTab = fromTabs;
    fromTabs = false;
    main.setAttribute("role", id ? "tabpanel" : "region");
    if (id) { main.setAttribute("aria-labelledby", `adv-tab-${id}`); main.removeAttribute("aria-label"); }
    else { main.setAttribute("aria-label", t("Advisors")); main.removeAttribute("aria-labelledby"); }
    const adv = id ? byId.get(id) : null;
    current = adv ? adv.id : "council";
    if (adv) lastId = adv.id;
    root.style.setProperty("--adv", adv?.color || "#c9a45c");
    root.querySelectorAll(".adv-tabs [role=tab]").forEach((b) => {
      const on = b.dataset.adv === current;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on || (!adv && b === root.querySelector(".adv-tabs [role=tab]")) ? 0 : -1;
    });
    root.querySelector(".adv-council-btn").setAttribute("aria-pressed", String(!adv));
    teardownView();
    // Every advisor is national in scope: frame the whole country beside the dock when one opens (or the council
    // first appears), not when the same advisor is re-shown with new parameters.
    if (current !== framedFor) {
      framedFor = current;
      requestAnimationFrame(() => { if (my === token && app.mode === "advisor") frameNation(app); });
    }
    main.scrollTop = 0;
    dock.scrollTop = 0;
    if (!adv) {
      main.innerHTML = councilHtml();
      main.querySelectorAll(".adv-card").forEach((c) => c.addEventListener("click", () => { fromTabs = false; switchTo(c.dataset.adv); }));
      if (!keepTab) main.focus({ preventScroll: true });
      return;
    }
    main.innerHTML = `${titleHtml(adv)}<div class="adv-body"><div class="adv-loading">${isDe() ? `${esc(adv.role_de)} sammelt die Zahlen …` : `The ${esc(adv.role.toLowerCase())} is gathering the figures…`}</div></div>`;
    let mod;
    try {
      [mod] = await Promise.all([adv.load(), ensureData()]);
    } catch (err) {
      console.error(err);
      if (my === token) main.querySelector(".adv-body").innerHTML = `<p class="adv-empty pad">${esc(t("This advisor could not load ({}).", [err.message || err]))}</p>`;
      return;
    }
    if (my !== token || app.mode !== "advisor") return;
    const body = main.querySelector(".adv-body");
    // The loading line stays while an advisor that awaits its own files mounts; it is removed once the view is up.
    const loading = body.querySelector(".adv-loading");
    body.replaceChildren(...(loading ? [loading] : []));
    const a = { adv, api: null, cleanup: [], bubbles: [], token: my };
    active = a;
    const ctx = {
      app, data, el: body, link, tip, params: params || {}, advisor: adv,
      on(name, fn) { const off = app.on(name, fn); a.cleanup.push(off); return off; },
      bubbles(id, opts = {}) {
        const b = createBubbles(app, `adv-${adv.id}-${id}`, opts);
        b.handlers = opts;
        a.bubbles.push(b);
        return b;
      },
      setResourceFilter(f) {
        if (!a.savedFilter) { a.savedFilter = { f: app.state.resourceFilter }; a.cleanup.push(() => app.setResourceFilter(a.savedFilter.f)); }
        app.setResourceFilter(f);
      },
      setShowResources(on) {
        if (!a.savedShow) { a.savedShow = { v: app.state.showResources }; a.cleanup.push(() => app.setShowResources(a.savedShow.v)); }
        app.setShowResources(on);
      },
      /** Colour the map with a lens (a lenses.json id, a lens object, or null) while this view is open. The lens the
       *  viewer had is restored on exit, unless they have picked another one themselves since. */
      setLens(ref) {
        if (!a.lensSaved) {
          a.lensSaved = { lens: app.state.lens, ours: new Set() };
          a.cleanup.push(() => {
            const cur = app.state.lens;
            if (cur === a.lensSaved.lens || (cur && !a.lensSaved.ours.has(cur))) return;
            app.setLens(a.lensSaved.lens || null);
          });
        }
        app.setLens(ref);
        if (app.state.lens) a.lensSaved.ours.add(app.state.lens);
      },
      switchTo,
      cleanup: (fn) => a.cleanup.push(fn),
    };
    try {
      a.api = (await mod.mount(ctx)) || {};
    } catch (err) {
      console.error(`advisor "${adv.id}" failed`, err);
      body.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">Something went wrong drawing this advisor.</p>`);
      a.api = {};
    }
    loading?.remove();
    if (!keepTab && my === token && app.mode === "advisor") main.focus({ preventScroll: true });
    // The view may have been switched away while it awaited its files: undo what it registered.
    if (active !== a) {
      try { a.api?.destroy?.(); } catch (err) { console.error(err); }
      dispose(a);
      return;
    }
    // Map hover → dashboard, only while a view that wants it is open (the app skips hover work without listeners).
    if (a.api.onMapHover && active === a) {
      a.cleanup.push(app.on("hover", (h) => {
        try { a.api.onMapHover(h); } catch (err) { console.error(err); }
      }));
    }
  }

  function titleHtml(adv) {
    return `<div class="adv-title" style="--adv:${adv.color}">
      ${emblem(adv, 64)}
      <div class="adv-titles"><div class="adv-kind">${esc(txt(adv, "role"))}</div><h2>${esc(txt(adv, "name"))} ${originBadge(adv.origin, { size: 16 })}</h2><p>${esc(txt(adv, "blurb"))}</p></div>
    </div>`;
  }

  function councilHtml() {
    return `<div class="adv-title council"><div class="adv-titles"><div class="adv-kind">${esc(t("Your council"))}</div><h2>${esc(t("Advisors"))}</h2>
      <p>${esc(t("Each advisor opens a dashboard on one part of the real economy. Hover anything to see it on the map; hover the map to find it in the charts; click to drill in."))}</p></div></div>
      ${COUNCIL.filter((g) => g.ids.some((id) => byId.has(id))).map((g) => `<h4 class="adv-council-h">${esc((isDe() && g.label_de) || g.label)}</h4><div class="adv-council">${g.ids.map((id) => byId.get(id)).filter(Boolean).map((a) => `<button type="button" class="adv-card" data-adv="${a.id}" style="--adv:${a.color}">
        ${emblem(a, 48)}<span class="t"><span class="r">${esc(txt(a, "role"))}</span><b>${esc(txt(a, "name"))} ${originBadge(a.origin)}</b><span class="d">${esc(txt(a, "blurb"))}</span></span></button>`).join("")}</div>`).join("")}
      <p class="adv-note pad">${esc(sceneInfo().statistics
        ? t("All figures are public data: the Südzucker Group's annual reports and location directory, Eurostat regional and crop statistics, ESA World Cover, Natural Earth and NOAA ETOPO1. Every Group figure traces to a page of a report; each dashboard lists its sources and caveats at the bottom.")
        : t("All figures are the Group's own: its annual reports, its location directory, its press releases and its companies' pages; Natural Earth draws the outlines of the land. Every Group figure traces to a page of a report; each dashboard lists its sources and caveats at the bottom."))}</p>`;
  }

  // --- map → dashboard --------------------------------------------------------------------------------------------
  let lastBubble = null;
  canvas?.addEventListener("pointermove", (e) => {
    if (app.mode !== "advisor" || !active || e.pointerType !== "mouse" || e.buttons) return;
    let hit = null, owner = null;
    for (const b of active.bubbles) {
      hit = b.hit(e.clientX, e.clientY);
      if (hit) { owner = b; break; }
    }
    if (hit !== lastBubble) {
      for (const b of active.bubbles) b.setHot(b === owner ? hit.key : null);
      lastBubble = hit;
      link.fromMap(() => {
        owner?.handlers.onHover?.(hit);
        if (!hit) for (const b of active.bubbles) b.handlers.onHover?.(null);
      });
    }
    if (hit && owner.handlers.tip) tip.show(e.clientX, e.clientY, owner.handlers.tip(hit));
    else tip.hide();
  });
  canvas?.addEventListener("pointerleave", () => {
    if (!lastBubble || !active) return;
    link.fromMap(() => { for (const b of active.bubbles) { b.setHot(null); b.handlers.onHover?.(null); } });
    lastBubble = null;
    tip.hide();
  });
  app.on("mapclick", (ev) => {
    if (app.mode !== "advisor" || !active) return false;
    for (const b of active.bubbles) {
      const hit = b.hit(ev.x, ev.y);
      if (hit && b.handlers.onClick) { b.handlers.onClick(hit); return true; }
    }
    return active.api?.onMapClick?.(ev) === true;
  });

  // --- mode -------------------------------------------------------------------------------------------------------
  app.registerMode("advisor", {
    enter(params) {
      // Remember where the camera was when the advisors opened (not on a switch between advisors), to fly back on exit.
      if (!pendingTeardown && !current) prevCam = { x: app.cam.x, y: app.cam.y, scale: app.cam.scale };
      pendingTeardown = false;
      show(params?.id && byId.has(params.id) ? params.id : null, params);
    },
    exit() {
      // A switch between advisors is exit() + enter() in one go: keep the dock and only rebuild its content.
      pendingTeardown = true;
      token++;
      queueMicrotask(() => {
        if (!pendingTeardown) return;
        pendingTeardown = false;
        teardownView();
        current = null;
        framedFor = null;
        // Back to the view the advisors were opened from (unless another mode, e.g. the City view, took over).
        const p = prevCam;
        prevCam = null;
        if (p && app.mode == null) {
          const fs = app.cam.fitScale;
          if (fs > 0 && Math.abs(p.scale / fs - 1) < 0.03) app.home();
          else { app.cam.flyTo(p.x, p.y, p.scale, 650); app.requestDraw(); }
        }
        // Leave the left dock alone if another mode has already put its own content there.
        const d = dock, root = d?.querySelector(".adv-root");
        dock = null;
        if (!d || !root) return;
        root.remove();
        d.classList.remove("adv-dock");
        if (!d.children.length) app.ui.undock("left");
        // The dock that held the focus is gone (Esc, the close button): the advisors' button in the top bar gets it, so
        // the next Tab does not start over at the top of the page.
        if (document.activeElement === document.body) document.getElementById("btn-advisors")?.focus({ preventScroll: true });
      });
    },
    onEscape() {
      if (active?.api?.onEscape?.() === true) return true;
      return false;
    },
  });

  app.hash.register("advisor", {
    get: () => (app.mode === "advisor" ? current || "council" : null),
    set(v) {
      if (v) {
        const id = byId.has(v) ? v : null;
        if (app.mode !== "advisor" || (id || "council") !== current) app.setMode("advisor", { id });
      } else if (app.mode === "advisor") app.setMode(null);
    },
  });

  // #lib=<dataset>: the Library's open dataset (views/library.js keeps app.advisors.libraryDataset). Applied after
  // #advisor=, so the Library opens straight at the dataset.
  app.hash.register("lib", {
    get: () => (app.mode === "advisor" && current === "library" ? app.advisors?.libraryDataset || null : null),
    set(v) {
      if (!v || !/^[a-z0-9_-]{1,64}$/.test(v)) return;
      if (app.mode === "advisor" && current === "library" && app.advisors?.libraryDataset === v) return;
      switchTo("library", { dataset: v });
    },
  });

  app.advisors = { list: ADVISORS, libraryDataset: null, open: (id, params) => switchTo(id, params), get current() { return current; }, data: () => data, ensureData };
}
