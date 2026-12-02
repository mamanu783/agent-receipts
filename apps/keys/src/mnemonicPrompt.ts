import type { Readable } from "node:stream";

const WORD_COUNTS = new Set([12, 15, 18, 21, 24]);

/** Checks the shape of a mnemonic without ever repeating it in a message. */
export function cleanMnemonic(text: string): string {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!WORD_COUNTS.has(words.length) || words.some((w) => !/^[a-z]+$/.test(w))) {
    throw new Error("That doesn't look like a recovery phrase: it should be 12 to 24 lowercase words.");
  }
  return words.join(" ");
}

/** Reads the first line of a piped stream. */
async function readFirstLine(input: Readable): Promise<string> {
  let text = "";
  for await (const chunk of input) {
    text += String(chunk);
    if (text.includes("\n")) break;
  }
  return text.split(/\r?\n/)[0] ?? "";
}

/** Reads one line from a terminal without echoing it. */
function readHidden(input: NodeJS.ReadStream, output: NodeJS.WriteStream): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = "";
    const finish = (error?: Error) => {
      input.setRawMode(false);
      input.pause();
      input.off("data", onData);
      output.write("\n");
      if (error) reject(error);
      else resolve(text);
    };
    const onData = (chunk: Buffer) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return finish();
        if (ch === "\u0003") return finish(new Error("Cancelled."));
        if (ch === "\u007f" || ch === "\b") text = text.slice(0, -1);
        else text += ch;
      }
    };
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

/**
 * Asks for the account's recovery phrase. In a terminal it is typed without being shown; when input is piped
 * (a script run) the first line is read. The phrase is held in memory only: it is never saved or printed.
 */
export async function promptMnemonic(
  input: Readable = process.stdin,
  output: NodeJS.WriteStream = process.stderr,
): Promise<string> {
  const tty = input as NodeJS.ReadStream;
  if (tty.isTTY) {
    output.write("Recovery phrase (typed words are not shown): ");
    return cleanMnemonic(await readHidden(tty, output));
  }
  return cleanMnemonic(await readFirstLine(input));
}
