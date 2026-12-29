// Writes dist/cells/*.bin from the packed grids in data/ (see server/cell-file.ts).
// With --check it writes nothing and compares every stored value with its source.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { cellFilePath } from "../server/cell-file";

const dataDir = path.resolve(import.meta.dirname, "..", "data");
const readJson = (name: string) => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf-8"));
const unpack = (name: string) => gunzipSync(fs.readFileSync(path.join(dataDir, name)));

type Grid = { name: string; cells: number; packed: Buffer };

// These grids store all low bytes of a layer first, then all high bytes.
function shuffledGrid(manifestName: string): Grid {
  const manifest = readJson(manifestName);
  const raw = unpack(manifest.binary);
  const packed = Buffer.alloc(raw.length);
  let covered = 0;
  for (const { offset, bytes } of manifest.layers) {
    const half = bytes / 2;
    for (let i = 0; i < half; i++) {
      packed[offset + i * 2] = raw[offset + i];
      packed[offset + i * 2 + 1] = raw[offset + half + i];
    }
    covered += bytes;
  }
  assert.equal(covered, raw.length, `${manifestName}: layers do not cover the file`);
  return { name: path.basename(manifest.binary, ".gz"), cells: manifest.grid.nlat * manifest.grid.nlon, packed };
}

function plainGrid(manifestName: string): Grid {
  const { raster } = readJson(manifestName);
  return { name: path.basename(raster.file, ".gz"), cells: raster.layerCells, packed: unpack(raster.file) };
}

const check = process.argv.includes("--check");
for (const load of [
  () => shuffledGrid("manifest.json"),
  () => shuffledGrid("worldclim10m.manifest.json"),
  () => plainGrid("nex-gddp.json"),
  () => plainGrid("flood-river.aqueduct.json"),
]) {
  const { name, cells, packed } = load();
  const slices = packed.length / 2 / cells;
  assert.ok(Number.isInteger(slices), `${name}: ${packed.length} bytes do not fit ${cells} cells`);
  const file = cellFilePath(name);
  const stored = check ? fs.readFileSync(file) : Buffer.alloc(packed.length);
  assert.equal(stored.length, packed.length, `${name}: wrong size`);
  for (let slice = 0; slice < slices; slice++) {
    for (let cell = 0; cell < cells; cell++) {
      const from = (slice * cells + cell) * 2;
      const to = (cell * slices + slice) * 2;
      if (!check) {
        stored[to] = packed[from];
        stored[to + 1] = packed[from + 1];
      } else if (stored[to] !== packed[from] || stored[to + 1] !== packed[from + 1]) {
        assert.fail(`${name}: slice ${slice}, cell ${cell} differs`);
      }
    }
  }
  if (!check) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Rename, so that a server running from this folder never sees half a file.
    const temporary = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, stored);
    fs.renameSync(temporary, file);
  }
  console.log(`${check ? "checked" : "wrote"} ${name}: ${slices} values for each of ${cells} cells`);
}
