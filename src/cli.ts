import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ENTRY_TEXT, measureEntry, renderEntry, validateEntry } from "./entry.ts";

export const DEFAULT_OUTPUT_PATH = "/output/entry.txt";
const KNOWN_FLAGS = new Set(["--print", "--stats", "--check-only"]);

export type CliIo = {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
};

export function runCli(
  args: string[],
  env: Record<string, string | undefined>,
  io: CliIo,
  text: string = ENTRY_TEXT,
): number {
  const unknown = args.filter((arg) => !KNOWN_FLAGS.has(arg));
  if (unknown.length > 0) {
    io.stderr(`unknown argument(s): ${unknown.join(" ")}\n`);
    io.stderr("usage: node main.ts [--print] [--stats] [--check-only]\n");
    return 2;
  }

  const rendered = renderEntry(text);
  const validation = validateEntry(rendered);
  if (!validation.ok) {
    io.stderr(`invalid entry: ${validation.errors.join("; ")}\n`);
    return 1;
  }

  if (args.includes("--print")) io.stdout(`${rendered}\n`);
  if (args.includes("--stats")) io.stdout(`${JSON.stringify(measureEntry(rendered))}\n`);
  if (args.includes("--check-only") && args.length === 1) io.stdout("entry ok\n");
  if (args.length > 0) return 0;

  const outputPath = resolve(env.ENTRY_OUTPUT_PATH || DEFAULT_OUTPUT_PATH);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, Buffer.from(rendered, "utf8"));
  return 0;
}
