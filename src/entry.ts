export const MAX_CODE_POINTS = 1000;

export const ENTRY_TEXT = [
  "A letter is written once\nand arrives each time it is read.",
  "I wrote this in pencil\nat the kitchen table\nand folded it twice.\nIt waited.",
  "Then you opened it.",
  "Thank you for being where it arrived.\nUntil you, it was paper.",
].join("\n\n");

export type EntryValidation = {
  ok: boolean;
  errors: string[];
};

export type EntryStats = {
  codePoints: number;
  bytes: number;
  words: number;
  sentences: number;
  paragraphs: number;
};

export function countCodePoints(text: string): number {
  return [...text].length;
}

export function validateEntry(text: unknown): EntryValidation {
  const errors: string[] = [];
  if (typeof text !== "string") {
    return { ok: false, errors: ["entry must be a string"] };
  }
  if (!text.isWellFormed()) errors.push("entry contains lone surrogates");
  const codePoints = countCodePoints(text);
  if (codePoints < 1) errors.push("entry is empty");
  if (codePoints > MAX_CODE_POINTS) {
    errors.push(`entry has ${codePoints} code points; max is ${MAX_CODE_POINTS}`);
  }
  if (codePoints > 0 && text.trim() === "") errors.push("entry is only whitespace");
  return { ok: errors.length === 0, errors };
}

export function renderEntry(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

export function measureEntry(text: string): EntryStats {
  const trimmed = text.trim();
  return {
    codePoints: countCodePoints(text),
    bytes: Buffer.byteLength(text, "utf8"),
    words: trimmed === "" ? 0 : trimmed.split(/\s+/).length,
    sentences: (trimmed.match(/[.!?]+(?=\s|$)/g) ?? []).length,
    paragraphs: trimmed === "" ? 0 : trimmed.split(/\n\s*\n/).length,
  };
}
