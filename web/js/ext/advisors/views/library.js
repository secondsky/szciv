// Library advisor (the Archivist): every research file as a table — finance, history, plants, policy, products,
// agriculture — each with its source and licence as recorded. Rows are the files' own, typed, not corrected; a cell a
// source does not publish is empty, never 0. A dataset with a fiscal year or year column can be limited to the year the map
// shows. Opened with params {dataset: id} it goes straight to one dataset (the Boardroom links here).
import { esc } from "../core/util.js";
import { createTable } from "../core/table.js";
import { section, segmented, selectBox } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { originBadge, originName } from "../../../ui/provenance.js";
import { relatedSlot } from "../../../ui/related.js";
import { t, bi, nf, isDe } from "../../../i18n.js";
import { addresses, cellText, colLabel, colorOf, hostOf, inYear, linkHtml, loadDataset, loadIndex, sortValue, startYear, toRows } from "../core/libdata.js";

const NUM = new Set(["int", "num"]);
const WIDE = new Set(["quote", "text", "note", "title", "claim", "description_en", "action", "indicator", "tax_name", "dataset", "mark", "product", "product_name", "installation", "name", "person", "holder", "role", "file_title", "series"]);
const fyLabel = (y) => `${y}/${String(y + 1).slice(-2)}`;

/** The table's columns: the first four data columns and the source link; the rest are in the row's detail. */
function tableColumns(ds) {
  const cols = ds.columns.map((c, n) => ({ c, n }));
  const links = cols.filter(({ c }) => c.type === "url" || c.type === "image");
  const data = cols.filter(({ c }) => c.type !== "url" && c.type !== "image");
  const shown = [...data.slice(0, 4), ...links.filter(({ c }) => c.type === "image"), ...links.filter(({ c }) => c.type === "url").slice(0, 1)];
  shown.sort((a, b) => a.n - b.n);
  return shown.map(({ c, n }) => {
    const base = { key: c.key, label: colLabel(c), value: (r) => sortValue(c, r.cells[n]), text: (r) => cellText(c, r.cells[n]) };
    if (c.type === "url") return { ...base, align: "l", width: "minmax(0,.8fr)", html: (r) => linkHtml(r.cells[n]) };
    if (c.type === "image") return { ...base, align: "l", width: "64px", html: (r) => (r.cells[n] ? `<img class="lib-thumb" src="${esc(r.cells[n])}" alt="" loading="lazy" width="56" height="40">` : "") };
    if (NUM.has(c.type)) return { ...base, align: "r", width: "minmax(0,.8fr)" };
    return { ...base, align: "l", width: WIDE.has(c.key) ? "minmax(0,1.7fr)" : "minmax(0,1fr)" };
  });
}

