// The Sugar Market advisor's further material (web/data/market_more.json, loaded when this mounts): 464 public series
// exactly as published, the annual UN Comtrade flows of the EU and Germany, and the sugar sector's representations in
// Brussels — its entries in the EU Transparency Register and their meetings with the Commission's directors-general.
// The Market advisor's mount(ctx) calls mountMarketMore(ctx) at its end with the same ctx.
import { esc, fin, el, uid } from "../core/util.js";
import { nf, bi, pick, t, isDe } from "../../../i18n.js";
import { section, selectBox, tiles } from "../core/view.js";
import { timeChart, periodYear } from "../core/timechart.js";
import { createTable } from "../core/table.js";
import { safeUrl } from "../../../ui/site.js";

const PAGE = 60; // rows of the series list at a time
const SPARK = [110, 26];
const SUGAR = "#d9823b";
const TRADE_COLORS = [SUGAR, "#3b7dd8", "#e0b23a", "#4fa8a0"]; // EU exports, EU imports, Germany exports, Germany imports
const TOPICS = ["price", "production", "consumption", "trade", "energy", "area", "other"];
const LINE = "display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
const CLAMP = "display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow:hidden;overflow-wrap:anywhere;line-height:1.3";
/** Numbered source links at the end of a line, each followed by `of` for assistive technology. .adv-src carries the indent
 *  of the Heritage advisor's event list; here a link keeps only a gap. */
function src(host, urls, n, of = "") {
  host.insertAdjacentHTML("beforeend", (urls || []).map(safeUrl).filter(Boolean).slice(0, n)
    .map((u, k) => `<a class="adv-src" href="${esc(u)}" target="_blank" rel="noopener">${esc(t("source {}", [k + 1]))}${of ? `<span class="sr-only" translate="no">: ${esc(of)}</span>` : ""}</a>`).join(""));
  for (const a of host.querySelectorAll("a.adv-src")) a.style.marginLeft = "8px";
}
const line = (html, muted) => `<span style="${LINE}${muted ? ";font-size:11px" : ""}">${html}</span>`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

async function loadMarketMore(app) {
  if (app.data.market_more !== undefined) return app.data.market_more;
  try {
    const r = await fetch("data/market_more.json", { cache: "no-store" });
    app.data.market_more = r.ok ? await r.json() : null;
  } catch {
    app.data.market_more = null;
  }
  return app.data.market_more;
}

/** A value as published, short enough for a line: whole numbers stay whole, small ones keep their decimals. */
const val = (v) => (fin(v) ? nf(v, Math.abs(v) < 1 ? 5 : Math.abs(v) < 1e3 ? 3 : 1) : "–");

/** The power of ten a series is drawn in when its values are millions or billions: [factor, mark]. */
const scaleOf = (values) => {
  const top = Math.max(...values.map((v) => Math.abs(v)));
  return top >= 1e9 ? [1e9, "×10⁹"] : top >= 1e6 ? [1e6, "×10⁶"] : [1, ""];
};

/** A series as a small inline line: x by period, y over its own range; the line breaks where a period is missing (a step
 *  more than one and a half times the series' shortest step), and a single value is a dot. */
