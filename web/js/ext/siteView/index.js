// Site View: the screen of one Group site as an app mode ("site") — this fork's counterpart of upstream's City View.
//
//   * Clicking a site on the map opens it directly; the quick site panel gets an "Open Site View" button. Esc or ✕
//     leaves it and flies back to the camera from before.
//   * URL: #city=<id>&view=site round-trips (the "view" hash key); Back leaves the view.
//   * Map: the site's hexes are outlined in its division colour with a glow, the rest is dimmed; each plant stands
//     as a medallion on a hex around the site (schematic positions).
//   * Screen: a right-hand dock (a bottom sheet on phones), see screen.js.
import { drawIcon } from "../../icons.js";
import { esc } from "../../format.js";
import { divisionColor, kindIcon, plantState, cityName } from "../../ui/site.js";
import { render, goToSection, ENV_HEADING, factsSection } from "./screen.js";
import { loadDataset } from "../advisors/core/libdata.js";
import { isOutlineCanvas } from "../../world.js";
import { photosHtml } from "../advisors/core/facts.js";
import { emissionsHtml, wireEmissions } from "./emissions.js";
import { getLang, pick, t } from "../../i18n.js";

const MODE = "site";
const CSS_HREF = new URL("../../../css/cityview.css", import.meta.url).href;

function injectCss() {
  if (document.getElementById("cityview-css")) return Promise.resolve();
  const l = document.createElement("link");
  l.id = "cityview-css";
  l.rel = "stylesheet";
  l.href = CSS_HREF;
  const done = new Promise((resolve) => {
    l.onload = l.onerror = () => resolve();
    setTimeout(resolve, 1500);
  });
  document.head.appendChild(l);
  return done;
}

// Clockwise from the east hex: where the plants stand around the site (schematic).
const PLANT_DIRS = [0, 1, 2, 3, 4, 5];
const FOCUSABLE = "button, [href], input, select, textarea, summary, [tabindex]:not([tabindex='-1'])";

// What the viewer had in the open view when the year changed under it. A re-render carries it over by position — the notes
// opened for reading and the element that had the keyboard focus — so neither reading nor tabbing is interrupted; the
// positions are stable because a year changes plants' states, not the number of rows.
function remember(el) {
  const a = document.activeElement;
  // focus: the element's place among the view's focusable children; -2 when the heading itself had it; -1 when the focus is elsewhere
  const focus = !el.contains(a) ? -1 : a.classList.contains("cv-name") ? -2 : [...el.querySelectorAll(FOCUSABLE)].indexOf(a);
  return { open: [...el.querySelectorAll("details")].map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0), focus };
}
function restore(el, st) {
  if (!st) return;
  el.querySelectorAll("details").forEach((d, i) => { if (st.open.includes(i)) d.open = true; });
  if (st.focus >= 0) [...el.querySelectorAll(FOCUSABLE)][st.focus]?.focus({ preventScroll: true });
  else if (st.focus === -2) el.querySelector(".cv-name")?.focus({ preventScroll: true });
}

