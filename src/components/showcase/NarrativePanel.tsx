export function NarrativePanel({
  title,
  body,
  secondaryFiles,
  demoGuideSectionLink,
}: {
  title: string;
  body: string;
  secondaryFiles?: Array<{ path: string; description: string }>;
  demoGuideSectionLink?: string;
}) {
  const paragraphs = body.split("\n\n");

  return (
    <div className="flex flex-col gap-6 overflow-y-auto pr-4">
      <div>
        <h2 className="text-2xl font-semibold leading-tight">{title}</h2>
      </div>

      <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      {secondaryFiles && secondaryFiles.length > 0 && (
        <div className="border-t border-border pt-4">
          <div className="text-xs font-semibold uppercase text-muted-foreground mb-2">
            See also
          </div>
          <ul className="space-y-1">
            {secondaryFiles.map((file, i) => (
              <li key={i} className="text-xs text-muted-foreground">
                <code className="font-mono">{file.path}</code>
                {file.description && (
                  <span className="ml-1 text-foreground/60">
                    - {file.description}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {demoGuideSectionLink && (
        <div className="border-t border-border pt-4">
          <div className="text-xs font-semibold uppercase text-muted-foreground mb-2">
            Related in demo guide
          </div>
          <div className="text-xs text-muted-foreground">
            {demoGuideSectionLink}
          </div>
        </div>
      )}
    </div>
  );
}
