// Keyboard & mouse cheat-sheet, the switch for the single-key shortcuts, and three lines for a first visit.
import { icon } from "../ui/icon.js";
import { t, nf } from "../i18n.js";
import { esc } from "../format.js";
import { originBadge } from "../ui/provenance.js";
import { SCENE, scene as sceneInfo, say as sceneSay } from "./scene.js";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";
// The Europe map sets the Group against public statistics and has the resources layer and the Boardroom; a scene that
// carries the Group's data alone (the world map) has neither, and its key names one origin only.
const STATISTICS = sceneInfo().statistics !== false;

const ROWS = [
  ["Move", [
    [["Drag", "←↑→↓", "WASD"], "Pan the map"],
    [["Scroll", "+", "–"], "Zoom in and out"],
    [["Double-click"], "Zoom in on a spot"],
    [["Two fingers"], "Pinch to zoom, drag to pan (touch)"],
    [["Minimap"], "Click or drag to jump"],
  ]],
  ["Explore", [
    [["Click site"], "Open the site's screen"],
    [["Click land"], "Open that country"],
    [["/", `${MOD} K`], "Search sites, countries, lenses, data and events"],
    [["E"], "Explore: every view and dataset, by theme"],
    [["L", "Shift L"], "Next / previous lens"],
    [["Legend"], "Hover or drag the scale to show only that range"],
    ...(STATISTICS ? [[["R"], "Show or hide resources"]] : []),
  ]],
  ["Panels", [
    [["?"], "This help"],
    [["Esc"], "Close help, search, Almanac, then the panel"],
    ...(STATISTICS ? [[["Boardroom"], "Eight role dashboards: the button in the top bar"]] : []),
  ]],
];

/**
 * opts: {shortcutsOn() → bool, setShortcuts(on)} — the single-key shortcuts (L, R, +, −, WASD, /, ?) can be
 *       switched off here; main.js's key handler asks shortcutsOn() before each of them.
 */
export function initHelp(opts = {}) {
  const modal = document.getElementById("help");
  if (!modal) return { open() {}, close() {}, get isOpen() { return false; } };
  const card = modal.querySelector(".help-card");
  let restore = null;
  card.innerHTML = `
    <button class="icon-btn help-close" data-close aria-label="${esc(t("Close help"))}" title="${esc(t("Close (Esc)"))}">${icon("close", "✕", { size: 13 })}</button>
    <h2 id="help-title">${icon("help", "?", { size: 22 })}<span>${esc(t("Controls"))}</span></h2>
        <div class="help-cols">${ROWS.map(([title, rows]) => `
      <section><h3>${esc(t(title))}</h3>${rows.map(([keys, what]) => `
        <div class="help-row"><span class="keys">${keys.map((k) => `<kbd>${esc(t(k))}</kbd>`).join("")}</span><span>${esc(t(what))}</span></div>`).join("")}
      </section>`).join("")}</div>
    ${opts.shortcutsOn ? `<p class="help-shortcuts"><label><input type="checkbox" data-shortcuts ${opts.shortcutsOn() ? "checked" : ""}> ${esc(t("Single-key shortcuts (L, R, +, −, WASD, /, ?)"))}</label><span class="help-shortcuts-note">${esc(t("Off: the keys above do nothing; Ctrl K and the buttons still work."))}</span></p>` : ""}
    <div class="origin-key help-foot" role="group" aria-label="${esc(t("Whose data"))}">${(STATISTICS ? ["group", "mixed", "external"] : ["group"]).map((o) => originBadge(o, { label: true, size: 16 })).join("")}</div>
    <p class="help-foot">${STATISTICS ? t("Every number traces back to public data: the <b>Almanac</b> names the sources.")
      : t("Every figure traces back to the Group's own publications, and the land to Natural Earth's outlines: the <b>Almanac</b> names the sources.")}</p>
    <p class="help-foot">${t("The link in the address bar always reopens this exact view.")}</p>
    <p class="help-foot">${t("An unofficial project, not affiliated with Südzucker AG. Built on usaciv by Andrej Karpathy (MIT licence).")}</p>
    <p class="help-foot help-source" data-source hidden>${t("Source code: {} (MIT licence; run it with uv, see its README).", ['<a href="szciv-source.zip" download>szciv-source.zip</a>'])}</p>`;

  // The source archive is part of a packaged site only (pipeline package); on a dev server the link would be a 404.
  // It is shown once the file has answered — asked the first time the help opens, not on every page.
  const sourcePara = card.querySelector("[data-source]");
  let probed = false;
  const probeSource = () => {
    if (probed) return;
    probed = true;
    fetch("szciv-source.zip", { method: "HEAD" })
      .then((r) => { if (r.ok) sourcePara.hidden = false; })
      .catch(() => { /* no file, no link */ });
  };

  const shortcuts = card.querySelector("[data-shortcuts]");
  if (shortcuts) shortcuts.onchange = () => opts.setShortcuts?.(shortcuts.checked);

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restore && document.contains(restore)) restore.focus();
    restore = null;
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  });
    // Tab stays inside the dialog and reaches every control of it (the close button and the source-code link).
  const focusables = () => [...card.querySelectorAll("a[href], button, input, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.disabled && el.getClientRects().length);
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = focusables();
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (i === -1 || (!e.shiftKey && i === f.length - 1) || (e.shiftKey && i === 0)) {
      e.preventDefault();
      f[e.shiftKey ? f.length - 1 : 0].focus();
    }
  });

  return {
    open() {
      if (!modal.hidden) return;
      restore = document.activeElement;
      modal.hidden = false;
      card.querySelector("[data-close]").focus();
      probeSource();
    },
    close,
    toggle() { modal.hidden ? this.open() : close(); },
    get isOpen() { return !modal.hidden; },
  };
}

