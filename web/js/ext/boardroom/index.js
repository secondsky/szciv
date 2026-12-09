// The Boardroom (German: Vorstandsblick): eight role dashboards for the leadership of the Südzucker Group — an
// outside-in mirror of the Group from the public record — docked on the right of the map.
//
//   app mode "board", params {id}   (id = a role id of board.json, or none for the picker of the eight roles)
//   URL hash: #board=<role>         (the picker has no link of its own: the link names the CEO)
//   top-bar button "Boardroom"
// The parts of a dashboard live in the sibling modules: tiles.js (the six tiles), alerts.js, chart.js, moments.js,
// maplinks.js (the lens, the highlight and the site table), scenario.js (the what-if), print.js (the board sheet);
// model.js is what they read. Everything a dashboard shows of the fiscal year is read when it is drawn: the year
// changes under it.
import { createLinker } from "../advisors/core/link.js";
import { buildData } from "../advisors/core/data.js";
import { el, esc } from "../advisors/core/util.js";
import { section, selectBox } from "../advisors/core/view.js";
import { live } from "../advisors/views/common.js";
import { srcLinks } from "../../ui/site.js";
import { relatedSlot } from "../../ui/related.js";
import { icon } from "../../ui/icon.js";
import { bi, t } from "../../i18n.js";
import { biMarked, byHost, derived, eventsOf, fiscal } from "./model.js";
import { renderAlerts } from "./alerts.js";
import { renderChart } from "./chart.js";
import { frameGroup, renderMap } from "./maplinks.js";
import { renderEvents, renderMoments } from "./moments.js";
import { didYouKnow, renderFacts } from "./factsPanel.js";
import { renderLibrary } from "./library.js";
import { renderScenario } from "./scenario.js";
import { evaluateTile, renderTiles } from "./tiles.js";
import { printSheet } from "./print.js";

// A colour per role, for the name, the cards and the chart's first line.
const COLORS = { ceo: "#e8c45a", cfo: "#74b6e0", coo: "#e2855c", cao: "#9bb84a", sustainability: "#7ccf93", people: "#e79bb8", strategy: "#b39bea", commercial: "#6fcfc6" };
// The Watchlist's areas (watchlist.json) each role reads: its items are listed on the role's dashboard.
const WATCH_AREAS = { cao: ["raw", "opportunity", "competition"], coo: ["network", "raw", "costs"], cfo: ["costs", "markets"], sustainability: ["costs"],
  strategy: ["opportunity", "competition", "network"], commercial: ["markets", "competition", "opportunity"] };
const colorOf = (id) => COLORS[id] || "#c9a45c";
const dockW = () => Math.round(Math.min(560, Math.max(420, innerWidth * 0.42)));
const PRINT_ICON = `<svg class="icon" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 8V3.5h10V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="3.5" y="8" width="17" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 13.5h10v7H7z" fill="currentColor"/></svg>`;
// A table with four seats.
const TABLE_ICON = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.5" y="8.5" width="11" height="7" rx="2.2" fill="currentColor"/><rect x="9.5" y="2.5" width="5" height="3.4" rx="0.9" fill="currentColor"/><rect x="9.5" y="18.1" width="5" height="3.4" rx="0.9" fill="currentColor"/><rect x="2.5" y="10.3" width="3.4" height="3.4" rx="0.9" fill="currentColor"/><rect x="18.1" y="10.3" width="3.4" height="3.4" rx="0.9" fill="currentColor"/></svg>`;

// boardroom.css and print.css are the Boardroom's own; advisors.css styles the building blocks it imports from the
// advisors (sections, the series chart, the select, the bars) — loaded here too, so the Boardroom stands alone.
function injectCss() {
  for (const [id, file] of [["boardroom-css", "boardroom.css"], ["boardroom-print-css", "print.css"], ["advisors-css", "advisors.css"]]) {
    if (document.getElementById(id)) continue;
    const l = document.createElement("link");
    l.id = id;
    l.rel = "stylesheet";
    l.href = new URL(`../../../css/${file}`, import.meta.url).href;
    document.head.appendChild(l);
  }
}

