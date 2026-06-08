import { CodePanel } from "./CodePanel";
import { NarrativePanel } from "./NarrativePanel";

type SlideProps = {
  data: {
    slug: string;
    narrativeTitle: string;
    narrativeBody: string;
    secondaryFiles?: Array<{ path: string; description: string }>;
    demoGuideSectionLink?: string;
    code: string;
    highlightedHtml: string;
    language: string;
    lineCount: number;
  };
};

export function Slide({ data }: SlideProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-8 p-8 md:grid-cols-1 md:gap-4">
      <NarrativePanel
        title={data.narrativeTitle}
        body={data.narrativeBody}
        secondaryFiles={data.secondaryFiles}
        demoGuideSectionLink={data.demoGuideSectionLink}
      />
      <CodePanel
        code={data.code}
        highlightedHtml={data.highlightedHtml}
        language={data.language}
        lineCount={data.lineCount}
      />
    </div>
  );
}
