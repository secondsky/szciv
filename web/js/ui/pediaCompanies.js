// The Almanac page "Group companies and ownership": who holds what at the top of the Group, the list of shareholdings of
// Südzucker AG (§ 313 (2) / § 285 HGB) and AGRANA's own list — in English and German, from europe/entities.json
// (pipeline/build/entities.py). The host inserts companiesHtml(data) into the Almanac's body and then calls
// wireCompanies(body), which wires the filter and nothing else. Every piece of data goes through esc(). The page renders
// both languages itself, so its root carries data-lang-done and the translating pass leaves it alone.
import { decimal, esc, num } from "../format.js";
import { bi, getLang } from "../i18n.js";
import { icon } from "./icon.js";
import { divisionName, segmentName, srcLinks } from "./site.js";

const de = () => getLang() === "de";
const DASH = "–";
const L = (en, german) => (de() ? german : en);
const h2 = (ic, fb, en, german) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(L(en, german))}</span></h2>`;
const h4 = (en, german) => `<h4>${esc(L(en, german))}</h4>`;
// Interface text only — never data; it may hold <b> and <i>.
const P = (en, german) => `<p>${de() ? german : en}</p>`;
const tip = (text) => (text ? ` title="${esc(text)}"` : "");
// A dagger that carries a note of the research: as its tooltip, and as text a screen reader reaches.
const noteMark = (note) => (note ? ` <span class="pc-note"${tip(note)}>†<span class="pc-sr"> ${esc(L("Note of the research: ", "Notiz der Recherche: "))}${esc(note)}</span></span>` : "");

// What the data names in English — the lists' own headings, classes and footnotes — said in the interface language.
const SECTION = {
  I: ["Affiliated companies", "Verbundene Unternehmen"],
  II: ["Joint ventures / associated companies", "Gemeinschaftsunternehmen / assoziierte Unternehmen"],
  III: ["Companies of minor importance and other investments > 20 %", "Unternehmen von untergeordneter Bedeutung"],
};
const CLASS = { affiliated: ["affiliated", "verbunden"], associated: ["associated", "assoziiert"], other_participation: ["other participation", "sonstige Beteiligung"] };
const CATEGORY = {
  "Fully consolidated subsidiaries": ["Fully consolidated subsidiaries", "Voll konsolidierte Tochterunternehmen"],
  "Non-consolidated subsidiaries": ["Non-consolidated subsidiaries", "Nicht konsolidierte Tochterunternehmen"],
  "Equity-accounted joint ventures": ["Equity-accounted joint ventures", "Nach der Equity-Methode bewertete Gemeinschaftsunternehmen"],
};
// [English, German, mark]; the numbers are those of the lists' footnotes.
const FLAG = {
  hgb_264_3: ["Exemption pursuant to § 264 (3) HGB", "Befreiung gemäß § 264 Abs. 3 HGB", "¹"],
  voting_majority: ["Voting majority", "Stimmrechtsmehrheit", "²"],
  latest_figures: ["Figures of the latest available financial statements", "Abschlussdaten des letzten verfügbaren Abschlusses", "⁴"],
  result_transferred: ["Result after tax transferred to the parent under a profit-and-loss transfer agreement", "Ergebnis nach Steuern unter einem Ergebnisabführungsvertrag an die Muttergesellschaft abgeführt", "∗"],
};
const flagMark = (id) => `<span class="pc-flag"${tip(L(FLAG[id][0], FLAG[id][1]))}>${FLAG[id][2]}</span>`;
const say = (table, key) => (table[key] ? L(...table[key]) : key || DASH);
// "315 of 315 companies" / "315 von 315 Unternehmen" — how many rows the filter shows.
const tally = (shown, total) => L(`${shown} of ${total} companies`, `${shown} von ${total} Unternehmen`);

const MONTH = { en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"] };
const SHORT = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], de: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"] };

/** "2026-02-28" → "28 Feb 2026" / "28. Feb. 2026"; "2006-06" → "June 2006" / "Juni 2006"; a year or anything else as it is. */
function day(value) {
  const m = /^([0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?$/.exec(String(value ?? ""));
  if (!m) return value == null || value === "" ? DASH : String(value);
  const [, year, month, date] = m;
  if (date) return de() ? `${+date}. ${SHORT.de[+month - 1]}. ${year}` : `${+date} ${SHORT.en[+month - 1]} ${year}`;
  return month ? `${MONTH[de() ? "de" : "en"][+month - 1]} ${year}` : year;
}

/** The date a holding is stated for: "until 3 Jul 2025" / "bis 3. Jul. 2025". */
function dated(value) {
  const m = /^until\s+(.+)$/i.exec(String(value ?? ""));
  return m ? L("until ", "bis ") + day(m[1]) : day(value);
}

/** A stake as the lists print it, with two decimals: 64,93 % in German, 64.93% in English; their "<" and ">" are kept. */
function pct(value, printed) {
  if (value == null || !Number.isFinite(Number(value))) return DASH;
  const sign = /^[<>]/.exec(printed || "")?.[0] || "";
  return `${sign && de() ? `${sign} ` : sign}${decimal(Number(value).toFixed(2))}${de() ? "\u202f%" : "%"}`;
}

/** How much is held: the number, or the words a report states a stake in ("50 minus one share"). */
const stakeText = (value, printed) => (value == null && printed ? esc(printed) : pct(value, printed));

/** The page of a report as the data prints it: "37", or "260 (PDF page)" / "260 (PDF-Seite)". */
function page(value) {
  if (value == null || value === "") return "";
  return `<span class="pc-mut">${esc(L("p. ", "S. "))}${esc(String(value).replace(" (PDF page)", L(" (PDF page)", " (PDF-Seite)")))}</span>`;
}

/** A table's source cell: the numbered link, the page of the report under it. */
const source = (url, pg) => srcLinks([url], "p-src", 1) + (pg == null || pg === "" ? "" : `<br>${page(pg)}`);

const colgroup = (widths) => `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join("")}</colgroup>`;

// Dark panels on the Almanac's parchment: gold headings, a muted secondary line, tables that scroll sideways only when
// the body is narrower than the table (their first column stays put).
const CSS = `
.pc{color:#efe4c6}
.pc p{margin:6px 0 10px}
.pc-mut{color:#b9ab88;font-size:11px}
.pc-note{color:#c9a45c;cursor:help}
.pc-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.pc-flag{color:#c9a45c;font-size:11px;line-height:0;vertical-align:super}
.pc-tag{display:inline-block;font-size:10px;line-height:1.4;color:#c9a45c;border:1px solid rgba(201,164,92,.45);border-radius:8px;padding:0 6px;margin-left:6px;white-space:nowrap;vertical-align:1px}
.pc-foot{margin-top:22px;color:#b9ab88;font-size:12px}
.pc-foot b{color:#efe4c6}
.pc-tree,.pc-kids,.pc-lines{list-style:none;margin:0;padding:0}
.pc-tree .pc-box{background:#16212e;border:1px solid rgba(201,164,92,.35);border-radius:6px;padding:7px 10px;margin-top:6px}
.pc-tree .pc-kids{margin:6px 0 2px 12px;padding-left:12px;border-left:1px solid rgba(201,164,92,.35)}
.pc-lines{margin-top:4px}
.pc-lines li{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;font-size:12px;padding:2px 0}
.pc-pct{color:#ecd08e;font-variant-numeric:tabular-nums;white-space:nowrap}
.pc-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:8px 0 4px}
.pc-filter{flex:1 1 180px;max-width:260px;background:#0f1822;color:#efe4c6;border:1px solid rgba(201,164,92,.45);border-radius:4px;padding:5px 8px;font:12px var(--sans,sans-serif)}
.pc-filter::placeholder{color:#b9ab88}
.pc-filter:focus-visible{border-color:#ecd08e}
.pc-count,.pc-empty,.pc-legend{color:#b9ab88;font-size:12px}
.pc-empty{margin:4px 0}
.pc-legend{font-size:11px;margin:2px 0 14px}
.pc-sec{margin:10px 0 16px}
.pc-sec>summary{cursor:pointer;color:#ecd08e;font-family:var(--serif,Georgia,serif);font-size:14px;letter-spacing:.04em;line-height:1.4;padding:4px 0}
.pc-sec>summary .pc-mut{font-family:var(--sans,sans-serif);letter-spacing:0;margin-left:8px}
.pc-scroll{overflow-x:auto}
.pc-tab{table-layout:fixed;min-width:700px}
.pc-tab td,.pc-tab th{overflow-wrap:break-word}
.pc-tab td:first-child,.pc-tab th:first-child{position:sticky;left:0;z-index:1}
.pc-tab thead th{background:#16212e}
.pc-tab tbody td{background:#16212e}
.pc-tab tbody tr:nth-child(even) td{background:#182534}
.pc-tab tbody tr:hover td{background:#202f41}
.pc-tab .pc-act{color:#cdbb97;font-size:11px}
.pc-tab .pc-grp td{color:#ecd08e;font-family:var(--serif,Georgia,serif);letter-spacing:.06em;padding-top:10px}
/* A source link is named after its host ("de.wikipedia.org"); it wraps inside the narrow columns. */
.pc .p-src{overflow-wrap:anywhere}
`;

/** The ownership structure as an indented tree of what its rows say: a row's `held` hangs under the first company already
 *  drawn that is named like its `holder`; a holder not seen before starts a new root. Nothing is drawn beyond the rows. */
function treeHtml(rows) {
  const roots = [], byName = new Map();
  for (const r of rows || []) {
    let holder = byName.get(r.holder);
    if (!holder) {
      holder = { name: r.holder, lines: [], held: [] };
      byName.set(r.holder, holder);
      roots.push(holder);
    }
    let child = holder.held.find((c) => c.name === r.held);
    if (!child) {
      child = { name: r.held, lines: [], held: [] };
      holder.held.push(child);
      if (!byName.has(r.held)) byName.set(r.held, child); // the first company of that name is where others' stakes in it hang
    }
    child.lines.push(r);
  }
  const line = (r) => {
    const bits = [];
    if (r.pct_direct != null || r.pct_direct_as_printed) bits.push(`<span class="pc-pct">${stakeText(r.pct_direct, r.pct_direct_as_printed)}</span><span class="pc-mut">${esc(L("direct", "direkt"))}</span>`);
    if (r.pct_indirect != null) bits.push(`<span class="pc-pct">${pct(r.pct_indirect)}</span><span class="pc-mut">${esc(L("indirect", "indirekt"))}</span>`);
    bits.push(`<span class="pc-mut">${esc(L("as of", "Stand"))} ${esc(day(r.as_of))}</span>`, srcLinks([r.source_url], "p-src", 1), page(r.page));
    return `<li>${bits.join("")}${noteMark([r.note, r.quote].filter(Boolean).join("\n"))}</li>`;
  };
  const node = (n) => `<li><div class="pc-box"><span class="pc-name">${esc(n.name)}</span>${n.lines.length ? `<ul class="pc-lines">${n.lines.map(line).join("")}</ul>` : ""}</div>${
    n.held.length ? `<ul class="pc-kids">${n.held.map(node).join("")}</ul>` : ""}</li>`;
  return roots.length ? `<ul class="pc-tree">${roots.map(node).join("")}</ul>` : "";
}

/** The holdings the reports state beyond the tree: one row each, with its date and sources. */
function ownershipHtml(rows) {
  const head = de() ? ["Unternehmen", "Gehalten von", "Anteil", "Stichtag", "Quelle"] : ["Company", "Held by", "Stake", "As of", "Source"];
  return `<div class="pc-scroll"><table class="pc-tab" style="min-width:560px">${colgroup([28, 26, 12, 18, 16])}<thead><tr>${head.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((o) => `<tr><td><b>${esc(o.company)}</b>${noteMark(o.note)}</td><td>${esc(o.parent || DASH)}</td><td class="num pc-pct">${pct(o.stake_pct)}</td><td>${esc(dated(o.as_of))}</td>` +
      `<td class="pc-n">${srcLinks(o.source_urls, "p-src", 2)}${o.confidence === "likely" ? `<br><span class="pc-mut">${esc(L("likely", "wahrscheinlich"))}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

/** One row of the list of shareholdings. Under the name: the seat (town · country) and segment › division — the Almanac's
 *  body is narrow, and so every column fits without scrolling. */
function entityRow(e, byId) {
  const parent = byId.get(e.parent_id);
  const flags = e.flags || [];
  const marks = flags.filter((f) => FLAG[f] && f !== "result_transferred").map(flagMark).join("");
  const tag = e.list_section !== "I" && e.class ? `<span class="pc-tag">${esc(say(CLASS, e.class))}</span>` : "";
  const seat = [(de() && e.town_de) || e.town, bi(e, "country") || e.country].filter(Boolean).join(" · ");
  const branch = [e.segment && segmentName(e.segment), e.division && divisionName(e.division)].filter(Boolean).join(" › ");
  const result = e.result_after_tax_mio_eur == null && flags.includes("result_transferred") ? flagMark("result_transferred") : num(e.result_after_tax_mio_eur, 3);
  return `<tr class="pc-row"><td><b>${esc(e.name)}</b>${e.shortcut ? ` <span class="pc-mut">${esc(e.shortcut)}</span>` : ""}${marks}${tag}${noteMark(e.note)}<br>` +
    `<span class="pc-mut">${esc(seat || DASH)}${branch ? `<br>${esc(branch)}` : ""}</span></td>` +
    `<td${parent ? tip(parent.name) : ""}>${esc(parent ? parent.shortcut || parent.name : e.parent || DASH)}</td>` +
    `<td class="num pc-pct">${pct(e.ownership_pct, e.ownership_pct_as_printed)}</td>` +
    `<td class="pc-act"${de() && !e.activity_de && e.activity ? ' lang="en"' : ""}>${esc((de() && e.activity_de) || e.activity || DASH)}</td>` +
    `<td class="num">${num(e.equity_mio_eur, 3)}</td><td class="num">${result}</td>` +
    `<td class="pc-n">${source(e.source_url, e.page)}</td></tr>`;
}

/** The list of shareholdings, one folded section per list section and date: the latest list lies open, earlier lists are
 *  folded. `latest` is the file's as_of. */
function shareholdingsHtml(list, latest) {
  const byId = new Map(list.map((e) => [e.id, e]));
  const groups = new Map();
  for (const e of list) {
    const key = `${e.as_of}|${e.list_section}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  // The latest date first, then by list section.
  const keys = [...groups.keys()].sort((a, b) => b.split("|")[0].localeCompare(a.split("|")[0]) || a.split("|")[1].localeCompare(b.split("|")[1]));
  // The unit of the two figures stands in the introduction; the columns are too narrow for it.
  const head = de() ? ["Unternehmen", "Mutter\u00adgesellschaft", "Anteil", "Aktivität", "Eigen\u00adkapital", "Ergebnis nach Steuern", "Quelle"]
                     : ["Company", "Parent", "Stake", "Activity", "Equity", "Result after tax", "Source"];
  const table = (rows) => `<div class="pc-scroll"><table class="pc-tab">${colgroup([24, 12, 11, 22, 11, 11, 9])}<thead><tr>${head.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((e) => entityRow(e, byId)).join("")}</tbody></table></div>`;
  const sections = keys.map((key) => {
    const [asOf, section] = key.split("|");
    const rows = groups.get(key), stake = rows.filter((e) => e.ownership_pct != null).length;
    const title = `${section}. ${say(SECTION, section)}`;
    const open = asOf === latest;
    return `<details class="pc-sec"${open ? " open data-open" : ""}><summary>${esc(open ? title : L(`List of ${day(asOf)} · ${title}`, `Liste vom ${day(asOf)} · ${title}`))}` +
      `<span class="pc-mut">${esc(L(`${rows.length} companies · ${stake} with a stake`, `${rows.length} Unternehmen · ${stake} mit Anteil`))}</span></summary>${table(rows)}</details>`;
  }).join("");
  const legend = ["hgb_264_3", "voting_majority", "latest_figures", "result_transferred"].map((f) => `${FLAG[f][2]} ${esc(L(FLAG[f][0], FLAG[f][1]))}`).join(" · ");
  return `<div class="pc-list">${sections}<p class="pc-legend">${legend} · † ${esc(L("Note of the research — hover over the mark", "Notiz der Recherche — mit dem Mauszeiger auf das Zeichen zeigen"))}</p></div>`;
}

/** AGRANA's own list: the stakes at the reporting date and a year earlier, in the report's order and groups. */
function agranaHtml(rows, asOf) {
  const year = +String(asOf).slice(0, 4);
  const now = day(asOf), before = day(`${year - 1}${String(asOf).slice(4)}`); // the list prints both dates a year apart
  const t = (x) => `<th scope="col">${esc(x)}</th>`;
  const pair = (x) => `<th scope="colgroup" colspan="2">${esc(x)}</th>`;
  const head = de() ? ["Unternehmen", "Sitz", "Land", "Direkt", "Indirekt", "Direkt", "Indirekt", "Quelle"] : ["Company", "Registered office", "Country", "Direct", "Indirect", "Direct", "Indirect", "Source"];
  const body = rows.map((r, i) => {
    const first = !i || rows[i - 1].category !== r.category;
    const group = first ? `<tr class="pc-grp"><td colspan="8">${esc(r.category ? say(CATEGORY, r.category) : L("The parent company", "Die Muttergesellschaft"))}</td></tr>` : "";
    // The report's group headings ("AGRANA-STUDEN group") are the report's own words; only the word "group" is translated.
    return group + `<tr><td><b>${esc(r.company)}</b>${r.group ? `<br><span class="pc-mut">${esc(r.group.replace(/ group$/, L(" group", "-Gruppe")))}</span>` : ""}${noteMark(r.note)}</td><td>${esc(r.registered_office || DASH)}</td><td>${esc(bi(r, "country") || r.country_name || r.country || DASH)}</td>` +
      `<td class="num pc-pct">${pct(r.direct_pct)}</td><td class="num pc-pct">${pct(r.indirect_pct)}</td><td class="num pc-pct">${pct(r.direct_pct_prev)}</td><td class="num pc-pct">${pct(r.indirect_pct_prev)}</td>` +
      `<td class="pc-n">${source(r.source_url, r.page)}</td></tr>`;
  }).join("");
  // Two header rows: the first three columns and the last span both; each date heads its two columns.
  const wide = (x) => `<th scope="col" rowspan="2">${esc(x)}</th>`;
  return `<div class="pc-scroll"><table class="pc-tab">${colgroup([22, 16, 12, 9.5, 9.5, 9.5, 9.5, 12])}<thead><tr>${wide(head[0])}${wide(head[1])}${wide(head[2])}${pair(now)}${pair(before)}${wide(head[7])}</tr>` +
    `<tr>${t(head[3])}${t(head[4])}${t(head[5])}${t(head[6])}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** The page as an HTML string for the Almanac, in the interface language. The Almanac hands over its data registry, where
 *  `entities` is the file europe/entities.json; the file itself is accepted as well. */
export function companiesHtml(data) {
  const file = Array.isArray(data?.entities) ? data : data?.entities || {};
  const list = file.entities, agrana = file.shareholdings_agrana, ownership = file.ownership, structure = file.ownership_structure;
  const title = h2("g-people", "🏛️", "Group companies and ownership", "Konzerngesellschaften und Beteiligungen");
  if (!Array.isArray(list) || !list.length) {
    return `${title}<p class="muted">${esc(L("This data build has no list of shareholdings.", "Dieser Datenbestand hat keine Beteiligungsliste."))}</p>`;
  }
  const asOf = file.as_of ?? list[0].as_of;
  const start = esc(tally(list.length, list.length)), filterLabel = esc(L("Filter companies", "Unternehmen filtern"));
  const own = (Array.isArray(structure) && structure.length) || (Array.isArray(ownership) && ownership.length);
  const ownershipPart = !own ? "" : h4("Ownership structure", "Beteiligungsstruktur") +
    P("Every line under a company states how much the company above it holds, as of which date and in which report. Only what the reports say is drawn.",
      "Jede Zeile unter einem Unternehmen sagt, wie viel das darüberstehende Unternehmen hält, zu welchem Stichtag und in welchem Bericht. Gezeichnet ist nur, was die Berichte sagen.") + treeHtml(structure) +
    (Array.isArray(ownership) && ownership.length ? P("Further holdings that the annual reports and press releases state, each with its date. A holding the research could not verify is marked “likely”.",
      "Weitere Beteiligungen, die Geschäftsberichte und Pressemitteilungen nennen, jeweils mit ihrem Datum. Eine Beteiligung, die die Recherche nicht prüfen konnte, ist als „wahrscheinlich“ markiert.") + ownershipHtml(ownership) : "");
  return `<div class="pc" data-lang-done><style>${CSS}</style>
    ${title}
    ${P("The Group's legal entities as its reports list them: who holds whom at the top of the Group, every shareholding of Südzucker AG with its parent, stake and figures, and AGRANA's own shareholdings. Every row is read from a public report and names its source; a figure the report does not state is a dash.",
       "Die rechtlichen Einheiten des Konzerns, wie sie seine Berichte aufführen: wer oben im Konzern wen hält, jede Beteiligung der Südzucker AG mit Muttergesellschaft, Anteil und Zahlen sowie die eigenen Beteiligungen von AGRANA. Jede Zeile ist einem öffentlichen Bericht entnommen und nennt ihre Quelle; eine Zahl, die der Bericht nicht nennt, ist ein Strich.")}
    ${ownershipPart}
    ${h4("Shareholdings of Südzucker AG", "Beteiligungen der Südzucker AG")}
    ${P("The list of shareholdings that § 313 (2) and § 285 HGB make Südzucker AG publish with its annual financial statements: every subsidiary and shareholding with its direct parent, the parent's stake, segment, activity, and equity and result after tax in € million. The latest list stands first; the list a year earlier follows for comparison. Where the list prints several holders, the stake is the largest holder's and the note (†) names all of them.",
       "Die Beteiligungsliste, die § 313 Abs. 2 und § 285 HGB der Südzucker AG zusammen mit ihrem Jahresabschluss vorschreiben: jedes Tochterunternehmen und jede Beteiligung mit unmittelbarer Muttergesellschaft, deren Anteil, Segment, Aktivität sowie Eigenkapital und Ergebnis nach Steuern in Millionen Euro. Zuerst steht die aktuelle Liste; zum Vergleich folgt die Liste ein Jahr zuvor. Druckt die Liste mehrere Anteileigner, ist der Anteil der des größten, und die Notiz (†) nennt alle.")}
    <div class="pc-bar"><input type="search" class="pc-filter" placeholder="${filterLabel}" aria-label="${filterLabel}" autocomplete="off"><span class="pc-count" aria-live="polite">${start}</span></div>
    <p class="pc-empty" hidden>${esc(L("No company matches the filter.", "Kein Unternehmen passt zum Filter."))}</p>
    ${shareholdingsHtml(list, asOf)}
    ${Array.isArray(agrana) && agrana.length ? h4("AGRANA's own shareholdings", "AGRANAs eigene Beteiligungen") + P(`AGRANA Beteiligungs-AG publishes its own list in its annual financial report: for every subsidiary and joint venture the equity interest held directly and in total by the AGRANA group, at ${esc(day(asOf))} and a year earlier. A dash means none.`,
       `Die AGRANA Beteiligungs-AG veröffentlicht im Abschlussbericht ihre eigene Liste: für jedes Tochterunternehmen und Gemeinschaftsunternehmen der unmittelbar und der insgesamt von der AGRANA-Gruppe gehaltene Anteil, zum ${esc(day(asOf))} und ein Jahr zuvor. Ein Strich bedeutet keinen.`) + agranaHtml(agrana, asOf) : ""}
    <p class="pc-foot">${L("As of ", "Stand ")}<b>${esc(day(asOf))}</b>. ${L("These are the disclosures that § 313 (2) / § 285 HGB of the German Commercial Code require, read from the annual financial statements 2025/26 of Südzucker AG and from the annual reports of AGRANA and CropEnergies. Rows that the research flagged as affected by text extraction carry a note (†). The company documents are copyrighted by their publishers; this unofficial project is not affiliated with Südzucker AG.",
       "Es sind die Angaben, die § 313 Abs. 2 / § 285 HGB für den Jahresabschluss vorschreiben, gelesen aus dem Jahresabschluss 2025/26 der Südzucker AG sowie den Geschäftsberichten von AGRANA und CropEnergies. Zeilen, die die Recherche als von der Texterkennung betroffen markiert hat, tragen eine Notiz (†). Die Unternehmensdokumente unterliegen dem Urheberrecht ihrer Herausgeber; dieses inoffizielle Projekt steht in keiner Verbindung zur Südzucker AG.")}</p>
  </div>`;
}

/** Wires the filter above the shareholdings — and nothing else. Call it with the element that holds the page once the HTML is
 *  in the document. Rows whose text does not contain the query (case and accents ignored) are hidden, a section with a
 *  match opens, and the "n of m" counter follows. */
export function wireCompanies(root) {
  const box = root.querySelector(".pc-filter");
  if (!box || box.dataset.wired) return;
  box.dataset.wired = "1";
  const list = root.querySelector(".pc-list");
  // One spelling for all: lower case, without accents, umlauts as on a keyboard without them (ü = u = ue), "ß" = "ss".
  const fold = (s) => s.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/ss/g, "s");
  const rows = [...list.querySelectorAll("tr.pc-row")].map((tr) => [tr, fold(tr.textContent)]);
  const sections = [...list.querySelectorAll("details.pc-sec")];
  const count = root.querySelector(".pc-count");
  const empty = root.querySelector(".pc-empty");
  const apply = () => {
    const query = fold(box.value.trim());
    const open = new Set();
    let shown = 0;
    for (const [tr, text] of rows) {
      const hit = !query || text.includes(query);
      tr.hidden = !hit;
      if (hit) {
        shown += 1;
        open.add(tr.closest("details"));
      }
    }
    // While filtering, a section opens when it has a match; without a query each returns to how the page opened it.
    for (const d of sections) d.open = query ? open.has(d) : d.hasAttribute("data-open");
    count.textContent = tally(shown, rows.length);
    empty.hidden = shown > 0;
  };
  box.addEventListener("input", apply);
  apply();
}