// Three lines for a first visit: the first screen has no sentence that says what this is, how to travel and where
// the numbers are. Read and dismissed once — remembered in the browser — they do not come back; the first step a
// visitor takes (a site, a lens, the timeline, an advisor) dismisses them too.
const ORIENTATION_KEY = "szciv.orientationSeen";
export function initOrientation({ sites, plants, offices = 0, years }) {
  const el = document.getElementById("orientation");
  if (!el) return { dismiss() {} };
  // Each map introduces itself once: the world map's three lines are not the Europe map's.
  const seenKey = SCENE === "europe" ? ORIENTATION_KEY : `${ORIENTATION_KEY}.${SCENE}`;
  let seen = false;
  try { seen = localStorage.getItem(seenKey) === "1"; } catch { /* private mode: shown on every visit */ }
  // The world map's sites hold the Group's sales and representative offices beside the plants: the first line counts them apart.
  const first = offices
    ? t("This is the Südzucker Group on a hex map of {}: {} sites, {} plants and {} sales and representative offices, {} fiscal years.", [sceneSay("of"), nf(sites), nf(plants), nf(offices), nf(years)])
    : t("This is the Südzucker Group on a hex map of {}: {} sites, {} plants, {} fiscal years.", [sceneSay("of"), nf(sites), nf(plants), nf(years)]);
  el.innerHTML = `<button class="icon-btn orientation-close" data-close aria-label="${esc(t("Close"))}" title="${esc(t("Close (Esc)"))}">${icon("close", "✕", { size: 12 })}</button>
    <p>${esc(first)}</p>
    <p>${esc(t("Drag Turn to travel through the years; click a site to open it."))}</p>
    <p>${esc(t("Explore (E) lists everything by theme; the Advisors hold the numbers behind the map."))}</p>
    <button class="btn" data-close>${esc(t("Got it"))}</button>`;
  const dismiss = () => {
    el.hidden = true;
    try { localStorage.setItem(seenKey, "1"); } catch { /* private mode */ }
  };
  el.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) dismiss(); });
  el.hidden = seen;
  return { dismiss };
}