function sparkline(points, color = SUGAR) {
  const [W, H] = SPARK, pad = 2;
  const pts = points.map(([p, v]) => [periodYear(p), v]).filter(([x, v]) => x != null && fin(v));
  if (!pts.length) return `<svg width="${W}" height="${H}" aria-hidden="true"></svg>`;
  const vs = pts.map(([, v]) => v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (!(hi > lo)) { const span = Math.abs(lo) * 0.05 || 1; lo -= span; hi += span; } // a flat series sits on the middle line
  const x0 = pts[0][0], x1 = pts.at(-1)[0];
  const x = (p) => pad + (x1 > x0 ? ((p - x0) / (x1 - x0)) * (W - 2 * pad) : (W - 2 * pad) / 2);
  const y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad);
  const steps = pts.slice(1).map(([p], k) => p - pts[k][0]).filter((d) => d > 0);
  const least = steps.length ? Math.min(...steps) : 0;
  let d = "", pen = false;
  pts.forEach(([p, v], k) => {
    const gap = k > 0 && least > 0 && p - pts[k - 1][0] > 1.5 * least; // survey years are two or three apart: not a gap
    d += `${!pen || gap ? "M" : "L"}${x(p).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  const [px, py] = [x(pts.at(-1)[0]).toFixed(1), y(pts.at(-1)[1]).toFixed(1)];
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${pts.length > 1 ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>` : ""}<circle cx="${px}" cy="${py}" r="1.8" fill="${color}"/></svg>`;
}

export async function mountMarketMore(ctx) {
  const { app, el: root } = ctx;
  const more = await loadMarketMore(app);
  if (!more || !Array.isArray(more.series)) {
    root.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">${esc(t("The further market series, the trade flows and the Brussels register are not in this build."))}</p>`);
    return {};
  }
  const years = app.data.history?.years || [];
  const first = +String(years[0] || "").split("/")[0], last = +String(years.at(-1) || "").split("/")[0];
  const travel = (y) => { if (y >= first && y <= last) app.setYear(y); };

  // --- more market series -------------------------------------------------------------------------------------------
  const count = (list, key) => {
    const out = {};
    for (const s of list) out[s[key]] = (out[s[key]] || 0) + 1;
    return out;
  };
  const pubs = count(more.series, "publisher");
  // The file is sorted by publisher then id; the list starts with the largest publisher, as the publisher select does.
  const all = [...more.series].sort((a, b) => pubs[b.publisher] - pubs[a.publisher] || a.id.localeCompare(b.id));
  const byId = new Map(all.map((s) => [s.id, s]));
  const mBody = section(root, { origin: "external", cls: "mm-series", title: t("More market series"), note: esc(t("{} public series exactly as published, not converted, interpolated or summed, each with the source it was read from on 28 November 2026. Click a series to draw it; its research note and its sources stand under the chart.", [all.length])) });
  const chartHost = el("div");
  mBody.appendChild(chartHost);
  const noteEl = el("p", "adv-note");
  mBody.appendChild(noteEl);
  let picked = null; // the series drawn above the list
  let list = null; // the series list (a listbox), once it stands
  const drawPicked = () => {
    const s = picked;
    list?.querySelectorAll(".mm-row").forEach((n) => { const on = n.dataset.key === s?.id; n.classList.toggle("sel", on); n.setAttribute("aria-selected", String(on)); });
    if (!s) {
      chartHost.innerHTML = `<p class="adv-empty">${esc(t("Click a series in the list to draw it here."))}</p>`;
      noteEl.hidden = true;
      return;
    }
    const [label, value] = s.points.at(-1);
    const [k, mark] = scaleOf(s.points.map(([, v]) => v));
    const unit = [t(s.unit), mark].filter(Boolean).join(" ");
    if (s.points.length < 2) chartHost.innerHTML = `<p class="adv-empty">${esc(t("A single value: {}: {} {}.", [label, val(value), t(s.unit)]))}</p>`;
    else timeChart(chartHost, { year: app.year, height: 220, digitsLeft: 4, series: [{ key: s.id, label: bi(s, "name"), color: SUGAR, unit, points: s.points.map(([p, v]) => [p, v / k]) }], onPick: travel });
    noteEl.hidden = false;
    noteEl.innerHTML = `${esc(bi(s, "name"))}: <b>${val(value)} ${esc(t(s.unit))}</b> <span class="muted">(${esc(label)})</span><br>${esc(bi(s, "note"))}`;
    src(noteEl, s.source_urls, 2, bi(s, "name")); // the series' sources, once, under the chart (not two links on every row)
  };
  drawPicked();

  const state = { publisher: "all", topic: "all", q: "", shown: PAGE };
  const controls = el("div", "adv-row");
  mBody.appendChild(controls);
  const topics = count(all, "topic");
  selectBox(controls, {
    label: t("Publisher"), value: "all",
    options: [{ value: "all", label: t("All publishers ({})", [all.length]) }, ...Object.keys(pubs).sort((a, b) => pubs[b] - pubs[a]).map((p) => ({ value: p, label: t(`${p} ({})`, [pubs[p]]) }))],
    onChange: (v) => { state.publisher = v; state.shown = PAGE; render(); },
  });
  selectBox(controls, {
    label: t("Topic"), value: "all",
    options: [{ value: "all", label: t("All topics ({})", [all.length]) }, ...TOPICS.filter((k) => topics[k]).map((k) => ({ value: k, label: t(`${cap(k)} ({})`, [topics[k]]) }))],
    onChange: (v) => { state.topic = v; state.shown = PAGE; render(); },
  });
  const search = el("div", "adv-tsearch");
  search.innerHTML = `<input type="search" placeholder="${esc(t("Filter by name, unit or id"))}" aria-label="${esc(t("Filter by name, unit or id"))}" spellcheck="false"><span class="cnt" role="status"></span>`;
  mBody.appendChild(search);
  const input = search.querySelector("input"), cnt = search.querySelector(".cnt");
  input.addEventListener("input", () => { state.q = input.value; state.shown = PAGE; render(); });
  // The list is one tab stop, a listbox: the arrows walk it (the option under the cursor is named to a screen reader
  // through aria-activedescendant), Enter or Space draws that series. A row is not a button, so no hundred stops a page.
  list = el("div", "adv-bars mm-list");
  list.id = uid("mm-list");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", t("Market series: use the arrow keys to move through them and Enter to draw one"));
  list.tabIndex = 0;
  mBody.appendChild(list);
  const moreBtn = el("button", "adv-mini", t("Show more"));
  moreBtn.type = "button";
  moreBtn.dataset.more = ""; // the list's end for the Tab key (tools/browser_checks_advisors.py counts the stops up to it)
  mBody.appendChild(moreBtn);
  moreBtn.addEventListener("click", () => { state.shown += PAGE; render(); });
  let cursor = -1; // the option the arrows are on (a place in the rows drawn)
  const row = (s, i) => {
    const [from] = s.points[0], [to, v] = s.points.at(-1);
    return `<div role="option" id="${list.id}-o${i}" aria-selected="${s === picked}" class="adv-bar mm-row${s === picked ? " sel" : ""}" data-key="${esc(s.id)}" style="grid-template-columns:110px minmax(0,1fr);grid-template-rows:auto">
      <span style="display:block" aria-hidden="true">${sparkline(s.points)}</span>
      <span style="min-width:0;display:block"><span style="${LINE}">${esc(bi(s, "name"))}</span><span class="muted" style="${LINE};font-size:11px"><b style="color:var(--ink)">${val(v)}</b> ${esc(t(s.unit))} · ${esc(from === to ? from : `${from}–${to}`)}</span></span>
    </div>`;
  };
  let shown = [];
  const setCursor = (i, scroll = true) => {
    cursor = i;
    list.querySelectorAll(".cur").forEach((n) => n.classList.remove("cur"));
    const n = i >= 0 ? list.querySelector(`#${list.id}-o${i}`) : null;
    if (n) { n.classList.add("cur"); list.setAttribute("aria-activedescendant", n.id); if (scroll) n.scrollIntoView?.({ block: "nearest" }); }
    else list.removeAttribute("aria-activedescendant");
  };
  const render = () => {
    const q = state.q.trim().toLowerCase();
    const match = all.filter((s) => (state.publisher === "all" || s.publisher === state.publisher) && (state.topic === "all" || s.topic === state.topic)
      && (!q || [s.name_en, s.name_de, s.id, s.unit, s.publisher].join(" ").toLowerCase().includes(q))); // a series is found in either of its names
    shown = match.slice(0, state.shown);
    list.innerHTML = shown.length ? shown.map(row).join("") : `<p class="adv-empty">${esc(t("No series match."))}</p>`;
    cnt.textContent = t("{} of {} series", [shown.length, match.length]);
    moreBtn.hidden = shown.length >= match.length;
    // The cursor returns to the drawn series, else to the first row.
    const at = picked ? shown.indexOf(picked) : -1;
    setCursor(at >= 0 ? at : shown.length ? 0 : -1, false);
  };
  const draw = (i) => { const s = shown[i]; if (!s) return; picked = s; setCursor(i); drawPicked(); };
  list.addEventListener("click", (e) => {
    const b = e.target.closest(".mm-row");
    if (b) draw(shown.findIndex((s) => s.id === b.dataset.key));
  });
  list.addEventListener("keydown", (e) => {
    const n = shown.length;
    if (!n) return;
    const k = e.key;
    let i = cursor;
    if (k === "ArrowDown" || k === "ArrowRight") i = Math.min(n - 1, i + 1);
    else if (k === "ArrowUp" || k === "ArrowLeft") i = Math.max(0, i < 0 ? n : i - 1);
    else if (k === "Home") i = 0;
    else if (k === "End") i = n - 1;
    else if (k === "Enter" || k === " ") { draw(i); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    e.stopPropagation();
    setCursor(i);
  });
  render();

  // --- trade flows (UN Comtrade) --------------------------------------------------------------------------------------
  const trade = more.trade;
  if (trade?.flags && Array.isArray(trade.flows) && Array.isArray(trade.products)) {
    const flags = trade.flags;
    const tBody = section(root, { origin: "external", 
      cls: "mm-trade",
      title: t("Trade flows"),
      note: `${esc(t("UN Comtrade, annual, as published: the EU's and Germany's exports and imports of sugar and related products by year, in US dollars (c.i.f. for imports, f.o.b. for exports; the source has no euro value)."))} ${
        esc(t("{} of {} rows carry Comtrade's legacy-estimation flag and {} rows are not marked as reported; nothing is adjusted.", [nf(flags.estimation_flag), nf(flags.rows), nf(flags.not_reported)]))}`,
    });
    const row2 = el("div", "adv-row");
    tBody.appendChild(row2);
    const prodSel = selectBox(row2, {
      label: t("Product"), value: trade.products.some((p) => p.code === "1701") ? "1701" : trade.products[0].code, // it opens with sugar
      options: trade.products.map((p) => ({ value: p.code, label: `${p.code} · ${bi(p, "name")}` })),
      onChange: () => drawTrade(),
    });
    const strip = el("div");
    tBody.appendChild(strip);
    const chart2 = el("div");
    tBody.appendChild(chart2);
    const flagLine = el("p", "adv-note");
    tBody.appendChild(flagLine);
    const srcLine = el("p", "adv-note");
    tBody.appendChild(srcLine);
    const drawTrade = () => {
      const code = prodSel.value;
      // The EU's and Germany's exports and imports of the product, partner World (the reporter's total).
      const four = [["EU", "export"], ["EU", "import"], ["Germany", "export"], ["Germany", "import"]].map(([who, flow], k) => {
        const rep = trade.reporters.find((r) => r.short_en === who);
        const f = rep && trade.flows.find((x) => x.reporter === rep.name && x.flow === flow && x.partner === "World" && x.product_code === code);
        return f ? { f, label: `${bi(rep, "short")} · ${t(flow === "export" ? "Exports" : "Imports")}`, color: TRADE_COLORS[k] } : null;
      }).filter(Boolean);
      const bn = (v) => v / 1e9; // the axis in billions: the source's dollars do not fit the axis as they are
      strip.innerHTML = four.length ? tiles(four.map(({ f, label, color }) => { const [p, v] = f.points.at(-1); return { label, color, value: `${nf(bn(v), 2)} ${t("bn USD")}`, sub: String(p) }; })) : `<p class="adv-empty">${esc(t("No data."))}</p>`;
      strip.querySelector(".adv-tiles")?.style.setProperty("grid-template-columns", "repeat(2, minmax(0, 1fr))");
      // Four series on one axis, as they share a unit: core/timechart.js with `shared`.
      timeChart(chart2, { year: app.year, height: 230, shared: true, digitsLeft: 2, onPick: travel,
        series: four.map(({ f, label, color }) => ({ key: `${f.reporter}|${f.flow}`, label, color, unit: t("bn USD"), points: f.points.map(([p, v]) => [p, bn(v)]) })) });
      flagLine.innerHTML = four.length ? `<b>${esc(t("Comtrade's flags on the rows drawn"))}</b><br>${four.map(({ f, label }) => esc(t("{}: {} of {} rows flagged, {} not marked as reported", [label, nf(f.estimation_flag_rows), nf(f.points.length), nf(f.not_reported_rows)]))).join("<br>")}` : "";
      srcLine.innerHTML = "";
      // The public preview answers one request a year: the first and the latest request behind the rows drawn.
      const used = [...new Set(four.flatMap(({ f }) => f.sources))];
      if (used.length) {
        srcLine.insertAdjacentHTML("beforeend", `${esc(t("The first and the latest request that returned these rows:"))} `);
        src(srcLine, [...new Set([used[0], used.at(-1)].map((k) => trade.sources[k]))], 2, t("Trade flows"));
      }
    };
    drawTrade();
    ctx.on("year", () => { drawTrade(); drawPicked(); });
  } else {
    ctx.on("year", drawPicked);
  }

  // --- Brussels: the sector's representations ------------------------------------------------------------------------
  const lobbying = more.lobbying;
  if (lobbying && Array.isArray(lobbying.organisations) && Array.isArray(lobbying.meetings)) {
    const bBody = section(root, { origin: "external", 
      cls: "mm-brussels",
      title: t("Brussels: the sector's representations"),
      note: esc(t("EU Transparency Register, export {}, and the Commission's register of meetings with directors-general, read {}. A budget is the register's own range for the last closed financial year, not a figure. The meeting subjects and titles are the Commission's wording as published (mostly English, some French); an organisation's goals are in the tooltip of its name.", [String(lobbying.register_export || lobbying.as_of || "").slice(0, 10), lobbying.as_of])),
    });
    // The dock is 460 px wide: a row carries two or three short lines, the smaller ones muted, and a cell that is too
    // long ends in an ellipsis and says all of it in its tooltip — and, unseen, in the cell (core/table.js).
    const head = (text, rest) => `<span style="${LINE}"><b>${esc(text)}</b> <span class="muted">· ${esc(rest)}</span></span>`;
    const clamp2 = (text) => `<span style="${CLAMP}">${esc(text)}</span>`;
    const source = (url, of) => (safeUrl(url) ? `<a class="p-src" href="${esc(url)}" target="_blank" rel="noopener">${esc(t("source {}", [1]))}<span class="sr-only" translate="no">: ${esc(of)}</span></a>` : "");
    bBody.insertAdjacentHTML("beforeend", `<h4 class="adv-h4">${esc(t("Organisations"))}</h4>`);
    const orgTable = createTable(bBody, {
      caption: t("Organisations"), rowH: 54, maxHeight: 440, rows: lobbying.organisations, rowKey: (r) => r.register_id,
      columns: [
        { key: "name", label: t("Organisation"), align: "l", value: (r) => r.acronym || r.name,
          html: (r) => `${head(r.acronym || r.name, bi(r, "country"))}${line(esc(`${pick(r, "relation")} · ${pick(r, "category")}`), true)}${line(esc((isDe() ? r.interests_de : r.interests || []).join(", ")), true)}`,
          tip: (r) => [r.acronym ? r.name : "", pick(r, "category"), bi(r, "goals")].filter(Boolean).join("\n") },
        { key: "budget", label: t("Budget range"), width: "132px", value: (r) => r.cost_min_eur,
          html: (r) => `${line(esc(r.budget_range || "–"), true)}${line(esc(r.register_id), true)}` },
        { key: "src", label: t("Source"), width: "62px", html: (r) => source(r.source_url, r.acronym || r.name) },
      ],
      sort: { key: "budget", dir: "desc" },
    });
    bBody.insertAdjacentHTML("beforeend", `<h4 class="adv-h4">${esc(t("Meetings with directors-general"))}</h4>`);
    const meetTable = createTable(bBody, {
      caption: t("Meetings"), rowH: 40, maxHeight: 360, search: t("Find a meeting"),
      rows: lobbying.meetings.map((m, k) => ({ ...m, key: `m${k}` })), searchText: (r) => `${r.subject} ${r.dg} ${r.dg_acronym} ${r.organisation} ${r.representative} ${r.title}`,
      columns: [
        { key: "date", label: t("Date"), align: "l", width: "168px", value: (r) => r.date,
          html: (r) => `${head(r.date, r.dg_acronym)}${line(esc(`${r.organisation} · ${r.title}`), true)}`,
          tip: (r) => `${pick(r, "dg")}: ${r.representative}, ${r.title} · ${r.location}\n${t("Interest representatives")}: ${r.interest_representatives || r.organisation}` },
        { key: "subject", label: t("Subject"), align: "l", value: (r) => r.subject, html: (r) => clamp2(r.subject), tip: (r) => r.subject },
        { key: "src", label: t("Source"), width: "62px", html: (r) => source(r.source_url, r.date) },
      ],
      sort: { key: "date", dir: "desc" },
    });
    // A row of these tables opens nothing: the keyboard hint of the table says so.
    for (const [table, caption] of [[orgTable, t("Organisations")], [meetTable, t("Meetings")]]) {
      table.el.querySelector(".adv-tbody").setAttribute("aria-label", t("{}: use the arrow keys to move between rows", [caption]));
    }
    const foot = el("p", "adv-note", `${esc(t("Sources"))}: `);
    bBody.appendChild(foot);
    src(foot, [...new Set([...lobbying.organisations, ...lobbying.meetings].map((r) => r.source_url).filter(Boolean))], 2, t("Brussels: the sector's representations"));
  }
  return {};
}
