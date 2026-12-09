// Top-bar search over everything: sites and countries, plus what extensions register (lenses, Library datasets,
// advisors, Boardroom roles, Almanac pages, events, rivals, themes). Prefix matches first, then word-prefix, then
// substring; ties by kind (places first), then by population.
import { esc, popShort } from "../format.js";
import { icon } from "../ui/icon.js";
import { pick, t } from "../i18n.js";
import { cityName } from "../ui/site.js";

// Letters without diacritics, folded so that "gross gerau" finds Groß-Gerau and "fredericia" fits Fredericia.
const FOLD = { "ß": "ss", æ: "ae", ø: "o", œ: "oe", ł: "l", đ: "d", ð: "d", þ: "th" };
const norm = (s) => String(s || "").toLowerCase().replace(/[ßæøœłđðþ]/g, (c) => FOLD[c]).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const MAX = 8;

/**
 * opts: {cities, states (list of {name, name_de?, abbr, population?}), onPick({kind:'city'|'state', city?, index?}),
 *        visible?(city) — false for a site the selected fiscal year does not have (it is not offered then)}
 * Returns {…, register(kind, items)}: items [{id, label, sub?, keys? (more words to match), icon?, badge? (html),
 *   run()}] replace that kind's entries; picking one calls its run().
 */
export function initSearch(opts) {
  const input = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!input || !box) return { focus() {}, close() {}, get isOpen() { return false; } };
  // The full placeholder only fits the wide search box; narrower ones say just "Search".
  const narrow = matchMedia("(max-width: 1120px)");
  const setPlaceholder = () => (input.placeholder = t(narrow.matches ? "Search" : "Search sites, data, events…"));
  setPlaceholder();
  narrow.addEventListener?.("change", setPlaceholder);

  const entries = [];
  for (const c of opts.cities || []) {
    entries.push({ kind: "city", city: c, name: c.name, n: `${norm(c.name)} ${norm(c.name_de || "")}`, full: `${norm(c.full)} ${norm(c.full_de || "")}`, pop: c.population || 0,
      sub: pick(c, "full"), label: cityName(c) });
  }
  (opts.states || []).forEach((s, index) => {
    if (!s) return;
    entries.push({ kind: "state", index, name: s.name, n: `${norm(s.name)} ${norm(s.name_de || "")}`, full: norm(s.abbr), abbr: (s.abbr || "").toLowerCase(),
      pop: s.population || 0, sub: "State", label: pick(s, "name") });
  });

  // The order of kinds when two results score the same: places, then what changes the map, then where numbers are.
  const KIND_RANK = { city: 0, state: 0, abroad: 1, topic: 1, lens: 2, advisor: 3, role: 3, dataset: 4, pedia: 5, rival: 6, event: 7, year: 1 };
  const rank = (e) => KIND_RANK[e.kind] ?? 8;
  function register(kind, items) {
    for (let k = entries.length - 1; k >= 0; k--) if (entries[k].kind === kind) entries.splice(k, 1);
    for (const it of items || []) {
      if (!it || !it.label || typeof it.run !== "function") continue;
      entries.push({ kind, item: it, name: it.label, n: norm(it.label), full: norm(`${it.keys || ""} ${it.sub || ""}`), pop: 0,
        sub: it.sub || "", label: it.label, icon: it.icon, iconHtml: it.iconHtml || "", badge: it.badge || "" });
    }
  }

  let results = [];
  let sel = -1;

  function score(e, q) {
    if (e.abbr && e.abbr === q) return 0;
    if (e.n.startsWith(q)) return e.n === q ? 0 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.n.includes(q)) return 4;
    if (e.full.includes(q)) return 5;
    return -1;
  }

  function query(q) {
    q = norm(q);
    if (!q) return [];
    const out = [];
    for (const e of entries) {
      if (e.kind === "city" && opts.visible && !opts.visible(e.city)) continue;
      const s = score(e, q);
      if (s >= 0) out.push([s, e]);
    }
    out.sort((a, b) => a[0] - b[0] || rank(a[1]) - rank(b[1]) || b[1].pop - a[1].pop);
    return out.slice(0, MAX).map((x) => x[1]);
  }

  function position() {
    const r = input.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.top = r.bottom + 6 + "px";
    box.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) + "px";
    box.style.width = width + "px";
  }

  function render() {
    if (!results.length) {
      box.innerHTML = input.value.trim() ? `<div class="sr-empty">${esc(t("Nothing matches “{}”.", [input.value.trim()]))}</div>` : "";
      box.hidden = !input.value.trim();
      input.setAttribute("aria-expanded", String(!box.hidden));
      input.removeAttribute("aria-activedescendant");
      if (!box.hidden) position();
      return;
    }
    box.innerHTML = results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${e.kind === "state" ? icon("terrain", "🗺️", { size: 16 }) : e.kind === "city" ? icon("pop", "🏙️", { size: 16 }) : e.iconHtml || icon(e.icon || "search", "•", { size: 16 })}</span>
        <span class="sr-main"><b>${esc(e.label)}</b><span class="sr-sub">${esc(e.sub)}</span></span>
        <span class="sr-pop">${e.item ? e.badge : e.pop ? popShort(e.pop) : ""}</span></div>`)
      .join("");
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (sel >= 0) input.setAttribute("aria-activedescendant", `sr-${sel}`);
    else input.removeAttribute("aria-activedescendant");
    position();
  }

  function choose(i) {
    const e = results[i];
    if (!e) return;
    close();
    input.value = "";
    // The focus is left where it is (the search box): the caller moves it into the panel that opens, which lies
    // before the box in the tab order.
    if (e.item) {
      try { e.item.run(); } catch (err) { console.error("search result failed", err); }
      return;
    }
    opts.onPick(e.kind === "city" ? { kind: "city", city: e.city } : { kind: "state", index: e.index });
  }

  function close() {
    box.hidden = true;
    results = [];
    sel = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  // The sites offered are those of the selected fiscal year: when the year changes under an open list (the timeline
  // while the box has the focus), the list is asked again rather than left with the previous year's rows.
  function refresh() {
    if (box.hidden || !input.value.trim()) return;
    results = query(input.value);
    sel = results.length ? 0 : -1;
    render();
  }

  input.addEventListener("input", () => {
    results = query(input.value);
    sel = results.length ? 0 : -1;
    render();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      results = query(input.value);
      sel = results.length ? 0 : -1;
      render();
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      render();
      box.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results.length) choose(Math.max(0, sel));
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!box.hidden && input.value) { input.value = ""; close(); }
      else { close(); input.blur(); }
    }
  });
  input.addEventListener("blur", () => setTimeout(() => {
    if (document.activeElement !== input) close();
  }, 150));
  box.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus in the input
  box.addEventListener("click", (e) => {
    const it = e.target.closest(".sr-item");
    if (it) choose(+it.dataset.i);
  });
  box.addEventListener("pointermove", (e) => {
    const it = e.target.closest(".sr-item");
    if (it && +it.dataset.i !== sel) {
      sel = +it.dataset.i;
      box.querySelectorAll(".sr-item").forEach((x, i) => {
        x.classList.toggle("sel", i === sel);
        x.setAttribute("aria-selected", String(i === sel));
      });
    }
  });
  window.addEventListener("resize", () => !box.hidden && position());

  return {
    focus() {
      input.focus();
      input.select();
    },
    close() {
      close();
      input.blur();
    },
    refresh,
    query,
    register,
    get isOpen() { return document.activeElement === input || !box.hidden; },
  };
}
