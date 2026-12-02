import { readFileSync, statSync } from "node:fs";

/** The largest input file the agent reads. A mandate with its signature is about 7 KB. */
const MAX_INPUT_BYTES = 64 * 1024;

/** Reads a small JSON file, refusing a large one before it is read. */
export function readJsonFile(path: string, what: string): unknown {
  let size: number;
  try {
    size = statSync(path).size;
  } catch {
    throw new Error(`The ${what} file ${path} couldn't be found.`);
  }
  if (size > MAX_INPUT_BYTES) throw new Error(`The ${what} file is too large to be one.`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`The ${what} file is not valid JSON.`);
  }
}
