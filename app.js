"use strict";

const form = document.querySelector("#filters");
const list = document.querySelector("#accident-list");
const template = document.querySelector("#accident-template");
const stats = document.querySelector("#catalog-stats");
const resultCount = document.querySelector("#results-heading");
const noResults = document.querySelector("#no-results");
const controls = form.elements;
const dateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "short", day: "numeric", timeZone: "UTC"
});
const collator = new Intl.Collator("en", { numeric: true });

function normalize(value) {
  return value.toLowerCase().normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function distinct(values) {
  return [...new Set(values)].sort(collator.compare);
}

function addOptions(select, options) {
  for (const option of options) {
    select.add(new Option(option, option));
  }
}

function addStat(label, value) {
  const stat = document.createElement("div");
  const term = document.createElement("dt");
  const definition = document.createElement("dd");
  term.textContent = label;
  definition.textContent = value;
  stat.append(term, definition);
  stats.append(stat);
}

function renderAccident(accident) {
  const card = template.content.firstElementChild.cloneNode(true);
  const time = card.querySelector("time");
  time.dateTime = accident.date;
  time.textContent = dateFormat.format(new Date(accident.date));
  card.querySelector("h4").textContent = accident.name;
  card.querySelector(".case-summary").textContent = accident.summary;

  const fields = {
    location: `${accident.location} · ${accident.region}`,
    aircraft: accident.aircraft.join(" / "),
    operation: accident.operations.join(" / "),
    "cause-label": accident.causeLabel || (accident.authority.includes("(NTSB)") ? "Probable cause" : "Cause"),
    cause: accident.cause,
    "factors-label": accident.factorsLabel || "Contributing factors",
    factors: accident.factors || "",
    maintenance: accident.maintenance
  };

  for (const [name, value] of Object.entries(fields)) {
    card.querySelector(`[data-field="${name}"]`).textContent = value;
  }
  card.querySelector(".contributing-factors").hidden = !accident.factors;

  const authority = card.querySelector(".authority");
  authority.textContent = [accident.authority, accident.reportId].filter(Boolean).join(" · ");
  const report = card.querySelector(".report-link");
  report.href = accident.reportUrl;
  report.textContent = accident.reportLabel;
  report.setAttribute("aria-label", `${accident.reportLabel} for ${accident.name} (opens in a new tab)`);
  return card;
}

function startCatalog(accidents) {
  const sorted = [...accidents].sort((a, b) => a.date.localeCompare(b.date) || collator.compare(a.name, b.name));
  const aircraft = distinct(sorted.flatMap(accident => accident.aircraft));
  const operations = distinct(sorted.flatMap(accident => accident.operations));
  const regions = distinct(sorted.map(accident => accident.region));
  const firstYear = Number(sorted[0].date.slice(0, 4));
  const lastYear = Number(sorted.at(-1).date.slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);

  addStat("Accidents", sorted.length);
  addStat("Regions", regions.length);
  addStat("Years covered", firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`);
  stats.hidden = false;

  addOptions(controls.aircraft, aircraft);
  addOptions(controls.operation, operations);
  addOptions(controls.region, regions);
  addOptions(controls["year-from"], years);
  addOptions(controls["year-to"], years);

  const rows = sorted.map(accident => {
    const card = renderAccident(accident);
    const terms = [accident.name, accident.location, accident.region, accident.maintenance, ...accident.aircraft, ...(accident.codes || [])].map(normalize);
    const words = terms.flatMap(term => term.split(" "));
    const compactTerms = terms.map(term => term.replaceAll(" ", ""));
    return { accident, card, words, compactTerms, year: Number(accident.date.slice(0, 4)) };
  });
  list.append(...rows.map(row => row.card));

  function updateResults() {
    const query = normalize(controls.query.value);
    const tokens = query ? query.split(" ") : [];
    const compactQuery = query.replaceAll(" ", "");
    const aircraftFilter = controls.aircraft.value;
    const operationFilter = controls.operation.value;
    const regionFilter = controls.region.value;
    const from = Number(controls["year-from"].value || firstYear);
    const to = Number(controls["year-to"].value || lastYear);
    let matches = 0;

    for (const { accident, card, words, compactTerms, year } of rows) {
      const matchesQuery = tokens.every(token => words.some(word => word.includes(token))) ||
        compactTerms.some(term => term.includes(compactQuery));
      const visible = matchesQuery && year >= from && year <= to &&
        (!aircraftFilter || accident.aircraft.includes(aircraftFilter)) &&
        (!operationFilter || accident.operations.includes(operationFilter)) &&
        (!regionFilter || accident.region === regionFilter);
      card.hidden = !visible;
      if (visible) matches += 1;
    }

    const countText = `${matches} of ${rows.length} ${rows.length === 1 ? "accident" : "accidents"}`;
    if (resultCount.textContent !== countText) resultCount.textContent = countText;
    noResults.hidden = matches > 0;
    noResults.textContent = from > to
      ? "Choose a start year that is the same as or earlier than the end year."
      : "No matching accidents. Try a different search, or reset the filters.";
  }

  controls.query.addEventListener("input", updateResults);
  form.addEventListener("change", updateResults);
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("reset", () => setTimeout(updateResults, 0));
  document.querySelector("#catalog-layout").hidden = false;
  updateResults();
}

if (Array.isArray(window.accidents) && window.accidents.length > 0) {
  startCatalog(window.accidents);
} else {
  document.querySelector("#load-error").hidden = false;
}
