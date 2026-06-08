// Import Shiki when available; fall back to basic HTML escaping
let codeToHtml: ((code: string, opts: any) => Promise<string>) | undefined;

try {
  const shiki = require("shiki");
  codeToHtml = shiki.codeToHtml;
} catch (err) {
  // Shiki not installed; use fallback
  codeToHtml = undefined;
}

/**
 * Highlight code using Shiki.
 * Runs at build time (server-side only).
 * Returns HTML string with syntax-highlighted markup.
 * Falls back to basic HTML escaping if Shiki is not available.
 */
export async function highlightCode(args: {
  code: string;
  language: string;
  theme?: string;
}): Promise<string> {
  const theme = args.theme ?? "github-dark";

  try {
    if (!codeToHtml) {
      // Fallback: basic HTML escaping with line wrapping
      const escaped = escapeHtml(args.code);
      const lines = escaped.split("\n");
      const html = `<pre><code>${lines.map((line, i) => `<span class="line" data-line="${i + 1}">${line || "&nbsp;"}</span>`).join("\n")}</code></pre>`;
      return html;
    }

    const html = await codeToHtml(args.code, {
      lang: args.language,
      theme: theme as any,
    });

    return html;
  } catch (err) {
    throw new Error(
      `Failed to highlight code (language: ${args.language}): ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (char) => map[char]);
}

export type HighlightedCode = {
  html: string;
  language: string;
  lineCount: number;
};
