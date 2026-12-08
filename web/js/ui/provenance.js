// Whose data is it? Every number on the map is one of two kinds, and the interface says which wherever a figure or its source
// is shown: the Südzucker Group's own (its reports, press releases, location directory and company sites) or a third party's
// (Eurostat, the European Commission and its registers, USDA, ESA, Wikimedia, the exchanges ...). A gold hexagon marks the first,
// a hollow blue one the second; "mixed" is a figure the Group's own data is set against a third party's.
import { t } from "../i18n.js";

/** Hosts of the Group and its companies: what they publish is the Group's own data. */
const GROUP_HOSTS = [
  "suedzuckergroup.com", "suedzucker.de", "suedzucker.at", "suedzucker.md", "suedzucker.hu", "suedzucker.pl", "suedzucker.ro", "suedzucker.sk",
  "agrana.com", "reports.agrana.com", "cropenergies.com", "beneo.com", "freiberger.pizza", "wiener-zucker.at", "tiensesuiker.com",
  "raffinerie-tirlemontoise.be", "saint-louis-sucre.fr", "sudzucker.cz",
];

export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const isGroupHost = (h) => GROUP_HOSTS.some((g) => h === g || h.endsWith(`.${g}`));

/** "group" when every address is the Group's own, "external" when none is, "mixed" otherwise; null for no address. */
export function originOfUrls(urls) {
  const hosts = (urls || []).map(hostOf).filter(Boolean);
  if (!hosts.length) return null;
  const own = hosts.filter(isGroupHost).length;
  return own === hosts.length ? "group" : own === 0 ? "external" : "mixed";
}

const GROUP_NAMES = ["südzucker", "agrana", "cropenergies", "beneo", "freiberger"];
/** The same from a publisher's name ("Südzucker AG; AGRANA Beteiligungs-AG" is the Group's, "Eurostat (European Commission)" is not). */
export function originOfPublisher(text) {
  const parts = String(text || "").split(";").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!parts.length) return null;
  const own = parts.filter((x) => GROUP_NAMES.some((g) => x.includes(g))).length;
  return own === parts.length ? "group" : own === 0 ? "external" : "mixed";
}

export const originName = (origin) => (origin === "group" ? t("Südzucker data") : origin === "mixed" ? t("Südzucker data set against public data") : t("Public data, not Südzucker's"));

const HEX = "M8 1.4 14 4.7v6.6L8 14.6 2 11.3V4.7z";
/** The marker: a hexagon, gold and filled with "SZ" for the Group's own data, hollow blue with a globe for a third party's, half and half for mixed. */
export function originIcon(origin, size = 14) {
  const inner = origin === "group"
    ? `<path d="${HEX}" fill="#c9a45c" stroke="#f1d68f" stroke-width="1"/><text x="8" y="10.6" text-anchor="middle" font-size="6.2" font-weight="700" font-family="Georgia,serif" fill="#2a1d05">SZ</text>`
    : origin === "mixed"
      ? `<path d="${HEX}" fill="none" stroke="#8fb4d8" stroke-width="1.2"/><path d="M8 1.4 2 4.7v6.6l6 3.3z" fill="#c9a45c"/>`
      : `<path d="${HEX}" fill="none" stroke="#8fb4d8" stroke-width="1.3"/><circle cx="8" cy="8" r="2.9" fill="none" stroke="#8fb4d8" stroke-width=".9"/><path d="M5.1 8h5.8M8 5.1c1.2 1.1 1.2 4.7 0 5.8M8 5.1c-1.2 1.1-1.2 4.7 0 5.8" fill="none" stroke="#8fb4d8" stroke-width=".7"/>`;
  return `<svg class="origin-ic" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** The badge as html: the marker, and with `label` its words. It carries its meaning for a screen reader and as a tooltip. */
export function originBadge(origin, { label = false, size = 14 } = {}) {
  if (!origin) return "";
  const name = originName(origin);
  return `<span class="origin o-${origin}" role="img" aria-label="${name}" title="${name}">${originIcon(origin, size)}${label ? `<span class="origin-t">${name}</span>` : ""}</span>`;
}

/** A badge for a list of source addresses (nothing for none). */
export const originBadgeOfUrls = (urls, opts) => originBadge(originOfUrls(urls), opts);
