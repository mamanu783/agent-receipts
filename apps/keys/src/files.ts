import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Creates the folder with owner-only access when it does not exist yet. */
export function ensurePrivateDir(dir: string): void {
  if (existsSync(dir)) return;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
}

/**
 * Writes a key file readable by its owner only. A different key file already at that path is never replaced:
 * it may be the only way to open what was sealed to an older key.
 */
export function writeKeyFile(dir: string, name: string, text: string): string {
  const path = join(dir, name);
  if (existsSync(path)) {
    if (readFileSync(path, "utf8") !== text) {
      throw new Error(`A different key file is already at ${path}. Move it somewhere safe first; it may open older receipts.`);
    }
    chmodSync(path, 0o600);
    return path;
  }
  writeFileSync(path, text, { mode: 0o600, flag: "wx" });
  chmodSync(path, 0o600);
  return path;
}

/** Writes the public card, replacing an older one (a card changes when the key is rotated). */
export function writeCardFile(dir: string, text: string): string {
  const path = join(dir, "card.json");
  writeFileSync(path, text, { mode: 0o644 });
  return path;
}
