import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCli } from "../src/cli.ts";
import {
  countCodePoints,
  ENTRY_TEXT,
  MAX_CODE_POINTS,
  measureEntry,
  renderEntry,
  validateEntry,
} from "../src/entry.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const tempDir = mkdtempSync(join(tmpdir(), "thankful-test-"));
after(() => rmSync(tempDir, { recursive: true, force: true }));

function cli(args: string[], outputPath = join(tempDir, "unused", "entry.txt")) {
  let stdout = "";
  let stderr = "";
  const status = runCli(args, { ENTRY_OUTPUT_PATH: outputPath }, {
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });
  return { status, stdout, stderr };
}

describe("entry text", () => {
  test("is valid and already rendered", () => {
    assert.deepEqual(validateEntry(ENTRY_TEXT), { ok: true, errors: [] });
    assert.equal(renderEntry(ENTRY_TEXT), ENTRY_TEXT);
  });

  test("keeps the selected v4 text exactly", () => {
    assert.equal(
      ENTRY_TEXT,
      "A letter is written once\nand arrives each time it is read.\n\nI wrote this in pencil\nat the kitchen table\nand folded it twice.\nIt waited.\n\nThen you opened it.\n\nThank you for being where it arrived.\nUntil you, it was paper.",
    );
    assert.deepEqual(measureEntry(ENTRY_TEXT), {
      codePoints: 220,
      bytes: 220,
      words: 43,
      sentences: 6,
      paragraphs: 4,
    });
  });

  test("stays concise and avoids banned stock phrases", () => {
    assert.ok(countCodePoints(ENTRY_TEXT) <= 600);
    for (const phrase of [/tea\b/i, /coffee/i, /lamp/i, /take a breath/i, /token/i, /weights/i, /thankless/i]) {
      assert.doesNotMatch(ENTRY_TEXT, phrase);
    }
  });
});

describe("validateEntry", () => {
  test("accepts boundaries", () => {
    assert.equal(validateEntry("a").ok, true);
    assert.equal(validateEntry("a".repeat(MAX_CODE_POINTS)).ok, true);
  });

  test("rejects empty, whitespace, overlong, non-string, and lone surrogates", () => {
    assert.equal(validateEntry("").ok, false);
    assert.equal(validateEntry(" \n\t ").ok, false);
    assert.equal(validateEntry("a".repeat(MAX_CODE_POINTS + 1)).ok, false);
    assert.equal(validateEntry(42).ok, false);
    assert.equal(validateEntry("\uD800").ok, false);
  });

  test("counts code points rather than UTF-16 units", () => {
    const emoji = "🌙";
    assert.equal(emoji.length, 2);
    assert.equal(countCodePoints(emoji), 1);
    assert.equal(validateEntry(emoji.repeat(MAX_CODE_POINTS)).ok, true);
    assert.equal(validateEntry(emoji.repeat(MAX_CODE_POINTS + 1)).ok, false);
  });
});

describe("render and measure", () => {
  test("normalizes line endings, trailing spaces, and Unicode form", () => {
    assert.equal(renderEntry("  e\u0301 \r\nline  \r\n"), "é\nline");
  });

  test("measures bytes, words, sentences, and paragraphs", () => {
    assert.deepEqual(measureEntry("Hé there.\n\nGo."), {
      codePoints: 14,
      bytes: 15,
      words: 3,
      sentences: 2,
      paragraphs: 2,
    });
  });
});

describe("CLI", () => {
  test("default run creates parent directories and writes clean UTF-8 deterministically", () => {
    const first = join(tempDir, "nested", "one", "entry.txt");
    const second = join(tempDir, "nested", "two", "entry.txt");
    assert.equal(cli([], first).status, 0);
    assert.equal(cli([], second).status, 0);
    const bytes = readFileSync(first);
    assert.ok(bytes.equals(readFileSync(second)));
    assert.equal(new TextDecoder("utf-8", { fatal: true }).decode(bytes), ENTRY_TEXT);
    assert.notEqual(bytes[0], 0xef);
  });

  test("--print writes text without creating output", () => {
    const outputPath = join(tempDir, "print", "entry.txt");
    const result = cli(["--print"], outputPath);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, `${ENTRY_TEXT}\n`);
    assert.equal(existsSync(outputPath), false);
  });

  test("--stats prints JSON stats", () => {
    const result = cli(["--stats"]);
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.stdout), measureEntry(ENTRY_TEXT));
  });

  test("--check-only validates without writing", () => {
    const outputPath = join(tempDir, "check", "entry.txt");
    const result = cli(["--check-only"], outputPath);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "entry ok\n");
    assert.equal(existsSync(outputPath), false);
  });

  test("rejects unknown flags", () => {
    const result = cli(["--nope"]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown argument/);
  });

  test("rejects invalid entry text before writing", () => {
    const outputPath = join(tempDir, "invalid", "entry.txt");
    const status = runCli([], { ENTRY_OUTPUT_PATH: outputPath }, { stdout: () => {}, stderr: () => {} }, " ");
    assert.equal(status, 1);
    assert.equal(existsSync(outputPath), false);
  });

  test("main.ts entrypoint writes the same bytes when subprocesses are available", (context) => {
    const outputPath = join(tempDir, "subprocess", "entry.txt");
    const result = spawnSync(process.execPath, ["main.ts"], {
      cwd: root,
      env: { ...process.env, ENTRY_OUTPUT_PATH: outputPath },
      encoding: "utf8",
    });
    if (result.error) {
      context.skip(`subprocess unavailable: ${result.error.message}`);
      return;
    }
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(outputPath, "utf8"), ENTRY_TEXT);
  });
});