export async function mount(ctx) {
  const { app, el } = ctx;
  const idx = await loadIndex(app);
  if (!idx?.datasets?.length) {
    el.innerHTML = `<p class="adv-empty pad">${esc(t("The library is not part of this data build."))}</p>`;
    return {};
  }
  const groupName = (id) => bi(idx.groups.find((g) => g.id === id) || {}, "name");
  const state = { origin: "all", group: "all", q: "", id: null, onlyYear: false, chartGroup: "top" };
  const root = document.createElement("div");
  root.className = "lib";
  el.appendChild(root);

  // --- the list of datasets ----------------------------------------------------------------------------------------
  // The open dataset is part of the link (#advisor=library&lib=<id>; ext/advisors/index.js reads it).
  const linkTo = (id) => { if (app.advisors) app.advisors.libraryDataset = id; app.hash?.update(); };
  function showList(focusId) {
    state.id = null;
    linkTo(null);
    root.replaceChildren();
    const body = section(root, { title: t("{} datasets", [idx.datasets.length]), note: bi(idx, "vintage") });
    // An origin is offered where a dataset of this map has it: a scene that carries the Group's data alone has no dataset of mixed or of public sources.
    const present = new Set(idx.datasets.map((d) => d.origin));
    segmented(body, { // whose data first: the Group's own, or a third party's
      label: t("Whose data"), value: state.origin, onChange: (v) => { state.origin = v; drawList(); },
      options: [{ value: "all", label: t("All") }, ...[["group", "Südzucker data"], ["mixed", "Mixed sources"], ["external", "Public data, not Südzucker's"]]
        .filter(([o]) => present.has(o)).map(([o, label]) => ({ value: o, label: t(label) }))],
    });
    segmented(body, {
      label: t("Topic"), value: state.group, onChange: (v) => { state.group = v; drawList(); },
      options: [{ value: "all", label: t("All") }, ...idx.groups.map((g) => ({ value: g.id, label: bi(g, "name") }))],
    });
    const search = document.createElement("input");
    search.type = "search"; search.className = "lib-q"; search.value = state.q; search.spellcheck = false;
    search.placeholder = t("Filter datasets"); search.setAttribute("aria-label", t("Filter datasets"));
    body.appendChild(search);
    const count = document.createElement("p");
    count.className = "adv-note"; count.setAttribute("role", "status");
    body.appendChild(count);
    const list = document.createElement("div");
    list.className = "lib-list";
    body.appendChild(list);
    function drawList() {
      const q = state.q.trim().toLowerCase();
      const rows = idx.datasets.filter((d) => (state.group === "all" || d.group === state.group) && (state.origin === "all" || d.origin === state.origin)
        && (!q || `${bi(d, "title")} ${bi(d, "description")} ${groupName(d.group)}`.toLowerCase().includes(q)));
      count.textContent = t("{} of {} datasets, {} rows", [rows.length, idx.datasets.length, nf(rows.reduce((s, d) => s + d.rows, 0))]);
      list.innerHTML = rows.map((d) => `<button type="button" class="lib-card" data-id="${esc(d.id)}">
        <span class="lib-t">${esc(bi(d, "title"))}</span>
        <span class="lib-m">${originBadge(d.origin)} ${esc(groupName(d.group))} · ${esc(t("{} rows", [nf(d.rows)]))}${d.span ? ` · ${d.span[0] === d.span[1] ? d.span[0] : `${d.span[0]}–${d.span[1]}`}` : ""}${d.flag_en ? ` · ${esc(t("candidate"))}` : ""}</span>
        <span class="lib-d">${esc(bi(d, "description"))}</span></button>`).join("") || `<p class="adv-empty">${esc(t("No dataset matches."))}</p>`;
    }
    search.addEventListener("input", () => { state.q = search.value; drawList(); });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (b) showDataset(b.dataset.id);
    });
    drawList();
    if (focusId) list.querySelector(`[data-id="${CSS.escape(focusId)}"]`)?.focus({ preventScroll: false });
  }

  // --- one dataset ---------------------------------------------------------------------------------------------------
  async function showDataset(id) {
    const d = idx.datasets.find((x) => x.id === id);
    if (!d) return showList();
    state.id = id; state.chartGroup = "top";
    linkTo(id);
    root.replaceChildren();
    const back = document.createElement("button");
    back.type = "button"; back.className = "adv-mini lib-back"; back.textContent = `← ${t("All datasets")}`;
    back.addEventListener("click", () => showList(id));
    root.appendChild(back);
    const body = section(root, { title: bi(d, "title"), note: bi(d, "description") });
    const meta = document.createElement("p");
    meta.className = "adv-note";
    meta.innerHTML = `${originBadge(d.origin, { label: true })} · ${esc(groupName(d.group))} · ${esc(t("{} rows", [nf(d.rows)]))}. <span class="lib-lic">${esc(t("Licence"))}: ${esc(bi(d, "licence"))}</span>`;
    body.appendChild(meta);
    // The lens that maps it, the advisor and Boardroom role that read it, its themes.
    const rel = document.createElement("div");
    rel.innerHTML = relatedSlot("dataset", d.id, { only: ["lens", "advisor", "role", "dataset"], max: 6 });
    body.appendChild(rel.firstElementChild);
    if (d.flag_en) {
      const f = document.createElement("div");
      f.className = "adv-callout";
      f.textContent = bi(d, "flag");
      body.appendChild(f);
    }
    const holder = document.createElement("div");
    holder.className = "adv-loading";
    holder.textContent = t("Loading…");
    body.appendChild(holder);
    const ds = await loadDataset(id);
    if (state.id !== id) return; // another dataset was opened while this one loaded
    holder.remove();
    if (!ds) {
      body.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">${esc(t("This dataset could not be read."))}</p>`);
      return;
    }
    const all = toRows(ds);
    let yearBox = null, countEl = null, detail = null, table = null;
    const rowsNow = () => (state.onlyYear && d.year ? all.filter((r) => inYear(d.year, ds.columns, r.cells, startYear(app))) : all);
    if (d.year) {
      const label = document.createElement("label");
      label.className = "adv-check";
      label.innerHTML = `<input type="checkbox"${state.onlyYear ? " checked" : ""}> <span></span>`;
      yearBox = label.querySelector("input");
      const text = label.querySelector("span");
      const words = () => { text.textContent = t("Only the fiscal year the map shows ({})", [fyLabel(startYear(app))]); };
      words();
      yearBox.addEventListener("change", () => { state.onlyYear = yearBox.checked; refresh(); });
      ctx.on("year", () => { words(); if (state.onlyYear) refresh(); });
      body.appendChild(label);
    }
    countEl = document.createElement("p");
    countEl.className = "adv-note"; countEl.setAttribute("role", "status");
    body.appendChild(countEl);
    const hasImage = ds.columns.some((c) => c.type === "image");
    table = createTable(body, {
      columns: tableColumns({ ...ds, columns: ds.columns }), rows: rowsNow(), rowKey: (r) => r.i, rowH: hasImage ? 48 : 28, maxHeight: 380,
      sort: d.sort ? { key: d.sort.column, dir: d.sort.dir } : null, search: t("Search these rows"),
      searchText: (r) => ds.columns.map((c, n) => cellText(c, r.cells[n])).join(" "), caption: bi(d, "title"), empty: t("No rows."),
      onClick: (r) => showDetail(r),
    });
    detail = document.createElement("div");
    detail.className = "lib-detail";
    detail.hidden = true;
    body.appendChild(detail);
    function showDetail(r) {
      detail.hidden = false;
      detail.innerHTML = `<dl>${ds.columns.map((c, n) => {
        const v = r.cells[n];
        if (v == null) return `<dt>${esc(colLabel(c))}</dt><dd class="muted">–</dd>`;
        if (c.type === "url") return `<dt>${esc(colLabel(c))}</dt><dd>${addresses(v).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(hostOf(u))}</a>`).join(", ") || esc(String(v))}</dd>`;
        if (c.type === "image") return `<dt>${esc(colLabel(c))}</dt><dd><a href="${esc(v)}" target="_blank" rel="noopener"><img class="lib-photo" src="${esc(v)}" alt="" loading="lazy"></a></dd>`;
        return `<dt>${esc(colLabel(c))}</dt><dd>${esc(cellText(c, v))}</dd>`;
      }).join("")}</dl>`;
    }
    function refresh() {
      const rows = rowsNow();
      table.setRows(rows);
      countEl.textContent = state.onlyYear
        ? t("{} of {} rows in the fiscal year the map shows", [nf(rows.length), nf(all.length)])
        : t("{} rows", [nf(all.length)]);
    }
    refresh();

    // --- a chart where the dataset has a well-defined series -------------------------------------------------------
    if (d.chart) drawChart(body, d, ds);
    ctx.cleanup(() => table?.destroy());
  }

  function drawChart(body, d, ds) {
    const ch = d.chart, ix = (key) => ds.columns.findIndex((c) => c.key === key);
    const xi = ix(ch.x), yi = ix(ch.y), gi = ix(ch.group), wi = ch.where ? ix(ch.where.column) : -1;
    const take = ds.rows.filter((r) => (wi < 0 || r[wi] === ch.where.value) && r[yi] != null && typeof r[yi] === "number" && r[xi] != null);
    const xOf = (r) => (ds.columns[xi].type === "date" ? String(r[xi]).slice(0, 4) : String(r[xi])); // a date by its year (several auctions a year: the mean)
    const xs = [...new Set(take.map(xOf))].sort();
    const groups = new Map();
    for (const r of take) {
      const g = String(r[gi] ?? "–");
      if (!groups.has(g)) groups.set(g, new Map());
      const m = groups.get(g), x = xOf(r);
      if (!m.has(x)) m.set(x, []);
      m.get(x).push(r[yi]);
    }
    const ordered = [...groups].sort((a, b) => [...b[1].values()].flat().length - [...a[1].values()].flat().length);
    if (xs.length < 2 || !ordered.length) return;
    const agg = (vs) => (ch.agg === "mean" ? vs.reduce((s, v) => s + v, 0) / vs.length : ch.agg === "sum" ? vs.reduce((s, v) => s + v, 0) : vs[0]);
    const sec = section(body, { title: t("{} by {}", [colLabel(ds.columns[yi]), isDe() ? colLabel(ds.columns[xi]) : colLabel(ds.columns[xi]).toLowerCase()]), note: ch.agg === "mean" ? t("Where a year has several values, the chart shows their mean (derived).") : "" });
    const host = document.createElement("div");
    selectBox(sec, {
      label: colLabel(ds.columns[gi]), value: state.chartGroup, onChange: (v) => { state.chartGroup = v; draw(); },
      options: [{ value: "top", label: t("The six largest") }, ...ordered.map(([g]) => ({ value: g, label: g }))],
    });
    sec.appendChild(host);
    const draw = () => {
      const chosen = state.chartGroup === "top" ? ordered.slice(0, 6) : ordered.filter(([g]) => g === state.chartGroup);
      const here = String(startYear(app));
      const sel = xs.findIndex((x) => x.startsWith(here)); // "2025/26" and 2025 both mark the year the map shows
      seriesChart(host, {
        years: xs, selected: sel >= 0 ? sel : xs.length - 1, height: 190, title: `${colLabel(ds.columns[yi])} — ${bi(d, "title")}`,
        fmt: (v) => nf(v, Math.abs(v) < 100 ? 1 : 0),
        series: chosen.map(([g, m], k) => ({ key: g, label: g, values: xs.map((x) => (m.has(x) ? agg(m.get(x)) : null)), color: colorOf(k), type: "line" })),
      });
    };
    draw();
    ctx.on("year", draw);
  }

  if (ctx.params?.dataset) await showDataset(ctx.params.dataset);
  else showList();
  return {
    destroy() { linkTo(null); },
    onEscape() {
      if (state.id) { showList(state.id); return true; } // Esc leaves a dataset for the list before it leaves the advisor
      return false;
    },
  };
}
