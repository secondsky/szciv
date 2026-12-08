// Time travel: the "turn" in the top bar becomes a control. It opens a timeline of the Group's fiscal years with
// the key figures of the chosen year, a chart of the series, the events of that year and the era it belongs to.
// A year change hands over to `onChange(year)` (main.js), which re-renders the top bar, the year-aware lenses and
// the sites. `year` is the calendar year a fiscal year starts in (2025 for 2025/26); null means the latest.
import { compact, esc, eurM, int, locale } from "../format.js";
import { icon } from "./icon.js";

const fyLabel = (y) => (y == null ? "" : `${y}/${String(y + 1).slice(-2)}`);

// A fiscal year as written in the interface: with "FY" in English, bare in German ("Zug 2025/26" — not a German word
// beside an English abbreviation; the owner's decision).
export const fyText = (fy, de) => (de ? fy : `FY ${fy}`);

// The fiscal year an event belongs to (the owner's rule). A dated event — a full date, or a month — lies in the
// fiscal year that contains its date (1 March to the end of February): 20 February 2006 is 2005/06. An event
// with a year only belongs to the fiscal year that starts in that calendar year (1990 → 1990/91), so it is
// listed once, in the year the map shows it: the 14 plants that joined in 1990 are on the map from 1990/91.
// Events of a fiscal year beyond the last one (the releases of the year running) belong to "now".
export const fyOfEvent = (e) => {
  const date = String(e.date || "");
  return date.length >= 7 && +date.slice(5, 7) < 3 ? +e.year - 1 : +e.year;
};

