import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Load a code snippet from a source file by scanning for anchor comments.
 *
 * Anchors are expected to be on their own lines:
 *   // SHOWCASE_START: <slug>
 *   ... code ...
 *   // SHOWCASE_END: <slug>
 *
 * Returns the code between anchors (exclusive of the anchor lines themselves).
 * Trims leading/trailing whitespace.
 */
export async function loadSnippetByAnchor(args: {
  filePath: string;
  startMarker: string;
  endMarker: string;
}): Promise<string> {
  const abs = join(process.cwd(), args.filePath);

  let source: string;
  try {
    source = await readFile(abs, "utf-8");
  } catch (err) {
    throw new Error(
      `Failed to read snippet file ${args.filePath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const lines = source.split("\n");
  let startIdx = -1;
  let endIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(args.startMarker)) startIdx = i;
    if (lines[i].includes(args.endMarker)) endIdx = i;
  }

  if (startIdx === -1 || endIdx === -1) {
    throw new Error(
      `Could not find anchors in ${args.filePath}. Expected to find "${args.startMarker}" and "${args.endMarker}". ` +
      `Found start=${startIdx === -1 ? "not found" : "found"}, end=${endIdx === -1 ? "not found" : "found"}.`
    );
  }

  if (startIdx >= endIdx) {
    throw new Error(
      `Anchors in wrong order in ${args.filePath}: start at line ${startIdx + 1}, end at line ${endIdx + 1}`
    );
  }

  // Extract lines between anchors (exclusive of anchor lines).
  // Trim leading/trailing blank lines to clean up the output.
  const snippet = lines
    .slice(startIdx + 1, endIdx)
    .join("\n")
    .trim();

  if (!snippet) {
    throw new Error(
      `Snippet is empty after extracting anchors from ${args.filePath}`
    );
  }

  return snippet;
}

/**
 * Load and return metadata for a snippet, including the code content and language.
 */
export async function loadSnippet(args: {
  filePath: string;
  startMarker: string;
  endMarker: string;
}): Promise<{
  code: string;
  language: string;
  lineCount: number;
}> {
  const code = await loadSnippetByAnchor(args);
  const language = detectLanguage(args.filePath);
  const lineCount = code.split("\n").length;

  return { code, language, lineCount };
}

function detectLanguage(filePath: string): string {
  if (filePath.endsWith(".ts") || filePath.endsWith(".tsx")) return "typescript";
  if (filePath.endsWith(".js") || filePath.endsWith(".jsx")) return "javascript";
  if (filePath.endsWith(".json")) return "json";
  if (filePath.endsWith(".bash") || filePath.endsWith(".sh")) return "bash";
  return "plaintext";
}
