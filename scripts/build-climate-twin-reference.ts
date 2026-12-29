// Writes data/climate-twin-reference.json: how far catalog cities usually are from
// their nearest neighbour. It depends only on the catalog, so it is computed here,
// before a build, and never while a visitor waits.
import fs from "node:fs";
import path from "node:path";
import { TWIN_REFERENCE_PATH, computeDistanceReference } from "../server/climate-twin";

const catalogPath = path.resolve(import.meta.dirname, "..", "client", "public", "climate-analog-catalog.current.json");
const reference = computeDistanceReference(JSON.parse(fs.readFileSync(catalogPath, "utf-8")));
fs.writeFileSync(TWIN_REFERENCE_PATH, `${JSON.stringify(reference, null, 2)}\n`);
console.log(`wrote ${path.basename(TWIN_REFERENCE_PATH)}`);
