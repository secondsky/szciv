// The board sheet: what "Print / PDF" builds — the role, its question, the fiscal year, the unofficial note, the tiles
// with their figures and so-what lines, the alerts, the sources, and the map as a picture (render/snapshot.js, loaded
// when it is asked for). print.css shows the sheet alone on one A4 page, the map and the interface hidden; the sheet
// goes again after printing.
import { el, esc } from "../advisors/core/util.js";
import { locale } from "../../format.js";
import { byHost, fiscal } from "./model.js";
import { evaluateTile, tileHtml } from "./tiles.js";
import { alertHtml, evaluateAlerts } from "./alerts.js";
import { bi, t } from "../../i18n.js";
import { srcLinks } from "../../ui/site.js";

/** The map as the viewer sees it beside the dock — its lens, its highlight, the sites' banners — drawn into a canvas. */
async function drawMap(host, app) {
  const [{ Camera }, { OCEAN_BG }, snap] = await Promise.all([import("../../camera.js"), import("../../render/map.js"), import("../../render/snapshot.js").catch(() => null)]);
  if (typeof snap?.renderToCanvas !== "function") return false;
  const W = 1800, H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", t("Map: the Group's sites, {} lens, fiscal year {}", [app.state.lens ? bi(app.state.lens, "name") : t("terrain"), fiscal(app).fy]));
  const a = app.visibleArea();
  const [cx, cy] = app.cam.toWorld((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2);
  const s = Math.min(W / Math.max(1, (a.x1 - a.x0) / app.cam.scale), H / Math.max(1, (a.y1 - a.y0) / app.cam.scale)); // contain: at least what the viewer sees
  const cam = new Camera(app.cam.worldW, app.cam.worldH);
  cam.resize(W, H);
  cam.minScale = 1e-6;
  cam.maxScale = 1e6;
  cam.fitScale = app.cam.fitScale;
  cam.scale = s;
  // Keep the frame (nearly) inside the world rectangle, as the share image does.
  const fw = W / s, fh = H / s;
  const inside = (c, f, total) => {
    const m = f * 0.1;
    return f >= total + 2 * m ? total / 2 : Math.min(total - f / 2 + m, Math.max(f / 2 - m, c));
  };
  cam.x = inside(cx, fw, app.w.raw.width);
  cam.y = inside(cy - 14 / s, fh, app.w.raw.height); // nudged up: banners stand above their cities
  const c = canvas.getContext("2d");
  c.fillStyle = OCEAN_BG;
  c.fillRect(0, 0, W, H);
  snap.renderToCanvas(canvas, cam, app.w, { ...app.state, hoverCell: -1 }, app.data.nation, {
    banners: true, dpr: 1, scale: s, x: cam.x, y: cam.y, app,
    overlays: [], staticLayers: app.staticLayers().filter((l) => l.snapshot !== false),
  });
  host.appendChild(canvas);
  return true;
}

/** Build the board sheet of the role for the fiscal year the map shows and send it to the printer. */
export async function printSheet({ app, board, role }) {
  if (!board || !role) return false;
  document.querySelectorAll(".bd-print").forEach((p) => p.remove());
  const fy = fiscal(app);
  const ctx = { app, board, h: app.data.history, fy, role };
  const tiles = role.tiles.map((spec) => evaluateTile(spec, ctx));
  const alerts = evaluateAlerts(role, ctx);
  // The sources of what the sheet shows, named by their host.
  const d = board.data || {};
  const kinds = new Set(role.tiles.map((s) => s.kind));
  const ets = kinds.has("ets") || kinds.has("top_emitter");
  const urls = byHost([
    ...(app.data.sources || []).filter((s) => s.id === "listed_reports" || s.id === "sz_locations" || (s.id === "eu_ets" && ets)).map((s) => s.homepage),
    ets ? d.ets?.source_url : null,
    kinds.has("count") ? [d.entities?.source_url, ...(d.brands?.source_urls || [])] : [],
    ...role.tiles.flatMap((s) => (s.kind === "market" ? d.market?.[s.series]?.source_urls || [] : s.kind === "sustainability" ? d.sustainability?.metrics?.[s.metric]?.source_urls || [] : [])),
  ].flat().filter(Boolean)).slice(0, 10);
  const lens = app.state.lens;
  const printed = new Date().toLocaleDateString(locale());
  const link = `${location.origin}${location.pathname}#board=${encodeURIComponent(role.id)}`;
  const sheet = el("section", "bd-print");
  sheet.setAttribute("data-lang-done", ""); // this module renders both languages itself
  sheet.setAttribute("aria-label", t("Board sheet: {}", [bi(role, "name")]));
  sheet.innerHTML = `
    <header class="bd-pt-head">
      <div class="bd-pt-brand">${esc(t("Boardroom"))}</div>
      <h1>${esc(bi(role, "name"))}</h1>
      <p class="bd-pt-q">${esc(bi(role, "question"))}</p>
      <p class="bd-pt-meta">${esc(t("Fiscal year {}", [fy.fy]))}${lens ? ` · ${esc(t("{} lens", [bi(lens, "name")]))}` : ""} · ${esc(printed)}</p>
    </header>
    <div class="bd-pt-body">
      <div class="bd-pt-left">
        <h2>${esc(t("The fiscal year in figures"))}</h2>
        <div class="bd-pt-tiles">${tiles.map(tileHtml).join("")}</div>
        <h2>${esc(t("Alerts"))}</h2>
        ${alerts.length ? `<ul class="bd-alerts">${alerts.map((a) => alertHtml(a, board)).join("")}</ul>` : `<p class="bd-empty">${esc(t("No alert fires for fiscal year {}.", [fy.fy]))}</p>`}
      </div>
      <figure class="bd-pt-map"><div class="bd-pt-canvas"></div><figcaption>${esc(t("The Group's sites as the map shows them"))}</figcaption></figure>
    </div>
    <footer class="bd-pt-foot">
      <p>${esc(t("An unofficial project, not affiliated with Südzucker AG."))} ${esc(t("Every figure traces to a public source; the rules stand in the Almanac. Derived figures are marked."))}</p>
      <p class="bd-pt-src">${urls.length ? srcLinks(urls, "bd-src", 10) : ""}</p>
      <p class="bd-pt-url">${esc(link)}</p>
    </footer>`;
  document.body.appendChild(sheet);
  const canvas = sheet.querySelector(".bd-pt-canvas");
  try {
    if (!(await drawMap(canvas, app))) canvas.innerHTML = `<p class="bd-empty">${esc(t("The map could not be drawn."))}</p>`;
  } catch (err) {
    console.error("the map of the board sheet could not be drawn", err);
    canvas.innerHTML = `<p class="bd-empty">${esc(t("The map could not be drawn."))}</p>`;
  }
  if (!document.body.contains(sheet)) return false; // the Boardroom closed while the map was drawn
  const rule = sheet.querySelectorAll("details.bd-rule");
  rule.forEach((d) => { d.open = true; }); // on paper the rule stands beside the alert
  addEventListener("afterprint", () => sheet.remove(), { once: true });
  window.print();
  return true;
}