export async function install(app) {
  await injectCss();
  const sv = { city: null, dock: null, highlight: null, prevCam: null, fromPreview: false, restoreCam: true, exiting: false, hovered: -1 };
  const origCityPanel = app.panels.city;
  let lastCtx = null;

  // --- the quick panel: keep it, add an "Open Site View" button -------------------------------------------------
  function addOpenButton(city) {
    const panel = app.panels.element;
    const head = panel?.querySelector(".cp-head");
    if (!head || head.querySelector(".cv-open")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cv-open";
    b.innerHTML = `<span class="cv-open-ic" aria-hidden="true">${kindIcon(city.kinds?.[0] || "other", 15)}</span><span>Open Site View</span><span class="cv-open-go" aria-hidden="true">›</span>`;
    b.title = t("Open {} in the Site View: its plants on the map, the region around it and its peer sites", [pick(city, "name")]);
    b.onclick = () => openSiteView(city);
    head.appendChild(b);
  }
  app.panels.city = (city, ctx) => {
    lastCtx = ctx;
    if (app.mode === MODE) {
      app.panels.close(); // the Site View replaces the quick panel while it is open
      show(city);
      return;
    }
    origCityPanel(city, ctx);
    addOpenButton(city);
  };
  const fallbackCtx = () => ({
    w: app.w, nation: app.data.nation, states: app.data.states, cities: app.data.cities, year: app.year,
    onClose: () => app.clearSelection(),
    onPedia: () => app.pedia?.open?.("Yields"),
    onState: (idx) => app.selectState(idx, { fly: true }),
    onCity: (c) => app.selectCity(c, { fly: true }),
  });

  function openSiteView(city, opts = {}) {
    if (!city) return;
    sv.section = opts.section || null;
    if (app.mode === MODE) app.selectCity(city, { fly: false });
    else app.setMode(MODE, { id: city.id });
  }

  // --- showing a site ---------------------------------------------------------------------------------------------
  const dockWidth = () => {
    const w = innerWidth;
    return w >= 1500 ? 470 : w >= 1100 ? 430 : Math.max(340, Math.round(w * 0.42));
  };

  /** Draws the view of `city`. again = true when it is drawn again for a year change: the camera stays where the viewer
   *  put it, what was opened stays open and the keyboard focus stays where it was (the heading gets it only when the view
   *  opens — never on a re-render, which threw it off the timeline's slider). */
  function show(city, again = false) {
    if (!city) return;
    const keep = again && sv.dock && sv.city === city ? remember(sv.dock) : null;
    sv.city = city;
    sv.dock = app.ui.dock("right", { width: dockWidth(), label: t("Site View: {}", [cityName(city)]) });
    render(sv.dock, city, app, {
      onClose: () => leave(true),
      onState: (idx) => { leave(false); app.selectState(idx, { fly: true }); },
      onPeer: openPeer,
      onPlantHover: (k) => { sv.hovered = k ?? -1; app.requestDraw(); },
    });
    // A map drawn from outlines only (the world scene) has neither the EU emissions trading of its sites nor the photos
    // of the Library: both are public data, and its screen has no section for them (screen.js).
    const outlines = isOutlineCanvas(app.w);
    wireEmissions(sv.dock, app, city);
    if (!outlines && app.data.emissions == null) {
      // The emissions file is loaded once; a view that opened before it arrived gets its section then.
      app.loadData("emissions").then(() => {
        const sec = app.mode === MODE && sv.city === city && sv.dock?.querySelector("#cv-env");
        if (!sec) return;
        sec.innerHTML = `<h3>${ENV_HEADING()}</h3>${emissionsHtml(city, app)}`;
        wireEmissions(sv.dock, app, city);
      }).catch(() => {});
    }
    if (app.data.facts == null) {
      // The facts are loaded once; a view that opened before they arrived gets them under its chronicle then.
      app.loadData("facts").then(() => {
        const box = app.mode === MODE && sv.city === city && sv.dock?.querySelector("#cv-facts");
        if (box) box.innerHTML = factsSection(city, app);
      }).catch(() => {});
    }
    if (!outlines) loadDataset("photos").then((ds) => {
      const box = app.mode === MODE && sv.city === city && sv.dock?.querySelector("#cv-photos");
      if (box) box.innerHTML = photosHtml(ds, city.id);
    }).catch(() => {});
    if (sv.section) {
      goToSection(sv.dock, sv.section);
      sv.section = null;
    }
    sv.highlight = { cells: new Set(city.footprint || [city.cell]), dimOthers: true, color: city.color || "#ffe08a" };
    app.setHighlight(sv.highlight);
    if (!keep) queueMicrotask(() => { if (sv.city === city) fitSite(city); }); // the site is framed when the view opens, not on every year change
    app.hash.update();
    app.requestDraw();
    if (keep) restore(sv.dock, keep);
    else requestAnimationFrame(() => sv.dock?.querySelector(".cv-name")?.focus({ preventScroll: true }));
  }

  // A peer is a site of the year the map shows (screen.js); a site of another year is refused with a word, not silently.
  function openPeer(id) {
    const c = app.cityById.get(id);
    if (c && !app.state.cities.includes(c)) {
      const y = app.year;
      app.ui.toast?.(t("{} is not a site of the Group in fiscal year {}.", [cityName(c), y == null ? "" : `${y}/${String(y + 1).slice(-2)}`]));
      return;
    }
    openSiteView(c);
  }

  function fitSite(city) {
    const g = app.w.grid;
    const cells = city.footprint?.length ? city.footprint : [city.cell];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cells) {
      x0 = Math.min(x0, g.cx(c) - g.R); x1 = Math.max(x1, g.cx(c) + g.R);
      y0 = Math.min(y0, g.cy(c) - g.R); y1 = Math.max(y1, g.cy(c) + g.R);
    }
    const mobile = app.isMobile();
    app.fitBounds(x0, y0, x1, y1, { padTop: mobile ? 72 : 84, padBottom: mobile ? 16 : 86, padLeft: mobile ? 16 : 60, padRight: mobile ? 16 : 40, maxScale: 90 / g.R, ms: 850 });
  }

  // --- map: the plants as medallions on the hexes around the site -------------------------------------------------
  app.registerOverlay({
    id: "siteView:plants",
    z: 60,
    space: "screen",
    draw(ctx, cam) {
      const city = sv.city;
      if (app.mode !== MODE || !city || !cam) return;
      const g = app.w.grid;
      const Rpx = g.R * cam.scale;
      // The plants of the chosen fiscal year: operating ones as coloured medallions, closed ones as grey rings,
      // those not yet in the Group not at all (so the positions stay the same, they keep their index).
      const plants = (city.plants || []).map((p) => ({ p, st: plantState(p, app.year) }));
      plants.forEach(({ p, st }, k) => {
        if (st === "absent") return;
        const cell = g.neighbour(city.cell, PLANT_DIRS[k % 6]); // around the site; the site's own hex keeps its city
        if (cell < 0) return;
        const [sx, sy] = cam.toScreen(g.cx(cell), g.cy(cell));
        const r = Math.max(11, Math.min(22, Rpx * 0.42));
        const y = sy - Rpx * 0.42 - r; // above the hex's buildings
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(sx, y, r, 0, Math.PI * 2);
        if (st === "active") {
          ctx.fillStyle = divisionColor(p.division);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.restore();
          ctx.beginPath();
          ctx.arc(sx, y, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(20,22,26,0.55)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(sx, y, r, 0, Math.PI * 2);
        ctx.lineWidth = sv.hovered === k ? 2.5 : st === "active" ? 1.2 : 2;
        ctx.strokeStyle = sv.hovered === k ? "#ffe08a" : st === "active" ? "rgba(236,208,138,0.85)" : "rgba(190,182,160,0.9)";
        ctx.stroke();
        drawIcon(ctx, `k-${p.kind}`, sx, y, r * 1.25, { medallion: false, color: st === "active" ? "#f8f0d8" : "#b6ae98", shadow: false });
        if (Rpx > 34) {
          ctx.font = '600 10px -apple-system, system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(8,10,14,0.85)";
          const title = pick(p, "title");
          const label = title.length > 26 ? `${title.slice(0, 25)}…` : title;
          ctx.strokeText(label, sx, y + r + 3);
          ctx.fillStyle = "#f4e8c8";
          ctx.fillText(label, sx, y + r + 3);
        }
      });
    },
  });

  // --- swipe the bottom sheet down to close (phones) ----------------------------------------------------------------
  function installSwipe(el) {
    if (el._svSwipe) return;
    el._svSwipe = true;
    let st = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" || !app.isMobile() || !el.classList.contains("cv-dock")) return;
      const fromHead = e.target.closest(".cv-grip, .cv-head");
      if ((!fromHead && el.scrollTop > 0) || e.target.closest("button, a, input, summary")) return;
      st = { y: e.clientY, id: e.pointerId, dy: 0, head: !!fromHead };
    });
    el.addEventListener("pointermove", (e) => {
      if (!st || e.pointerId !== st.id) return;
      st.dy = Math.max(0, e.clientY - st.y);
      if (st.dy > 6 && (st.head || el.scrollTop <= 0)) {
        el.classList.add("cv-dragging");
        el.style.transform = `translateY(${st.dy}px)`;
      }
    });
    const end = (e) => {
      if (!st || e.pointerId !== st.id) return;
      const dy = st.dy;
      st = null;
      el.classList.remove("cv-dragging");
      el.style.transform = "";
      if (dy > 80 && app.mode === MODE) leave(true);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  // The time slider re-renders the open view (plant states, the History tab, the ranks and peers of that year): the
  // scroll position, the notes opened and the focus stay; the camera is not moved.
  app.on("year", () => {
    if (app.mode === MODE && sv.city) {
      const keep = sv.dock?.scrollTop || 0;
      show(sv.city, true);
      if (sv.dock) sv.dock.scrollTop = keep;
    }
  });

  // The hover tooltip says "Click to open the site"; inside the Site View that is wrong for the open site (it is
  // already open) and for its neighbours (a click switches the view).
  const tipObserver = new MutationObserver(() => {
    if (app.mode !== MODE || !sv.city || getLang() !== "en") return; // German tooltips come from the i18n pass
    const tip = document.getElementById("tooltip");
    if (!tip) return;
    for (const s of tip.querySelectorAll("span.muted")) {
      if (!s.textContent.startsWith("Click to open the site")) continue;
      if (sv.hoverCity === sv.city) {
        const br = s.previousSibling;
        if (br && br.nodeName === "BR") br.remove();
        s.remove();
      } else {
        s.firstChild.textContent = "Click to open its Site View";
      }
    }
  });
  app.on("hover", (h) => { sv.hoverCity = h?.city || null; });

  // --- the mode ---------------------------------------------------------------------------------------------------
  function leave(restoreCam) {
    if (app.mode !== MODE) return;
    sv.restoreCam = restoreCam;
    app.setMode(null);
  }

  app.registerMode(MODE, {
    enter(p) {
      const city = (p?.id && app.cityById.get(String(p.id))) || app.state.selectedCity;
      if (!city) {
        queueMicrotask(() => app.mode === MODE && app.setMode(null));
        return;
      }
      sv.prevCam = { x: app.cam.x, y: app.cam.y, scale: app.cam.scale };
      sv.fromPreview = app.state.selectedCity === city && !!app.panels.element && !app.panels.element.hidden;
      sv.restoreCam = true;
      sv.city = null;
      document.body.classList.add("cv-on");
      if (app.state.selectedCity !== city) app.selectCity(city, { fly: false }); // → app.panels.city → show()
      else {
        app.panels.close();
        show(city);
      }
      const tip = document.getElementById("tooltip");
      if (tip) tipObserver.observe(tip, { childList: true, subtree: true, characterData: true });
    },
    exit() {
      sv.exiting = true;
      try {
        const city = sv.city;
        sv.city = null;
        tipObserver.disconnect();
        if (sv.dock) {
          sv.dock.classList.remove("cv-dock");
          sv.dock.onscroll = null;
          sv.dock.style.transform = "";
        }
        app.ui.undock("right");
        sv.dock = null;
        document.body.classList.remove("cv-on");
        if (app.state.highlight === sv.highlight) app.setHighlight(null);
        sv.highlight = null;
        if (sv.restoreCam && sv.prevCam) {
          const p = sv.prevCam;
          app.cam.flyTo(p.x, p.y, p.scale, 700);
          app.requestDraw();
        }
        sv.prevCam = null;
        if (city && app.state.selectedCity === city) {
                    if (sv.fromPreview) {
            // The dock that held the focus is gone (Esc, the close button): the quick panel is back, so it gets it.
            const refocus = document.activeElement === document.body;
            origCityPanel(city, lastCtx || fallbackCtx());
            addOpenButton(city);
            if (refocus) queueMicrotask(() => app.panels.element?.querySelector(".cp-close")?.focus({ preventScroll: true }));
          } else app.clearSelection();
        }
      } finally {
        sv.exiting = false;
      }
    },
  });

  app.on("select", (sel) => {
    if (app.mode !== MODE || sv.exiting) return;
    if (sel?.kind === "city") return; // app.panels.city already switched the view
    sv.restoreCam = false;
    app.setMode(null);
  });

  // Map clicks: a site opens (or switches) the Site View; a click on its own hexes stays in it; a click outside closes it.
  app.on("mapclick", (e) => {
    if (app.mode && app.mode !== MODE) return false;
    if (app.mode !== MODE) {
      if (e.city) {
        openSiteView(e.city);
        return true;
      }
      return false;
    }
    if (e.city) {
      if (e.city !== sv.city) openSiteView(e.city);
      return true;
    }
    if (sv.city?.footprint?.includes(e.cell)) return true;
    sv.restoreCam = false;
    app.setMode(null);
    return true;
  });

  // URL: #city=<id>&view=site
  app.hash.register("view", {
    get: () => (app.mode === MODE && sv.city ? "site" : null),
    set(v) {
      if (v === "site") {
        const city = app.state.selectedCity;
        if (!city) return;
        if (app.mode !== MODE) app.setMode(MODE, { id: city.id });
        else if (sv.city !== city) show(city);
      } else if (app.mode === MODE) {
        sv.restoreCam = false;
        app.setMode(null);
      }
    },
  });

  let rz = 0;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (app.mode === MODE && sv.dock && !app.isMobile()) app.ui.dock("right", { width: dockWidth(), label: t("Site View: {}", [sv.city ? cityName(sv.city) : ""]) });
    }, 150);
  });

  if (app.state.selectedCity && app.panels.element && !app.panels.element.hidden && app.panels.element.dataset.kind === "city") {
    addOpenButton(app.state.selectedCity);
  }

  app.siteView = { open: openSiteView, close: () => leave(true), get city() { return sv.city; } };
  // A small line under the quick panel's source note says what the medallions on the map are.
  app.escapeHtml = esc;
}
