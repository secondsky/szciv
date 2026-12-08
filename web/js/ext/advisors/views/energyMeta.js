// The rows the energy file keeps on fuels and projects (web/data/europe/energy.json: a statement's notes, and the projects of
// a factory outside Germany): their metrics in words, and how a list of them is printed. A row's unit is a measure (MWh/a,
// t CO2e/year) or a tag that says what kind of statement the row is ("project", "fuels named", "date (planned)"); a tag is not
// printed as a unit but as a note in brackets. The rows are as the research recorded them; the Library keeps every quote.
import { t, nf } from "../../../i18n.js";
import { esc } from "../core/util.js";
import { safeUrl } from "../../../ui/site.js";

// A metric without an entry is shown with spaces for its underscores.
export const ENERGY_METRIC = { biogas_plant_permitted_capacity: "Biogas plant, permitted capacity", biogas_target: "Biogas target",
  carbon_contract_for_difference_funding_max: "Carbon contract for difference, funding up to", coal_exit: "End of coal", energy_project: "Energy project",
  energy_saving_target: "Energy saving target", fuel_mix: "Fuels", fuel_mix_current: "Fuels today", heat_pump_commissioning: "Heat pump, commissioning",
  heat_pump_energy_saving_target: "Heat pump, energy saving target", heat_pump_fuel_reduction_target: "Heat pump, fuel reduction target",
  heavy_fuel_oil_exit: "End of heavy fuel oil", natural_gas_saving_target: "Natural gas saving target", natural_gas_saving_target_2: "Natural gas saving target (second measure)",
  natural_gas_share_of_fuel: "Natural gas, share of the fuel", project_biomethane_plant_start: "Biomethane plant, start",
  project_gas_boiler_commissioning: "Gas boiler, commissioning", project_heat_pumps_and_lime_kiln_to_gas: "Project: heat pumps and the lime kiln to gas",
  project_scope1_reduction_target: "Target: Scope 1 reduction", steam_turbine_target: "Steam turbine, target", summer_boiler_energy_saving_target: "Summer boiler, energy saving target",
  project_heat_pump_thermal_capacity: "Heat pump, thermal capacity", heat_pump_share_of_plant_energy_demand: "Heat pump, share of the plant's energy demand",
  heat_pump_co2_reduction_expected: "Heat pump, CO₂ reduction expected", heat_pump_steam_output_temperature: "Heat pump, steam output temperature",
  other_energy_projects: "Other energy projects", fuel_switch_heavy_fuel_oil_exit: "Fuel switch: end of heavy fuel oil",
  cossette_mixer_energy_saving_expected: "Cossette mixer-preparer, energy saving expected", cossette_mixer_co2_saving_expected: "Cossette mixer-preparer, CO₂ saving expected",
  anaerobic_digester_gas_saving_expected: "Anaerobic digester, gas saving expected", co2_reduction_target_2024: "CO₂ reduction target 2024",
  coal_boiler_replaced_by_gas: "Coal boiler replaced by gas", coal_to_gas_co2_saving: "Coal-to-gas conversion, CO₂ saving",
  coal_to_gas_investment: "Coal-to-gas conversion, investment", coal_exit_remaining_quantities: "End of the remaining quantities of coal",
  locked_in_coal_emissions_to_2029_30: "Locked-in coal emissions to 2029/30", energy_project_heat_exchanger_insulation_co2_saving: "Heat exchanger insulation, CO₂ saving",
  biogas_biomethane_grid_injection: "Biogas and biomethane, grid injection", energy_project_efficiency_co2_saving: "Energy efficiency projects, CO₂ saving",
  energy_project_optimisation_co2_saving: "Optimisation of energy consumption, CO₂ saving", energy_project_lime_kiln_upgrade: "Lime kiln upgrade",
  energy_project_steam_turbine_overhaul: "Steam turbine, major overhaul", coal_to_gas_conversion: "Coal-to-gas conversion", coal_exit_expected: "End of coal, expected",
  coal_to_gas_co2_reduction_expected: "Coal-to-gas conversion, CO₂ reduction expected", fuel_mix_before_conversion: "Fuels before the conversion",
  biogas_chp_capacity: "Biogas CHP capacity", energy_project_stage2: "Energy project, stage 2", last_coal_campaign: "Last coal campaign",
  fuel_mix_from_2025: "Fuels from 2025", biomethane_grid_injection: "Biomethane, grid injection", biogas_plant_investment: "Biogas plant, investment",
  biogas_digesters: "Biogas digesters" };

const WHEN = /^(year|campaign|date|financial year)\b/;  // the row says when something happened or is due
const KIND = /^(projects?|fuels|activity)\b/;  // the row names a project, the fuels, an activity
const PERIOD = /\d{4}(?:\s*[/|]\s*\d{2,4})?/;
const NOTE = /^(.*?)\s*\((approx\.|more than|planned|achieved|expected completion|target|financial year|latest)\)\s*$/;
const number = (v) => (/^-?\d+$/.test(v) ? nf(Number(v), 0) : v);  // 25000 prints as 25,000; a range or a phrase stays as recorded

export const metricLabel = (m) => t(ENERGY_METRIC[m]) || t(m.replaceAll("_", " "));

export function notesList(notes) {
  return `<ul class="src-record">${notes.map((n) => {
    const tag = String(n.unit || "");
    const isWhen = WHEN.test(tag), isKind = KIND.test(tag);
    const parts = tag.match(NOTE);
    // "MWh/a (approx.)" and "date (planned)": the bracket is said in the reader's language, apart from the unit.
    const unit = isWhen || isKind ? "" : esc(parts ? parts[1] : tag);
    const note = parts ? parts[2] : "";
    // A year, a campaign or a date: the period alone, for the row's year and its label already say when and what.
    const what = isWhen ? (String(n.value).match(PERIOD) || [String(n.value)])[0].replace(/\s*[/|]\s*/g, "/") : number(String(n.value));
    const u = safeUrl(n.source_url);
    return `<li><span class="src-y">${esc(n.year)}</span> ${esc(metricLabel(n.metric))}: ${esc(what)}${unit ? ` ${unit}` : ""}${note ? ` <span class="src-conf">(${esc(t(note))})</span>` : ""}${n.confidence !== "verified" ? ` <span class="src-conf">${esc(t(n.confidence))}</span>` : ""}${u ? ` <a class="src-link" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(t("Source"))}">↗</a>` : ""}</li>`;
  }).join("")}</ul>`;
}
