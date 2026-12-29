// Climate grids as plain files: every value of one map cell side by side, two
// bytes each. The server reads only the bytes a place needs and the operating
// system caches them, so no grid is ever unpacked into memory while serving.
// `npm run build:cells` writes the files from the packed grids in data/.
import fs from "node:fs";
import path from "node:path";

export type CellValues = { at(index: number): number };

export function cellFilePath(name: string): string {
  return path.resolve(import.meta.dirname, "..", "dist", "cells", `${name}.bin`);
}

// `index` counts as in the packed grid: slice * cells + cell.
export function openCellFile(name: string, slices: number, cells: number, signed: boolean, file = cellFilePath(name)): CellValues {
  if (!fs.existsSync(file)) throw new Error(`climate cells missing: ${name} (run npm run build:cells)`);
  const expected = slices * cells * 2;
  const fd = fs.openSync(file, "r");
  const size = fs.fstatSync(fd).size;
  if (size !== expected) {
    fs.closeSync(fd);
    throw new Error(`climate cells damaged: ${name} has ${size} bytes, expected ${expected}`);
  }
  const value = Buffer.alloc(2);
  return {
    at(index) {
      if (!(index >= 0 && index < slices * cells)) throw new Error(`climate cells: no value ${index} in ${name}`);
      const slice = Math.floor(index / cells);
      const position = ((index - slice * cells) * slices + slice) * 2;
      if (fs.readSync(fd, value, 0, 2, position) !== 2) throw new Error(`climate cells: no value ${index} in ${name}`);
      return signed ? value.readInt16LE(0) : value.readUInt16LE(0);
    },
  };
}
