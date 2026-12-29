import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  climateTwinQuerySchema,
  computeDistanceReference,
  findClimateTwin,
  loadClimateAnalogCatalog,
} from "../server/climate-twin";
import { projectClimate } from "../server/grounded-node-model";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pythonBin = process.env.PYTHON_BIN || "python3";

function runModel(lat: number, lng: number, year: number, scenario: string) {
  const result = spawnSync(
    pythonBin,
    ["grounded_model.py", String(lat), String(lng), String(year), scenario],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

const catalog = loadClimateAnalogCatalog();
assert.equal(catalog.version, "grounded-current-analogs-v1");
assert.equal(catalog.candidates.length, catalog.candidateCount);

const invalidScenario = climateTwinQuerySchema.safeParse({
  lat: "60.17",
  lng: "24.94",
  year: "2050",
  scenario: "ssp119",
});
assert.equal(invalidScenario.success, false);

const currentHelsinki = runModel(60.17, 24.94, catalog.catalogYear, catalog.scenario);
const currentTwin = findClimateTwin({
  catalog,
  projection: currentHelsinki,
  lat: 60.17,
  lng: 24.94,
  year: catalog.catalogYear,
  scenario: catalog.scenario,
  limit: 3,
});
assert.ok(currentTwin);
assert.equal(currentTwin.match?.candidate.name, "Helsinki");
assert.equal(currentTwin.noCloseAnalog, false);
assert.ok(currentTwin.sourceReceipt.sourceIds.includes("curated-ranking-cities-v1"));
assert.ok(currentTwin.sourceReceipt.sourceIds.includes("cmip6-etccdi"));

const futureHelsinki = runModel(60.17, 24.94, 2050, "ssp245");
const futureTwin = findClimateTwin({
  catalog,
  projection: futureHelsinki,
  lat: 60.17,
  lng: 24.94,
  year: 2050,
  scenario: "ssp245",
  limit: 5,
});
assert.ok(futureTwin);
assert.notEqual(futureTwin.match?.candidate.name, "Helsinki");
assert.equal(futureTwin.catalog.comparedCount, catalog.candidateCount - 1);
assert.equal(futureTwin.alternatives.length, 5);
assert.ok(Number.isFinite(futureTwin.match?.distance));
assert.ok(Number.isFinite(futureTwin.match?.distanceComponents.monthlyTemperature));
assert.ok(Number.isFinite(futureTwin.match?.distanceComponents.monthlyPrecipitation));
assert.ok(Number.isFinite(futureTwin.match?.deltas.annualTemperatureC));
assert.ok(futureTwin.distanceReference.p50NearestNeighbor > 0);

// The prepared reference must match the catalog, and a search must use it as it is.
assert.deepEqual(catalog.distanceReference, computeDistanceReference(catalog), "run npm run build:twin-reference");
const marked = { p50NearestNeighbor: 1, p75NearestNeighbor: 2, p90NearestNeighbor: 3 };
const markedTwin = findClimateTwin({
  catalog: { ...catalog, distanceReference: marked },
  projection: futureHelsinki,
  lat: 60.17,
  lng: 24.94,
  year: 2050,
  scenario: "ssp245",
});
assert.equal(markedTwin?.distanceReference, marked, "a search must never compute the reference itself");

// Answers recorded before the reference was prepared ahead of time.
for (const [lat, lng, year, scenario, name, distance, quality] of [
  [60.17, 24.94, 2100, "ssp245", "Klaipeda", 0.163, "distant-catalog-match"],
  [48.85, 2.35, 2050, "ssp585", "Orleans", 0.122, "moderate-catalog-match"],
  [-33.87, 151.21, 2026, "ssp126", "Sydney", 0.01, "close-catalog-match"],
  [1.35, 103.82, 2100, "ssp370", "Samarinda", 0.181, "distant-catalog-match"],
] as const) {
  const projection = projectClimate(lat, lng, year, scenario) as Parameters<typeof findClimateTwin>[0]["projection"];
  const twin = findClimateTwin({ catalog, projection, lat, lng, year, scenario });
  assert.deepEqual([twin?.match?.candidate.name, twin?.match?.distance, twin?.matchQuality], [name, distance, quality]);
}

console.log("climate twin smoke passed");
