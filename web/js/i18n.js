// Two languages: English (the source strings) and German.
//
// The data files carry both languages (…_de fields: lens names and descriptions, plant kinds, divisions,
// segments, eras, events, site and country names). Interface strings go through this module:
//   t("English")              → the German dictionary entry, or the English when there is none
//   t("Open {}", [name])      → a template: the dictionary may hold "Open {}" → "{} öffnen"
//   pick(row, "name")         → row.name_de in German, row.name otherwise (any field: label, title, text…)
// A DOM pass translates text nodes and the title / aria-label / placeholder attributes of everything that is
// inserted — exact strings first, then templates with {} placeholders — so modules written with English strings
// work in German without changes. A module that renders German itself marks its root data-lang-done; data that must
// not be touched sits in an element with translate="no", or with a lang of its own (see skipSelf).
// The language is the URL parameter lang=en|de (default: the browser's language when it is German, else English).
// Switching reloads the page with the new parameter, so every view keeps its state — it lives in the link.
let dict = {};
let exact = new Map(); // English → German, for strings without a placeholder
let templates = []; // [{parts: [literal, …], to: German template}] around each "{}", most literal text first
let byWord = new Map(); // first word of a template's literal start → [template]; templates starting with a {} are in freeStart
let freeStart = [];
let freeNeed = null; // a template of freeStart fits only a string that holds its first literal: all of them, as one test
let cache = new Map(); // English string → German or null
let lang = "en";
const originals = new WeakMap(); // element → {attr: {en: the English last seen, de: the German this pass wrote last}}
let observer = null;
const missing = new Set();
const report = new URLSearchParams(location.search).has("i18nReport");

export const getLang = () => lang;
export const isDe = () => lang === "de";

/** The language to start with: the link's lang parameter, else the browser's language when it is German. */
export function detectLang() {
  const forced = new URLSearchParams(location.search).get("lang");
  if (forced === "en" || forced === "de") return forced;
  const langs = [...(navigator.languages || []), navigator.language || ""];
  return langs.some((l) => /^de\b/i.test(l)) ? "de" : "en";
}

/** A link to the same view in the other language (everything after "?" is kept; only lang changes). */
export function langUrl(next) {
  const url = new URL(location.href);
  url.searchParams.set("lang", next);
  return url.href;
}

const fill = (template, args) => template.split("{}").flatMap((part, i) => (i ? [String(args[i - 1] ?? ""), part] : [part])).join("");

