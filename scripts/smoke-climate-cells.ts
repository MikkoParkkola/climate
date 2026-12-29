// The cell reader finds the right value and refuses missing or cut-off files.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openCellFile } from "../server/cell-file";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "climate-cells-"));
const file = path.join(dir, "test.bin");
// 2 slices of 3 cells, stored cell by cell: slice 0 is 1,2,3 and slice 1 is -4,-5,-6.
const stored = Buffer.from(Int16Array.from([1, -4, 2, -5, 3, -6]).buffer);
fs.writeFileSync(file, stored);
const cells = openCellFile("test", 2, 3, true, file);
assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => cells.at(i)), [1, 2, 3, -4, -5, -6]);
assert.throws(() => cells.at(6), /no value/);
fs.writeFileSync(path.join(dir, "short.bin"), stored.subarray(0, 11));
assert.throws(() => openCellFile("short", 2, 3, true, path.join(dir, "short.bin")), /damaged/);
assert.throws(() => openCellFile("none", 2, 3, true, path.join(dir, "none.bin")), /missing/);
fs.rmSync(dir, { recursive: true });
console.log("climate cells smoke passed");
