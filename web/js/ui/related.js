// "Related": links from one thing in the app to the others that answer the same question — a lens to its Library
// datasets, advisor and Boardroom role, a dataset to the lens that maps it, a panel to its themes. The links come
// from the themes of web/data/europe/topics.json (pipeline/build/topics.py checks every id).
//
//   relatedSlot(kind, id, {only, title})  html: the links of one thing (kind lens | dataset | advisor | role | pedia |
//                                          place), or an empty slot that fills itself once the files have loaded
//   relatedMembers(kind, id) → [{kind, id}] the things that share a theme with it, best first
//   memberInfo(kind, id) → {label, origin, icon} | null
//   installRelated(app)                    loads the files and answers clicks on any link ([data-rel])
//   openRelated(kind, id)                  what a click does (the Explore hub uses it too)
import { esc } from "../format.js";
import { bi, isDe, pick, t } from "../i18n.js";
import { originBadge } from "./provenance.js";
import { icon } from "./icon.js";

let app = null;
const files = { topics: null, library: null, board: null };
// The order links are offered in: what changes the map first, then where the numbers are.
const ORDER = ["lens", "advisor", "role", "dataset", "pedia", "topic"];
const FIELD = { lens: "lenses", dataset: "datasets", advisor: "advisors", role: "roles", pedia: "pedia", place: "places" };
const KIND_ICON = { lens: "layers", dataset: "book", advisor: "g-people", role: "g-people", pedia: "pedia", topic: "map" };

export const topics = () => files.topics?.topics || [];
export const topicById = (id) => topics().find((tp) => tp.id === id) || null;
export const libraryIndex = () => files.library;
export const boardFile = () => files.board;

/** The themes a thing belongs to (ids). */
export const topicsOf = (kind, id) => files.topics?.index?.[kind]?.[id] || [];

/** The members of a theme as [{kind, id}], in ORDER. */
export function membersOf(tp) {
  const out = [];
  for (const kind of ORDER) if (FIELD[kind]) for (const id of tp[FIELD[kind]] || []) out.push({ kind, id });
  return out;
}