function compile() {
  exact = new Map(Object.entries(dict).filter(([k]) => !k.includes("{}")));
  // A template that begins and ends with {} matches a fragment inside any text ("{} of {}" took "City of Belgrade");
  // those are for t() from code only.
  const loose = (k) => k.startsWith("{}") && k.endsWith("{}");
  templates = Object.keys(dict).filter((k) => k.includes("{}") && !loose(k)).map((k) => ({ parts: k.split("{}"), to: dict[k], weight: k.replace(/\{\}/g, "").length }));
  templates.sort((a, b) => b.weight - a.weight);
  byWord = new Map();
  freeStart = [];
  for (const t of templates) {
    const head = t.parts[0];
    let list = freeStart;
    if (head.trim().length >= 2) {
      const word = head.trimStart().split(" ")[0].slice(0, 14);
      if (!byWord.has(word)) byWord.set(word, []);
      list = byWord.get(word);
    }
    list.push(t);
  }
  cache.clear();
  // A template that starts with {} fits only a string that holds its first literal somewhere ("{} sites" needs
  // " sites"): one test for all those literals spares the dozens of attempts for most strings that miss.
  const lits = new Set(freeStart.map((t) => t.parts[1]));
  freeNeed = lits.has("") ? null : new RegExp([...lits].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"));
}

/** The arguments a template's {} take in `key`, or null when it does not fit: each literal in turn, by indexOf — no
 *  regular expression, so a long string can never make this slow. */
function fit(t, key) {
  const parts = t.parts;
  let pos = parts[0].length;
  if (pos > key.length || !key.startsWith(parts[0])) return null;
  // A {} stands for a number, a name or a short list. In a longer string the literals must carry a fair share of it,
  // or a loose template such as "{} of {}" would seize whole sentences ("… geography von the EU …").
  if (key.length > 60 && t.weight < key.length * 0.2) return null;
  const args = [];
  for (let i = 1; i < parts.length; i++) {
    const lit = parts[i];
    const at = lit ? key.indexOf(lit, pos + 1) : i === parts.length - 1 ? key.length : pos + 1;
    if (at < 0) return null;
    const arg = key.slice(pos, at);
    if (arg.length > 60) return null;
    args.push(arg);
    pos = at + lit.length;
  }
  return pos === key.length ? args : null;
}

/** The template with the most literal text that fits the whole string, and its arguments. */
function matchTemplate(key) {
  if (key.length > 400) return null; // long passages are translated as exact entries only
  const first = (list) => { for (const t of list) { const args = fit(t, key); if (args) return { to: t.to, args, weight: t.weight }; } return null; };
  const a = freeNeed && !freeNeed.test(key) ? null : first(freeStart), b = first(byWord.get(key.trimStart().split(" ")[0].slice(0, 14)) || []);
  return a && (!b || a.weight > b.weight) ? a : b;
}

function lookup(en) {
  if (cache.has(en)) return cache.get(en);
  let out = exact.get(en) ?? null;
  if (out == null && templates.length) {
    const hit = matchTemplate(en);
    if (hit) out = fill(hit.to, hit.args);
  }
  cache.set(en, out);
  return out;
}

/** The "English" string in the interface language. `args` fill the {} placeholders of a template. */
export function t(en, args = []) {
  if (lang !== "de") return fill(en, args);
  if (Object.prototype.hasOwnProperty.call(dict, en)) return fill(dict[en], args); // en is itself a template: args fill it
  const out = lookup(en);
  if (out != null) return out;
  if (report) missing.add(en);
  return fill(en, args);
}

/** A number the way the interface language writes it (4,988 or 4.988). */
export const nf = (n, digits = 0) => (Number.isFinite(n) ? Number(n).toLocaleString(lang === "de" ? "de-DE" : "en-US", { maximumFractionDigits: digits }) : "–");

/** A data row's bilingual field: `name` in English, `name_de` in German (falling back to the English). */
export function pick(row, key = "name", which = lang) {
  if (!row) return "";
  const de = row[`${key}_de`];
  return which === "de" && de ? de : row[key] ?? "";
}

/** A data row's bilingual field written as `key_en` / `key_de` (the timeline's events), in the interface language. */
export const bi = (row, key) => (isDe() ? row?.[`${key}_de`] || row?.[`${key}_en`] : row?.[`${key}_en`]) || "";

const TRANSLATED_ATTRS = ["title", "aria-label", "placeholder", "alt", "data-tip"];
const SKIP_TAGS = new Set(["PRE", "CODE", "KBD", "TEXTAREA", "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
// Whether an element itself closes its subtree to the pass. Three marks do that, and a closed subtree is not visited
// at all: data-lang-done (a module that renders German itself), translate="no" (a name, a text of the data the pass
// must not touch), and a lang of its own other than the interface's — text that exists in one language only, such as
// a release title in English: it is final, not English waiting for a translation, and without the mark a short one
// could end in a template ("… founded" → "… gegründet"). The same lang is what assistive technology needs.
function skipSelf(el, attrs = el.hasAttributes()) {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (!attrs) return false;
  if (el.hasAttribute("data-lang-done") || el.getAttribute("translate") === "no") return true;
  const l = el.getAttribute("lang");
  return !!l && l.trim().toLowerCase().split("-")[0] !== lang;
}
let closed = new Map(); // element → whether an ancestor closes it to the pass; kept for one observer callback
/** Whether an element lies in a subtree that an ancestor closed (its own mark is asked separately). The document does
 *  not change between the records of one callback, so the answer is kept per element: the hundreds of nodes a mount
 *  adds under one parent ask once, not each for the whole chain of their ancestors. */
function closedAbove(el) {
  const p = el.parentElement;
  if (!p) return false;
  let hit = closed.get(p);
  if (hit === undefined) closed.set(p, (hit = skipSelf(p) || closedAbove(p)));
  return hit;
}
const isClosed = (el) => !!el && (skipSelf(el) || closedAbove(el));
const LETTERS = /[A-Za-z]{2}/; // a string without two letters in a row has no entry: translateValue asks the same

const translateValue = (en) => {
  const key = en?.trim();
  if (!key || !LETTERS.test(key)) return null;
  const out = lookup(key);
  if (out == null && report) missing.add(key);
  return out;
};

function translateElement(el) {
  if (isClosed(el)) return;
  if (el.hasAttributes()) translateAttrs(el);
}

/** The five attributes of an element that has attributes (the caller asked). */
function translateAttrs(el) {
  for (const a of TRANSLATED_ATTRS) {
    const v = el.getAttribute(a);
    if (v == null || !v.trim()) continue;
        let orig = originals.get(el);
    if (!orig) originals.set(el, (orig = {}));
    const o = (orig[a] ??= { en: v, de: null });
    // The attribute shows something else than this pass wrote last: the code set a new text, which is the new
    // original (a button whose label changes with the state must not stay at its first translation).
    if (v !== o.de) o.en = v;
    const hit = translateValue(o.en);
    if (hit != null) {
      if (v !== hit) el.setAttribute(a, hit);
      o.de = hit;
    } else if (v === o.de && o.en !== v) {
      el.setAttribute(a, o.en); // the new text has no entry: show it as it is
      o.de = null;
    }
  }
}

const written = new WeakMap(); // text node → the German last written into it

/** One text node of a subtree that is open to the pass (the walk has seen to that); `raw` is its nodeValue. */
function writeText(node, raw) {
  if (written.get(node) === raw) return; // the observer's echo of our own assignment
  const hit = translateValue(raw);
  // An entry that maps a word to itself must not rewrite the node: the assignment would fire this observer again.
  if (hit == null || hit === raw.trim()) return;
  // Keep the whitespace around the text: it carries the layout of inline elements.
  node.nodeValue = `${raw.match(/^\s*/)[0]}${hit}${raw.match(/\s*$/)[0]}`;
  written.set(node, node.nodeValue);
}

function translateText(node) {
  const raw = node.nodeValue, parent = node.parentElement;
  if (!LETTERS.test(raw) || !parent || isClosed(parent)) return; // blank or letterless text is never translated
  writeText(node, raw);
}

/** The subtree of an element that is open to the pass (the root was asked for its ancestors): the element's
 *  attributes, then its children in order. A child that carries a mark is not entered — where every node, text
 *  nodes included, used to ask for all its ancestors (Element.closest with an eleven-part selector). */
function walk(el) {
  const attrs = el.hasAttributes();
  if (skipSelf(el, attrs)) return;
  if (attrs) translateAttrs(el);
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === Node.TEXT_NODE) {
      const raw = n.nodeValue;
      if (LETTERS.test(raw)) writeText(n, raw); // blank or letterless text is never translated
    } else if (n.nodeType === Node.ELEMENT_NODE) walk(n);
  }
}

function apply(root) {
  if (lang !== "de") return;
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (root.nodeType === Node.ELEMENT_NODE && !closedAbove(root)) walk(root);
}

/** Set the language, load the dictionary and start translating. Call before anything renders. */
export async function initI18n() {
  lang = detectLang();
  document.documentElement.lang = lang;
  if (report) Object.assign(window, { __i18nMissing: missing, __i18nDict: dict }); // also in English: the crawl reads it
  if (lang !== "de") return;
  try {
    const r = await fetch("data/i18n.json", { cache: "no-store" });
    dict = r.ok ? await r.json() : {};
  } catch {
    dict = {};
  }
  if (!dict || typeof dict !== "object") dict = {};
  compile();
  // The tab's title and the link previews' descriptions are English in index.html, and the pass only walks the body.
  for (const el of document.head.querySelectorAll("title, meta[name='description'], meta[property='og:description'], meta[name='twitter:description']")) {
    const hit = translateValue(el.tagName === "META" ? el.getAttribute("content") : el.textContent);
    if (hit == null) continue;
    if (el.tagName === "META") el.setAttribute("content", hit);
    else document.title = hit;
  }
  observer = new MutationObserver((records) => {
    closed = new Map(); // what the last callback found was true of the document before these records
    for (const rec of records) {
      if (rec.type === "attributes") translateElement(rec.target);
      else if (rec.type === "characterData") translateText(rec.target);
      else rec.addedNodes.forEach((n) => apply(n));
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: TRANSLATED_ATTRS });
  apply(document.body);
  if (report) window.__i18nDict = dict;
}
