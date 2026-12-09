// The Heritage advisor's facts: the short, sourced statements of the research (web/data/<scene>/facts.json) as a list to
// filter by category, by search and by the fiscal year the map shows. A fact names its sites as buttons that frame them on the map.
import { esc } from "../core/util.js";
import { chips, section } from "../core/view.js";
import { allFacts, categoryName, factHtml, loadFacts } from "../core/facts.js";
import { startYear } from "../core/libdata.js";
import { bi, nf, t } from "../../../i18n.js";

const PAGE = 20;

export function mountFacts(ctx, root) {
  const { app, link } = ctx;
  const body = section(root, { origin: "mixed", title: t("Facts"), note: t("Short statements with a number, a date and a place, each read in the source it names. A fact marked likely rests on a second-hand source. Undated facts are never placed in a year.") });
  const loading = document.createElement("p");
  loading.className = "adv-loading";
  loading.textContent = t("Loading…");
  body.appendChild(loading);
  loadFacts(app).then(() => {
    loading.remove();
    if (!body.isConnected) return;
    const facts = allFacts(app);
    if (!facts.length) { body.insertAdjacentHTML("beforeend", `<p class="adv-empty">${esc(t("The facts are not part of this data build."))}</p>`); return; }
    const used = [...new Set(facts.map((f) => f.category))];
    const st = { cats: new Set(used), q: "", onlyYear: false, shown: PAGE };
    chips(body, {
      label: t("Category"), items: used.map((c) => ({ key: c, label: categoryName(app, c), count: facts.filter((f) => f.category === c).length })),
      onChange: (on) => { st.cats = on; st.shown = PAGE; draw(); },
    });
    const q = document.createElement("input");
    q.type = "search"; q.className = "lib-q"; q.spellcheck = false; q.placeholder = t("Search the facts"); q.setAttribute("aria-label", t("Search the facts"));
    q.addEventListener("input", () => { st.q = q.value; st.shown = PAGE; draw(); });
    body.appendChild(q);
    const label = document.createElement("label");
    label.className = "adv-check";
    label.innerHTML = `<input type="checkbox"> <span></span>`;
    const box = label.querySelector("input"), words = label.querySelector("span");
    const setWords = () => { words.textContent = t("Only the fiscal year the map shows ({})", [`${startYear(app)}/${String(startYear(app) + 1).slice(-2)}`]); };
    setWords();
    box.addEventListener("change", () => { st.onlyYear = box.checked; st.shown = PAGE; draw(); });
    ctx.on("year", () => { setWords(); if (st.onlyYear) draw(); });
    body.appendChild(label);
    const count = document.createElement("p");
    count.className = "adv-note"; count.setAttribute("role", "status");
    body.appendChild(count);
    const list = document.createElement("div");
    list.className = "facts";
    body.appendChild(list);
    const more = document.createElement("button");
    more.type = "button"; more.className = "adv-mini"; more.textContent = t("Show more");
    more.addEventListener("click", () => { st.shown += PAGE; draw(); });
    body.appendChild(more);
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-site]");
      if (!b) return;
      const ids = [b.dataset.site].filter((id) => app.cityById.has(id));
      if (ids.length) link.base({ cities: new Set(ids), dimOthers: true, color: "#ffe08a" }, { frame: true });
    });
    function draw() {
      const needle = st.q.trim().toLowerCase();
      const match = facts.filter((f) => st.cats.has(f.category) && (!st.onlyYear || f.fy === startYear(app))
        && (!needle || `${bi(f, "title")} ${bi(f, "text")}`.toLowerCase().includes(needle)));
      count.textContent = t("{} of {} facts", [nf(match.length), nf(facts.length)]);
      list.innerHTML = match.slice(0, st.shown).map((f) => factHtml(app, f)).join("") || `<p class="adv-empty">${esc(t("No fact matches."))}</p>`;
      more.hidden = match.length <= st.shown;
    }
    draw();
  });
}