export function relatedMembers(kind, id) {
  const seen = new Set([`${kind}:${id}`]);
  const found = [];
  for (const tid of topicsOf(kind, id)) {
    const tp = topicById(tid);
    if (!tp) continue;
    for (const m of membersOf(tp)) {
      const key = `${m.kind}:${m.id}`;
      if (seen.has(key) || m.kind === "place") continue;
      seen.add(key);
      found.push(m);
    }
  }
  return found.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** A member's label, origin and icon in the interface language; null when the app does not have it (yet). */
export function memberInfo(kind, id) {
  if (kind === "lens") {
    const l = app?.lensById?.get(id);
    return l ? { label: pick(l, "name"), origin: l.origin, icon: "layers" } : null;
  }
  if (kind === "dataset") {
    const d = files.library?.datasets?.find((x) => x.id === id);
    return d ? { label: bi(d, "title"), origin: d.origin, icon: "pedia" } : null;
  }
  if (kind === "advisor") {
    const a = app?.advisors?.list?.find((x) => x.id === id);
    return a ? { label: (isDe() && a.name_de) || a.name, origin: a.origin, icon: "g-people", color: a.color } : null;
  }
  if (kind === "role") {
    if (!app?.board) return null; // a view of the Europe map: not offered where it is not installed
    const r = (app.board.roles?.length ? app.board.roles : files.board?.roles || []).find((x) => x.id === id);
    return r ? { label: bi(r, "name"), origin: "mixed", icon: "g-people" } : null;
  }
  if (kind === "pedia") return app?.pedia?.pages?.().includes(id) ? { label: t(id), origin: null, icon: "pedia" } : null; // a page of this scene's Almanac
  if (kind === "topic") {
    const tp = topicById(id);
    return tp ? { label: bi(tp, "name"), origin: null, icon: "search" } : null;
  }
  return null;
}

const KIND_NAME = { lens: "Lens", dataset: "Library", advisor: "Advisor", role: "Boardroom", pedia: "Almanac", topic: "Theme" };
export const kindName = (kind) => t(KIND_NAME[kind] || kind);

/** One link as a button. */
export function chip(kind, id, { withKind = true } = {}) {
  const m = memberInfo(kind, id);
  if (!m) return "";
  const what = withKind ? `<span class="rel-k">${esc(kindName(kind))}</span>` : "";
  return `<button type="button" class="rel-chip rel-${kind}" data-rel="${kind}" data-rel-id="${esc(id)}" title="${esc(`${kindName(kind)}: ${m.label}`)}">${icon(KIND_ICON[kind] || "search", "•", { size: 12 })}${what}<span class="rel-l">${esc(m.label)}</span>${m.origin ? originBadge(m.origin, { size: 12 }) : ""}</button>`;
}

function slotInner(kind, id, { only = null, title = "Related", max = 9, themes = true } = {}) {
  if (!files.topics) return null;
  const tids = topicsOf(kind, id);
  let ms = relatedMembers(kind, id);
  if (only) ms = ms.filter((m) => only.includes(m.kind)).sort((a, b) => only.indexOf(a.kind) - only.indexOf(b.kind)); // the order `only` gives first
  ms = ms.filter((m) => memberInfo(m.kind, m.id)).slice(0, max);
  const th = themes ? tids.map((tid) => chip("topic", tid)).join("") : "";
  if (!ms.length && !th) return "";
  return `${title ? `<div class="rel-h">${esc(t(title))}</div>` : ""}<div class="rel-chips">${th}${ms.map((m) => chip(m.kind, m.id)).join("")}</div>`;
}

/** The links of one thing, as html. Before the themes have loaded it is an empty slot that fills itself. */
export function relatedSlot(kind, id, opts = {}) {
  const inner = slotInner(kind, id, opts);
  const data = `data-rel-for="${esc(kind)}:${esc(id)}" data-rel-opts="${esc(JSON.stringify(opts))}"`;
  return `<div class="rel" ${data}${inner ? "" : " hidden"}>${inner || ""}</div>`;
}

function fillSlots(root = document) {
  root.querySelectorAll("[data-rel-for]").forEach((el) => {
    const [kind, ...rest] = el.dataset.relFor.split(":");
    let opts = {};
    try { opts = JSON.parse(el.dataset.relOpts || "{}"); } catch { /* keep the defaults */ }
    const inner = slotInner(kind, rest.join(":"), opts);
    if (inner == null) return;
    el.innerHTML = inner;
    el.hidden = !inner;
  });
}

/** What following a link does. */
export function openRelated(kind, id) {
  if (!app) return false;
  if (kind === "lens") { app.setLens(id); return true; }
  if (kind === "dataset") { app.advisors?.open("library", { dataset: id }); return true; }
  if (kind === "advisor") { app.advisors?.open(id); return true; }
  if (kind === "role") { app.board?.open(id); return true; }
  if (kind === "pedia") { app.pedia?.open(id); return true; }
  if (kind === "topic") { app.explore?.open("themes", id); return true; }
  return false;
}

export function installRelated(theApp) {
  app = theApp;
  const load = (name) => app.loadData(name).then((d) => { files[name] = d; fillSlots(); return d; }, () => null);
  // The Boardroom's file is read where the Boardroom is installed (a view of the Europe map).
  const ready = Promise.all((app.scene?.statistics === false ? ["topics", "library"] : ["topics", "library", "board"]).map(load));
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-rel]");
    if (!b || !b.dataset.relId) return;
    e.preventDefault();
    openRelated(b.dataset.rel, b.dataset.relId);
  });
  // A Boardroom that loads its roles later, or an advisor list that arrives with its extension, renames the links.
  app.on("extensions", () => fillSlots());
  return ready;
}

export { fillSlots as refreshRelated };
