// "From the research files": the Library's datasets that belong to the role (board.json → roles[].library), each a collapsed table that
// loads when it is opened, limited to the fiscal year the dashboard shows where the file has a year, drawn again when the year
// changes; a button opens the whole dataset in the Library advisor. The rows are the files' own: published, not derived.
import { esc } from "../advisors/core/util.js";
import { section } from "../advisors/core/view.js";
import { cellText, colLabel, inYear, linkHtml, loadDataset, loadIndex, sortValue } from "../advisors/core/libdata.js";
import { bi, nf, t } from "../../i18n.js";

const ROWS = 8;

const shownColumns = (ds) => {
  const plain = ds.columns.map((c, n) => ({ c, n })).filter(({ c }) => c.type !== "url" && c.type !== "image");
  const link = ds.columns.map((c, n) => ({ c, n })).find(({ c }) => c.type === "url");
  return [...plain.slice(0, 3), ...(link ? [link] : [])];
};

export function renderLibrary(main, D) {
  const ids = D.role.library || [];
  if (!ids.length) return;
  const { app } = D;
  const body = section(main, { title: t("From the research files"), note: t("Rows of the research files that belong to this role, limited to the fiscal year where a file has a year. The Library has every row.") });
  body.parentElement.dataset.bd = "library";
  loadIndex(app).then((idx) => {
    if (!idx || !body.isConnected) return;
    for (const id of ids) {
      const d = idx.datasets.find((x) => x.id === id);
      if (!d) continue;
      const det = document.createElement("details");
      det.className = "bd-rule bd-lib";
      det.dataset.ds = id;
      det.innerHTML = `<summary data-key="bd-lib-${esc(id)}">${esc(bi(d, "title"))} <span class="muted">· ${esc(t("{} rows", [nf(d.rows)]))}${d.flag_en ? ` · ${esc(t("candidate"))}` : ""}</span></summary><div class="bd-lib-body"></div>`;
      const host = det.querySelector(".bd-lib-body");
      const draw = async () => {
        host.innerHTML = `<p class="bd-empty">${esc(t("Loading…"))}</p>`;
        const ds = await loadDataset(id);
        if (!det.isConnected || !det.open) return;
        if (!ds) { host.innerHTML = `<p class="bd-empty">${esc(t("This dataset could not be read."))}</p>`; return; }
        const start = D.fy().start;
        const inScope = d.year ? ds.rows.filter((cells) => inYear(d.year, ds.columns, cells, start)) : ds.rows;
        const sortAt = d.sort ? ds.columns.findIndex((c) => c.key === d.sort.column) : -1;
        const rows = [...inScope];
        if (sortAt >= 0) {
          const dir = d.sort.dir === "desc" ? -1 : 1;
          rows.sort((a, b) => { const x = sortValue(ds.columns[sortAt], a[sortAt]), y = sortValue(ds.columns[sortAt], b[sortAt]); return x == null ? 1 : y == null ? -1 : (x < y ? -dir : x > y ? dir : 0); });
        }
        const cols = shownColumns(ds);
        const count = d.year
          ? t("{} of {} rows in fiscal year {}", [nf(inScope.length), nf(ds.rows.length), D.fy().fy])
          : t("{} rows", [nf(ds.rows.length)]);
        host.innerHTML = `${d.flag_en ? `<p class="bd-note">${esc(bi(d, "flag"))}</p>` : ""}
          <p class="bd-note" role="status">${esc(count)}</p>
          ${rows.length ? `<table class="bd-libtable"><caption class="sr-only">${esc(bi(d, "title"))}</caption><thead><tr>${cols.map(({ c }) => `<th scope="col">${esc(colLabel(c))}</th>`).join("")}</tr></thead>
            <tbody>${rows.slice(0, ROWS).map((cells) => `<tr>${cols.map(({ c, n }) => `<td${c.type === "int" || c.type === "num" ? ' class="n"' : ""}>${c.type === "url" ? linkHtml(cells[n]) : esc(cellText(c, cells[n]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`
            : `<p class="bd-empty">${esc(t("No rows of this file lie in this fiscal year."))}</p>`}
          <button type="button" class="bd-btn" data-open-library="${esc(id)}">${esc(t("Open all {} rows in the Library", [nf(ds.rows.length)]))}</button>`;
      };
      det.addEventListener("toggle", () => { if (det.open) draw(); });
      D.on("year", () => { if (det.open) draw(); });
      body.appendChild(det);
    }
  }).catch(() => {});
  body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-open-library]");
    if (b) app.advisors?.open("library", { dataset: b.dataset.openLibrary });
  });
}
