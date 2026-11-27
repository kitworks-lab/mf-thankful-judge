import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runCli } from "../src/cli.ts";
import { MAX_CODE_POINTS, measureEntry } from "../src/entry.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const tempDir = mkdtempSync(join(tmpdir(), "thankful-verify-"));
let mode = "subprocess";

function run(outputPath: string): Buffer {
  const result = spawnSync(process.execPath, ["main.ts"], {
    cwd: root,
    env: { ...process.env, ENTRY_OUTPUT_PATH: outputPath },
    encoding: "utf8",
  });
  if (result.error) {
    mode = `in-process (subprocess unavailable: ${result.error.message})`;
    const errors: string[] = [];
    const status = runCli([], { ENTRY_OUTPUT_PATH: outputPath }, {
      stdout: () => {},
      stderr: (chunk) => errors.push(chunk),
    });
    if (status !== 0) throw new Error(`entry generation failed: ${errors.join("")}`);
  } else if (result.status !== 0) {
    throw new Error(`main.ts failed (${result.status}): ${result.stderr}`);
  }
  return readFileSync(outputPath);
}

try {
  const first = run(join(tempDir, "a", "entry.txt"));
  const second = run(join(tempDir, "b", "entry.txt"));
  if (!first.equals(second)) throw new Error("output is not byte-for-byte deterministic");

  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(first);
  if (text.startsWith("\uFEFF")) throw new Error("output starts with a BOM");
  const stats = measureEntry(text);
  if (stats.codePoints < 1 || stats.codePoints > MAX_CODE_POINTS) {
    throw new Error(`code point count out of range: ${stats.codePoints}`);
  }
  if (text.trim() === "") throw new Error("output is only whitespace");

  process.stdout.write(`verify: ok via ${mode} (deterministic, valid UTF-8, in range, non-whitespace)\n`);
  process.stdout.write(`${JSON.stringify(stats)}\n\n${text}\n`);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
  if (existsSync(tempDir)) process.exitCode = 1;
}
