export function CodePanel({
  code,
  highlightedHtml,
  language,
  lineCount,
}: {
  code: string;
  highlightedHtml: string;
  language: string;
  lineCount: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-mono text-muted-foreground">
        {language.toUpperCase()} {lineCount} lines
      </div>
      <div className="flex-1 overflow-auto rounded-lg border border-border bg-card p-4">
        <div
          className="font-mono text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      </div>
    </div>
  );
}