export function initTimeTravel({ history, getYear, onChange, lang = () => "en", visible }) {
  const opts = { visible };
  const btn = document.getElementById("turn");
  let pop = document.getElementById("timeline-pop");
  if (!btn || !history || !Array.isArray(history.years) || !history.years.length) return null;
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "timeline-pop";
    pop.className = "panel yield-report timeline";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-labelledby", "tl-title"); // the heading build() renders (in the interface language)
    pop.setAttribute("data-lang-done", ""); // this module renders both languages itself
    pop.hidden = true;
    document.body.appendChild(pop);
  }
  const H = history;
  const keys = H.years.map((fy) => +fy.split("/")[0]);
  const first = keys[0], last = keys[keys.length - 1];
  const latestYear = last;
  let open = false;
  const de = () => lang() === "de";
  const t = (en, german) => (de() ? german : en);
  const fy = (y) => fyText(y, de());
  btn.setAttribute("role", "button");
  btn.setAttribute("tabindex", "0");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "timeline-pop");
  btn.dataset.timeline = "1"; // topbar.js leaves the label to this module

  const eraOf = (year) => H.eras?.find((e) => year >= e.from && year <= e.to) || null;
  const indexOf = (year) => (year == null ? keys.length - 1 : Math.max(0, keys.indexOf(year)));
  const eventsOf = (year) => (H.events || []).filter((e) => {
    if (e.year == null) return false;
    const f = fyOfEvent(e);
    return f === year || (year === last && f > last);
  });
  const num = (v, digits = 0) => (v == null ? "–" : Number(v).toLocaleString(locale(), { maximumFractionDigits: digits }));
  const seriesAt = (name, i) => H.series?.[name]?.[Object.keys(H.series[name])[0]]?.[i] ?? null;
  const col = (name) => H.series?.[name]?.[Object.keys(H.series[name])[0]] || [];
  const unitOf = (name) => H.display?.[name] ?? H.units?.[name] ?? "";
  const labelOf = (name) => (de() ? H.labels?.[name]?.[1] : H.labels?.[name]?.[0]) || name;
  const show = (name, v) => {
    if (v == null) return "–";
    const u = unitOf(name);
    // A no-break space keeps a number and its unit on one line in the narrow panel. Money is written the one way the
    // language writes it everywhere (eurM): a loss carries its minus sign before the amount, never after the unit.
    const NB = "\u00a0";
    if (u === "€m") return eurM(v, 1).replace(/ /g, NB);
    if (u === "€") return `${v < 0 ? "−" : ""}€${num(Math.abs(v), 2)}`;
    if (u === "t") return `${compact(v)}${NB}t`;
    if (u === "ha") return `${num(v)}${NB}ha`;
    if (u === "million m3") return `${num(v, 2)}${NB}${t("million m³", "Mio. m³")}`;
    if (u === "%") return `${num(v, 1)}%`;
    if (u === "t/ha") return `${num(v, 1)}${NB}t/ha`;
    if (u === "days") return `${num(v)}${NB}${t("days", "Tage")}`;
    if (u === "persons") return num(v);
    return num(v, 1);
  };

  // --- the turn label ---------------------------------------------------------------------------------------------
  function renderLabel() {
    const y = getYear(), i = indexOf(y);
    const era = eraOf(keys[i]);
    btn.innerHTML = `<span class="tl-word">${esc(t("Turn", "Zug"))}</span> <b>${esc(fy(H.years[i]))}</b>${era ? `<span class="turn-era"> · ${esc(de() ? era.name_de : era.name)}</span>` : ""} <span class="caret" aria-hidden="true"></span>`; // the dot goes with the era it separates
    btn.title = t(`Timeline: travel through the Group's fiscal years ${H.years[0]}–${H.years.at(-1)}`, `Zeitleiste: durch die Geschäftsjahre des Konzerns ${H.years[0]}–${H.years.at(-1)}`);
  }

  // --- the timeline panel -----------------------------------------------------------------------------------------
  // The skeleton is built once per opening: the slider and the step buttons are never replaced while the panel is
  // open, so a dragged slider keeps its pointer capture and a focused button keeps the focus (the keys then stay
  // with the control instead of panning the map). update() only refills the parts that depend on the year.
  let slider, prevBtn, nextBtn, latestBtn, nowEl, chartEl, statsEl, eventsEl;

  function build() {
    const marks = keys.filter((k) => k % 5 === 0 || k === last);
    pop.innerHTML = `
      <div class="yr-head">
        <span class="yr-ic" style="color:#c9a45c">${icon("l-growth", "🕒", { size: 24 })}</span>
        <div class="yr-titles"><div class="yr-kind">${esc(t("Timeline", "Zeitleiste"))}</div><h2 id="tl-title">${esc(t("Fiscal years", "Geschäftsjahre"))} ${esc(H.years[0])} – ${esc(H.years.at(-1))}</h2></div>
        <button class="icon-btn yr-close" data-tl-close aria-label="${esc(t("Close the timeline (Esc)", "Zeitleiste schließen (Esc)"))}" title="${esc(t("Close (Esc)", "Schließen (Esc)"))}">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="tl-turn">
        <button type="button" class="btn tl-step" data-tl-step="-1" aria-label="${esc(t("Previous year", "Vorheriges Jahr"))}">‹</button>
        <div class="tl-now"></div>
        <button type="button" class="btn tl-step" data-tl-step="1" aria-label="${esc(t("Next year", "Nächstes Jahr"))}">›</button>
        <button type="button" class="btn tl-latest" data-tl-latest hidden>${esc(t("Back to today", "Zurück zu heute"))}</button>
      </div>
      <input class="tl-slider" type="range" min="0" max="${keys.length - 1}" step="1" value="0" aria-label="${esc(t("Fiscal year", "Geschäftsjahr"))}">
      <div class="tl-ticks" aria-hidden="true">${marks.map((k) => `<span style="left:${((keys.indexOf(k) / (keys.length - 1)) * 100).toFixed(2)}%">${k}</span>`).join("")}</div>
      <div class="tl-chartbox"></div>
      <div class="tl-stats"></div>
      <section class="yr-sec"><h3>${esc(t("In that year", "In diesem Jahr"))}</h3><div class="tl-eventsbox"></div></section>
      <div class="yr-src">${esc(t("Source: Südzucker annual reports (every figure with its page in the Almanac). Deutsche-Mark years converted at 1.95583; per-share figures before 1999/00 restated to €1 shares.",
        "Quelle: Geschäftsberichte der Südzucker AG (jede Zahl mit ihrer Seite im Almanach). DM-Jahre zum Kurs 1,95583 umgerechnet; Aktienkennzahlen vor 1999/00 auf €-1-Aktien umgerechnet."))}</div>`;
    pop.querySelector("[data-tl-close]").onclick = () => close(); // close() hands the focus back to the turn button
    const [p, n] = pop.querySelectorAll("[data-tl-step]");
    prevBtn = p;
    nextBtn = n;
    // A step goes to a neighbouring year, never off the ends. The buttons there are marked aria-disabled rather than
    // disabled: a control that is disabled while it has the focus drops the focus to <body>.
    p.onclick = () => step(-1);
    n.onclick = () => step(1);
    latestBtn = pop.querySelector("[data-tl-latest]");
    latestBtn.onclick = () => go(null);
    slider = pop.querySelector(".tl-slider");
    slider.oninput = () => go(keys[+slider.value]); // the last year is "now"; applyYear maps it to null
    nowEl = pop.querySelector(".tl-now");
    chartEl = pop.querySelector(".tl-chartbox");
    statsEl = pop.querySelector(".tl-stats");
    eventsEl = pop.querySelector(".tl-eventsbox");
  }

  const step = (d) => {
    const i = indexOf(getYear());
    if (d < 0 ? i === 0 : i >= keys.length - 1) return; // at the end of the range: the button does nothing
    go(keys[i + d]);
  };

  function update() {
    const y = getYear(), i = indexOf(y);
    const era = eraOf(keys[i]);
    const events = eventsOf(keys[i]);
    prevBtn.setAttribute("aria-disabled", String(i === 0));
    nextBtn.setAttribute("aria-disabled", String(i >= keys.length - 1));
    // "Back to today" disappears at the latest year: the slider takes the focus over when the button had it.
    if (y == null && document.activeElement === latestBtn) slider.focus({ preventScroll: true });
    latestBtn.hidden = y == null;
    nowEl.innerHTML = `<b>${esc(fy(H.years[i]))}</b>${era ? `<span class="tl-era" title="${esc(t("Era", "Zeitalter"))}">${esc(de() ? era.name_de : era.name)}</span>` : ""}`;
    slider.value = String(i);
    slider.setAttribute("aria-valuetext", fy(H.years[i]));
    chartEl.innerHTML = chart(i);
    statsEl.innerHTML = ["revenues", "ebitda", "operating_result", "net_result", "employees", "dividend", "beet_area", "sugar_production"]
      .map((n) => `<div class="tl-stat"><span>${esc(labelOf(n))}</span><b>${esc(show(n, seriesAt(n, i)))}</b></div>`).join("");
    eventsEl.innerHTML = events.length
      ? `<ul class="tl-events">${events.map((e) => `<li><b>${esc(String(e.date || e.year))}</b> ${esc(de() ? e.title_de || e.title_en : e.title_en)}${
        de() ? (e.text_de ? `<span>${esc(e.text_de)}</span>` : "") : e.text_en ? `<span>${esc(e.text_en)}</span>` : ""}</li>`).join("")}</ul>`
      : `<p class="yr-note">${esc(t("No events recorded for this year yet.", "Für dieses Jahr sind noch keine Ereignisse erfasst."))}</p>`;
  }

  function render() {
    if (!slider || !pop.contains(slider)) build();
    update();
  }

  const NB = "\u00a0"; // a no-break space between a number and its unit

  // Revenues (bars) and operating result (line) over the years, the chosen year highlighted.
  function chart(i) {
    const rev = col("revenues"), res = col("operating_result");
    const W = 420, Hh = 110, padL = 6, padB = 16, padT = 8;
    const max = Math.max(1, ...rev.filter((v) => v != null), ...res.filter((v) => v != null));
    const min = Math.min(0, ...res.filter((v) => v != null));
    const x = (k) => padL + (k / Math.max(1, rev.length - 1)) * (W - padL - 6);
    const yv = (v) => padT + (1 - (v - min) / (max - min)) * (Hh - padT - padB);
    const bw = Math.max(1.5, (W - 12) / rev.length - 1);
    const bars = rev.map((v, k) => (v == null ? "" : `<rect x="${x(k) - bw / 2}" y="${yv(v)}" width="${bw}" height="${Math.max(0, yv(0) - yv(v))}" fill="${k === i ? "#f2c94c" : "rgba(242,201,76,0.38)"}"/>`)).join("");
    let line = "", started = false;
    res.forEach((v, k) => {
      if (v == null) { started = false; return; }
      line += `${started ? "L" : "M"}${x(k).toFixed(1)} ${yv(v).toFixed(1)}`;
      started = true;
    });
    const lastRev = rev[i], lastRes = res[i];
    return `<svg class="tl-chart" viewBox="0 0 ${W} ${Hh + 14}" width="100%" role="img" aria-label="${esc(t("Revenues and operating result by fiscal year", "Umsatz und Betriebsergebnis nach Geschäftsjahren"))}">
      <line x1="${padL}" x2="${W - 6}" y1="${yv(0)}" y2="${yv(0)}" stroke="rgba(239,228,198,0.35)" stroke-width="1"/>
      ${bars}<path d="${line}" fill="none" stroke="#d9823b" stroke-width="1.6" stroke-linejoin="round"/>
      ${lastRes != null ? `<circle cx="${x(i)}" cy="${yv(lastRes)}" r="3" fill="#d9823b" stroke="#131e2a" stroke-width="1"/>` : ""}
      <text x="${padL}" y="${Hh + 11}" class="tl-ax">${esc(H.years[0])}</text><text x="${W - 6}" y="${Hh + 11}" text-anchor="end" class="tl-ax">${esc(H.years.at(-1))}</text>
      <text x="${W / 2}" y="${Hh + 11}" text-anchor="middle" class="tl-ax">${esc(t("bars: revenues", "Balken: Umsatz"))} · ${esc(t("line: operating result", "Linie: Betriebsergebnis"))} €m</text>
      <text x="${padL}" y="${padT + 8}" class="tl-ax">${esc(t("max", "max"))} €${num(max)}${NB}${t("m", "Mio.")}</text>
    </svg>`;
  }

  let stepping = false; // a year change is running: a "year" handler that moves the focus must not close the timeline
  function go(year) {
    stepping = true;
    try {
      onChange(year);
      renderLabel();
      if (open) render();
    } finally {
      setTimeout(() => (stepping = false), 0);
    }
  }

    // Inside the free part of the screen — between the docks, above the legend and, on a phone, above the bottom
  // sheet — so an open site panel stays visible while the year changes; taller content scrolls inside.
  function position() {
    const v = opts.visible?.() || { x0: 0, y0: 40, x1: innerWidth, y1: innerHeight };
    const top = Math.max((document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 40) + 6, v.y0 + 6);
    const w = Math.max(240, Math.min(470, v.x1 - v.x0 - 16, innerWidth - 16));
    pop.style.width = w + "px";
    pop.style.maxHeight = Math.max(200, v.y1 - top - 8) + "px";
    pop.style.overflowY = "auto";
    pop.style.top = Math.round(top) + "px";
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.round(Math.max(v.x0 + 8, Math.min(v.x1 - w - 8, r.left + r.width / 2 - w / 2))) + "px";
  }
  function openPanel() {
    open = true;
    pop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    build(); // a fresh skeleton each time: nothing of the last visit keeps a focus or a handler
    update();
    position();
    // The popover opens away from the button that opened it (it stands over the map, not beside the button in the
    // tab order): the focus goes in, to the slider — the year is what the timeline is for.
    slider.focus({ preventScroll: true });
  }
  function close(handBack = true) {
    if (!open) return;
    open = false;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    // The focus was inside the panel (Esc, the close button, the slider): hand it back to the control that opened it,
    // so the arrow keys do not go to the map instead. (Not when the focus is already moving on elsewhere.)
    if (handBack && pop.contains(document.activeElement)) btn.focus();
  }
  function toggle() { open ? close() : openPanel(); }
  btn.onclick = toggle;
  btn.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
  addEventListener("resize", () => { if (open) position(); });
  document.getElementById("topbar")?.addEventListener("scroll", () => { if (open) position(); }, { passive: true });
  document.addEventListener("pointerdown", (e) => { if (open && !pop.contains(e.target) && !btn.contains(e.target)) close(); });
  // Tab out of the popover and it closes (as the top-bar report does): one popover at a time, and no stop on the
  // browser's own controls on the way.
  // (A dock that re-renders on the "year" event and focuses its own heading — the Site View — is no Tab out.)
  document.addEventListener("focusin", (e) => { if (open && !stepping && !pop.contains(e.target) && !btn.contains(e.target)) close(false); });
  renderLabel();

    return { open: openPanel, close, toggle, position, render: () => { renderLabel(); if (open) render(); }, get isOpen() { return open; }, go };
}