export function install(app) {
  if (app.scene?.isWorld) return; // the Boardroom reads the Europe scene (its beet lenses, its sites): not on the world map
  injectCss();
  let board = null, boardP = null; // board.json, loaded on the first opening
  let dock = null; // the right-hand dock while the Boardroom is open
  let role = null; // the role id asked for (null = the picker); null again once board.json says it does not exist
  let inMode = false; // enter() ran and exit() has not torn the dock down
  let fromSwitcher = false; // the switch of role came from the bar's select, which keeps the focus
  let token = 0; // the show() running: one that was replaced stops at its next await
  let lastId = null; // the role the top-bar button reopens
  let pendingTeardown = false; // exit() whose enter() follows in one go (a switch between roles): the dock stays
  let cleanup = []; // the handlers of the dashboard shown
  let saved = null; // what is restored on exit: where the camera was, the lens the map had
  const ours = new Set(); // the lens ids the Boardroom set while it is open
  const link = createLinker(app);
  const byId = (id) => board?.roles?.find((r) => r.id === id) || null;
  const ensureBoard = () => (boardP ??= Promise.resolve()
    .then(() => app.loadData("board"))
    .then((d) => { board = d && Array.isArray(d.roles) ? d : null; app.pedia?.set?.("board", board); return board; }) // the Almanac's page prints the same file
    .catch((err) => { boardP = null; console.error("board.json could not be loaded", err); return (board = null); }));
  const dispose = () => { for (const off of cleanup.splice(0).reverse()) { try { off(); } catch (err) { console.error(err); } } };
  const dockLabel = () => { const r = byId(role); return r ? t("Boardroom: {}", [bi(r, "name")]) : t("Boardroom"); };

  // --- top-bar button ---------------------------------------------------------------------------------------------
  const btn = app.ui.addTopButton({
    id: "btn-board", label: t("Boardroom"), title: t("Boardroom: eight role dashboards built from the public record"),
    onClick: () => (app.mode === "board" ? app.setMode(null) : app.setMode("board", { id: lastId })),
  });
  if (btn) {
    btn.innerHTML = `${TABLE_ICON}<span class="lbl">${esc(t("Boardroom"))}</span>`;
    btn.setAttribute("aria-pressed", "false");
  }
  app.on("mode", ({ name }) => btn?.setAttribute("aria-pressed", String(name === "board")));

  // --- dock shell -------------------------------------------------------------------------------------------------
  let switcher = null;
  function shell() {
    dock = app.ui.dock("right", { width: dockW(), label: dockLabel() });
    if (dock.querySelector(".bd-root")) return dock.querySelector(".bd-root");
    dock.innerHTML = "";
    dock.classList.add("bd-dock");
    const root = el("div", "bd-root");
    root.setAttribute("data-lang-done", ""); // this extension renders both languages itself
    root.innerHTML = `
      <div class="bd-grip" aria-hidden="true"></div>
      <div class="bd-bar">
        <span class="bd-word">${esc(t("Boardroom"))}</span>
        <span class="bd-switch"></span>
        <button type="button" class="btn bd-printbtn" data-print aria-label="${esc(t("Print / PDF"))}" title="${esc(t("Print a one-page board sheet, or save it as a PDF"))}">${PRINT_ICON}<span class="lbl">${esc(t("Print / PDF"))}</span></button>
        <button type="button" class="icon-btn bd-close" aria-label="${esc(t("Close the Boardroom (Esc)"))}" title="${esc(t("Close (Esc)"))}">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <header class="bd-head"></header>
      <div class="bd-main" tabindex="-1"></div>`;
    dock.appendChild(root);
    // One listener for the whole dock: its content is rebuilt on every year change and every switch of role.
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("bd-close")) return app.setMode(null);
      if (b.hasAttribute("data-print")) return printSheet({ app, board, role: byId(role) });
      if (b.dataset.role) return app.setMode("board", { id: b.dataset.role });
      if (b.hasAttribute("data-travel")) return app.timeTravel?.open();
      if (b.hasAttribute("data-advisor")) { const r = byId(role); if (r?.advisor) app.setMode("advisor", { id: r.advisor }); return; }
      if (b.dataset.pedia) return app.pedia?.open?.(b.dataset.pedia);
      if (b.dataset.moment != null) return travel(+b.dataset.moment);
      if (b.hasAttribute("data-frame")) return link.frame();
      if (b.hasAttribute("data-group")) return frameGroup(app);
      if (b.dataset.site) { const c = app.cityById.get(b.dataset.site); if (c) app.selectCity(c, { fly: true }); }
    });
    // Phones: dragging the grip of the bottom sheet down closes the Boardroom (as the Site View's sheet does).
    let drag = null;
    root.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" && app.isMobile() && e.target.closest(".bd-grip")) drag = { y: e.clientY, id: e.pointerId, dy: 0 }; });
    root.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y);
      if (drag.dy > 6) dock.style.transform = `translateY(${drag.dy}px)`;
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = drag.dy;
      drag = null;
      dock.style.transform = "";
      if (dy > 80 && app.mode === "board") app.setMode(null);
    };
    root.addEventListener("pointerup", end);
    root.addEventListener("pointercancel", end);
    return root;
  }
  /** The switcher of the roles in the dock's bar: a select, built once board.json is there, set to the role shown. */
  function switcherIn(root) {
    if (switcher || !board) return;
    switcher = selectBox(root.querySelector(".bd-switch"), {
      options: [{ value: "", label: t("All roles") }, ...board.roles.map((r) => ({ value: r.id, label: bi(r, "name") }))],
      value: role || "",
      // A switch from here keeps the focus on the select (the bar stays; only the content is built again).
      onChange: (v) => { fromSwitcher = true; app.setMode("board", { id: v }); },
    });
    switcher.select.setAttribute("aria-label", t("Role"));
    switcher.select.title = t("Switch to another role");
  }

  // --- the picker -------------------------------------------------------------------------------------------------
  function pickerHtml(main) {
    const latest = fiscal(app, null);
    main.innerHTML = `
      <div class="bd-cards">${board.roles.map((r) => {
        const ctx = { app, board, h: app.data.history, fy: latest, role: r };
        const nums = r.tiles.slice(0, 3).map((spec) => evaluateTile(spec, ctx)).filter(Boolean);
        return `<button type="button" class="bd-card" data-role="${esc(r.id)}" style="--bd:${colorOf(r.id)}">
          ${biMarked(r, "name", "span", "bd-card-k")}
          ${r.question_en || r.question_de ? biMarked(r, "question", "span", "bd-card-q") : ""}
          <span class="bd-card-n">${nums.map((x) => `<span class="bd-card-num">${biMarked(x.spec, "label", "span", "l")}<b>${x.derivedKind ? derived(board, x.derivedKind, esc(x.value)) : esc(x.value)}</b></span>`).join("")}</span>
        </button>`;
      }).join("")}</div>
      <div class="bd-know" data-bd="know"></div>
      <p class="bd-note">${esc(t("The headline figures are those of the latest fiscal year, {}. A dashboard follows the Turn control; its link names the role.", [latest.fy]))}</p>
      <p class="bd-note">${esc(t("An outside-in mirror built from public sources only: the annual reports, the location directory, the Union Registry, Eurostat, the European Commission and USDA. Every rule stands in the Almanac."))} <button type="button" class="bd-link" data-pedia="Boardroom">${esc(t("The rules of the Boardroom in the Almanac"))}</button></p>`;
  }

  // --- a dashboard -----------------------------------------------------------------------------------------------
  /** What the parts of a dashboard share. Built afresh for every role shown; its handlers go with it. */
  function dashboard() {
    const r = byId(role);
    const D = { app, board, role: r, link, data: buildData(app), color: colorOf(r?.id), name: r ? bi(r, "name") : t("Boardroom") };
    D.fy = () => fiscal(app);
    D.travel = travel;
    D.on = (name, fn) => { const off = app.on(name, fn); cleanup.push(off); return off; };
    return D;
  }
  /** The Boardroom changes the year only this way: a site selected on the map goes first, because the core closes any
   *  mode when a year change removes the selected site (main.js, applyYear). */
  function travel(y) {
    if (app.state.selectedCity) app.clearSelection();
    return app.setYear(y);
  }

  async function show(id, { fromSwitch = false } = {}) {
    const my = ++token;
    role = id;
    const root = shell();
    const main = root.querySelector(".bd-main"), head = root.querySelector(".bd-head");
    dispose();
    link.clear();
    head.replaceChildren();
    main.replaceChildren();
    dock.scrollTop = 0;
    if (!board) {
      main.innerHTML = `<p class="bd-loading">${esc(t("The Boardroom is gathering the figures…"))}</p>`;
      await ensureBoard();
      if (my !== token || !inMode) return;
    }
    const r = byId(role);
    if (!r) role = null;
    lastId = r?.id ?? lastId;
    root.style.setProperty("--bd", colorOf(r?.id));
    main.setAttribute("role", "region");
    main.setAttribute("aria-label", r ? bi(r, "name") : t("Boardroom"));
    dock.setAttribute("aria-label", dockLabel());
    root.querySelector(".bd-printbtn").hidden = !r;
    switcherIn(root);
    switcher?.set(r ? r.id : "");
    applyLens(r);
    main.replaceChildren(); // the loading line goes before anything is drawn
    if (!board) {
      main.innerHTML = `<p class="bd-empty">${esc(t("The Boardroom is not part of this data build."))}</p>`;
    } else if (!r) {
      head.innerHTML = `<h2 class="bd-name">${esc(t("Boardroom"))}</h2>
        <p class="bd-q">${esc(t("Eight role dashboards of the Group, built from the public record: an outside-in mirror for its leadership."))}</p>`;
      pickerHtml(main);
      didYouKnow(app, main.querySelector(".bd-know"));
    } else {
      if (r.tiles.some((s) => s.kind === "interim") && app.data.keyfigures === undefined) {
        main.innerHTML = `<p class="bd-loading">${esc(t("The Boardroom is gathering the figures…"))}</p>`;
        await app.loadData("keyfigures").catch(() => null);
        if (my !== token || !inMode) return;
        main.replaceChildren();
      }
      renderDashboard(root, dashboard());
    }
    // The dashboard is what gets the focus when it opens (a card, the button, a link): the focus moves into the dock it
    // opened, and a screen reader reads where it went. A switch from the bar's select keeps the focus there.
    if (!fromSwitch) main.focus({ preventScroll: true });
    if (!fromSwitch) app.announce(r ? t("{} dashboard opened", [bi(r, "name")]) : t("Boardroom opened"));
  }

  function renderDashboard(root, D) {
    const { app, role: r } = D;
    const head = root.querySelector(".bd-head"), main = root.querySelector(".bd-main");
    const adv = app.advisors?.list?.find((a) => a.id === r.advisor);
    head.innerHTML = `
      ${biMarked(r, "name", "h2", "bd-name")}
      ${r.question_en || r.question_de ? biMarked(r, "question", "p", "bd-q") : ""}
      ${r.intro_en || r.intro_de ? biMarked(r, "intro", "p", "bd-intro") : ""}
      <div class="bd-yearbox"></div>
      <div class="bd-actions">
        ${adv ? `<button type="button" class="bd-btn" data-advisor title="${esc(t("Open the {} advisor", [bi(adv, "name")]))}">${icon("g-people", "👥", { size: 14 })}<span>${esc(t("Open in the Advisors"))}</span></button>` : ""}
        <button type="button" class="bd-btn" data-pedia="Boardroom">${icon("pedia", "📖", { size: 14 })}<span>${esc(t("Every rule in the Almanac"))}</span></button>
      </div>
      ${relatedSlot("role", r.id, { only: ["advisor", "lens"], max: 6, title: "Explore further" })}`;
    // The fiscal year the figures are for, drawn again when the year changes; the button offers the timeline.
    head.querySelector(".bd-yearbox").appendChild(live(D, (host) => {
      const fy = D.fy();
      host.innerHTML = `<p class="bd-year">${esc(t("Figures are for fiscal year {}.", [fy.fy]))}${fy.latest ? ` <span class="bd-latest">${esc(t("The latest annual report."))}</span>` : ""} <button type="button" class="bd-mini" data-travel>${esc(t("Travel to another year"))}</button></p>`;
    }));
    renderTiles(main, D);
    renderAlerts(main, D);
    renderChart(main, D);
    renderMoments(main, D);
    renderEvents(main, D);
    renderFacts(main, D);
    renderWatch(main, D);
    renderLibrary(main, D);
    renderMap(main, D);
    renderScenario(main, D);
    renderSources(main, D);
  }

  /** The Watchlist's items of the role's areas, the most severe first (filled once watchlist.json is in). */
  function renderWatch(main, D) {
    const areas = WATCH_AREAS[D.role.id];
    if (!areas) return;
    const body = section(main, { origin: "mixed", title: t("On the Watchlist"), note: esc(t("What the rules find in this role's areas; the suggestions are the app's reading, not the Group's.")) });
    const sec = body.parentElement;
    sec.dataset.bd = "watch";
    D.app.loadData("watchlist").then((W) => {
      if (!W?.items || !sec.isConnected) return;
      const de = (document.documentElement.lang || "en") === "de";
      const items = W.items.filter((i) => areas.includes(i.area) && i.kind !== "strength").sort((a, b) => b.severity - a.severity).slice(0, 6);
      if (!items.length) { sec.remove(); return; }
      const KIND = { issue: "#d0603a", risk: "#e3b23c", opportunity: "#9bb84a" };
      body.innerHTML = `<ul class="bd-watch-list">${items.map((i) => `<li style="--wl:${KIND[i.kind] || "#c9a45c"}"><b>${esc(de ? i.title_de : i.title_en)}</b> <span>${esc(de ? i.text_de : i.text_en)}</span></li>`).join("")}</ul>
        <button type="button" class="bd-btn" data-watch>${esc(t("All in the Watchlist ›"))}</button>`;
      body.querySelector("[data-watch]").onclick = () => D.app.advisors?.open("watchlist");
    }, () => sec.remove());
  }

  /** The sources of what the dashboard shows, named by their host; the events of the year bring their own. */
  function renderSources(main, D) {
    const { app, board, role: r } = D;
    const src = (id) => app.data.sources?.find((s) => s.id === id);
    const d = board.data || {};
    const fixed = [src("listed_reports")?.homepage, src("sz_locations")?.files?.[0]?.url, src("eu_ets")?.homepage, d.ets?.source_url,
      d.entities?.source_url, ...(d.brands?.source_urls || []), ...(app.data.keyfigures?.interim?.source_urls || [])];
    for (const s of r.tiles) {
      if (s.kind === "market") fixed.push(...(d.market?.[s.series]?.source_urls || []));
      if (s.kind === "eu_balance") for (const x of Object.values(d.market?.eu_balance || {})) fixed.push(...(x.source_urls || []));
      if (s.kind === "sustainability") fixed.push(...(d.sustainability?.metrics?.[s.metric]?.source_urls || []));
    }
    if (r.scenarios?.length) for (const b of Object.values(board.scenarios?.bases || {})) fixed.push(...(b.source_urls || []));
    main.appendChild(live(D, (host) => {
      const events = eventsOf(app.data.history, D.fy());
      const urls = byHost([...fixed, ...events.flatMap((e) => e.source_urls || [])]).slice(0, 12);
      host.innerHTML = `<footer class="bd-sources" data-bd="sources"><h3>${esc(t("Sources"))}</h3>
        <p>${urls.length ? srcLinks(urls, "bd-src", 12) : esc(t("The sources stand in the Almanac."))}</p>
        <button type="button" class="bd-link" data-pedia="Sources">${esc(t("All sources, files and checksums in the Almanac"))}</button></footer>`;
    }));
  }

  // --- the lens ---------------------------------------------------------------------------------------------------
  /** The map shows the role's lens; a role without one shows the viewer's lens again (unless they picked another since). */
  function applyLens(r) {
    const want = r?.lens && app.lensById.has(r.lens) ? r.lens : null;
    if (want) {
      if (app.state.lens?.id !== want) app.setLens(want);
      ours.add(want);
    } else if (app.state.lens && ours.has(app.state.lens.id)) app.setLens(saved?.lens ?? null);
  }

  // --- the mode ---------------------------------------------------------------------------------------------------
  app.registerMode("board", {
    enter(params) {
      const fresh = !inMode;
      if (fresh) {
        // What the Boardroom restores when it closes: where the camera was and the lens the map had. It opens without a
        // selected site: the core closes any mode when a year change removes the selected site.
        saved = { cam: { x: app.cam.x, y: app.cam.y, scale: app.cam.scale }, lens: app.state.lens?.id ?? null };
        if (app.state.selectedCity) app.clearSelection();
      }
      inMode = true;
      pendingTeardown = false;
      const fromSwitch = fromSwitcher;
      fromSwitcher = false;
      show(typeof params?.id === "string" && params.id ? params.id : null, { fromSwitch });
    },
    exit() {
      // A switch between roles is exit() + enter() in one go: keep the dock and only rebuild its content.
      pendingTeardown = true;
      token++;
      queueMicrotask(() => {
        if (!pendingTeardown) return;
        pendingTeardown = false;
        inMode = false;
        role = null;
        switcher = null;
        dispose();
        // The lens: back to the viewer's, unless they picked another one themselves since.
        const cur = app.state.lens;
        if (cur && ours.has(cur.id)) app.setLens(saved?.lens ?? null);
        ours.clear();
        link.clear();
        document.querySelectorAll(".bd-print").forEach((p) => p.remove());
        // Back to the view the Boardroom was opened from (unless another mode, e.g. the Advisors, took over).
        const p = saved?.cam;
        saved = null;
        if (p && app.mode == null) {
          const fs = app.cam.fitScale;
          if (fs > 0 && Math.abs(p.scale / fs - 1) < 0.03) app.home();
          else { app.cam.flyTo(p.x, p.y, p.scale, 650); app.requestDraw(); }
        }
        // Leave the right dock alone if another mode (the Site View) has already put its own content there.
        const d = dock, root = d?.querySelector(".bd-root");
        dock = null;
        if (!d || !root) return;
        root.remove();
        d.classList.remove("bd-dock");
        d.removeAttribute("aria-label");
        if (!d.children.length) app.ui.undock("right");
        // The dock that held the focus is gone (Esc, the close button): the Boardroom's button in the top bar gets it, so
        // the next Tab does not start over at the top of the page.
        if (document.activeElement === document.body) document.getElementById("btn-board")?.focus({ preventScroll: true });
      });
    },
    onEscape() { return false; }, // Esc leaves the Boardroom; nothing inside it closes in stages
  });

  let linkValue = null; // what the link held for the Boardroom when it was last written or read
  app.hash.register("board", {
    // The picker has no link of its own: while it is shown the link names the CEO.
    get: () => { linkValue = app.mode === "board" ? role || "ceo" : null; return linkValue; },
    set(v) {
      const changed = v !== linkValue; // a link applied again as it was written asks for nothing
      linkValue = v ?? null;
      if (v == null || v === "") { if (app.mode === "board") app.setMode(null); return; }
      const known = board ? byId(v) : null;
      const id = board && !known ? null : v; // an id board.json does not know opens the picker
      if (app.mode !== "board" || (changed && (id || "picker") !== (role || "picker"))) app.setMode("board", { id });
    },
  });

  let rz = 0;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (inMode && dock && !app.isMobile()) app.ui.dock("right", { width: dockW(), label: dockLabel() });
    }, 150);
  });

  app.board = {
    get roles() { return board?.roles || []; },
    open: (id) => app.setMode("board", { id: id ?? null }),
    close: () => (app.mode === "board" ? app.setMode(null) : false),
    get role() { return inMode ? role : null; },
    get data() { return board; },
  };
}
