// The Boardroom's facts: the research's short sourced statements of the fiscal year the dashboard shows (a fact is placed in a fiscal year
// by the owner's rule; an undated one in none), and "Did you know", one verified fact for the day on the picker.
import { esc } from "../advisors/core/util.js";
import { section } from "../advisors/core/view.js";
import { factHtml, factOfTheDay, factsOfYear, loadFacts } from "../advisors/core/facts.js";
import { t } from "../../i18n.js";

const MAX = 6;

/** The facts of the fiscal year, after "In that year"; drawn again when the year changes. */
export function renderFacts(main, D) {
  const { app } = D;
  const body = section(main, { title: t("Facts of the year"), note: t("Short statements of the research, each read in its source; a fact marked likely rests on a second-hand one.") });
  body.parentElement.dataset.bd = "facts";
  const host = document.createElement("div");
  const draw = () => {
    const facts = factsOfYear(app, D.fy().start);
    host.innerHTML = facts.length
      ? `<div class="facts">${facts.slice(0, MAX).map((f) => factHtml(app, f)).join("")}</div>${facts.length > MAX ? `<p class="bd-note">${esc(t("{} more in the Heritage advisor.", [facts.length - MAX]))}</p>` : ""}`
      : `<p class="bd-empty">${esc(app.data.facts ? t("No facts recorded for this fiscal year yet.") : t("Loading…"))}</p>`;
  };
  draw();
  D.on("year", draw); // the year changes under the open dashboard; the registration goes with it
  body.appendChild(host);
  body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-site]");
    if (b && app.cityById.has(b.dataset.site)) D.link.base({ cities: new Set([b.dataset.site]), dimOthers: true, color: "#ffe08a" }, { frame: true });
  });
  if (!app.data.facts) loadFacts(app).then(() => { if (body.isConnected) draw(); }).catch(() => {});
}

/** "Did you know": the fact of the day, in the picker (empty until the facts have loaded). */
export function didYouKnow(app, host) {
  const draw = () => {
    const f = factOfTheDay(app, "boardroom");
    host.innerHTML = f ? `<h3>${esc(t("Did you know"))}</h3>${factHtml(app, f)}` : "";
  };
  draw();
  if (!app.data.facts) loadFacts(app).then(draw).catch(() => {});
}
