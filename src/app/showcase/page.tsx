import { SHOWCASE_SNIPPETS } from "@/lib/showcase/snippets";
import { loadSnippet } from "@/lib/showcase/loader";
import { highlightCode } from "@/lib/showcase/highlight";
import { Gallery } from "@/components/showcase/Gallery";

export const metadata = {
  title: "Code Tour - RetailZero",
  description: "Explore the code behind Auth0's pillars in RetailZero.",
};

type SnippetData = {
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

export default async function ShowcasePage() {
  const snippets: SnippetData[] = [];

  for (const meta of SHOWCASE_SNIPPETS) {
    try {
      const { code, language, lineCount } = await loadSnippet({
        filePath: meta.filePath,
        startMarker: meta.startMarker,
        endMarker: meta.endMarker,
      });

      const highlightedHtml = await highlightCode({
        code,
        language,
        theme: "github-dark",
      });

      snippets.push({
        slug: meta.slug,
        narrativeTitle: meta.narrativeTitle,
        narrativeBody: meta.narrativeBody,
        secondaryFiles: meta.secondaryFiles,
        demoGuideSectionLink: meta.demoGuideSectionLink,
        code,
        highlightedHtml,
        language,
        lineCount,
      });
    } catch (err) {
      console.error(`Failed to load snippet for ${meta.slug}:`, err);
      throw err;
    }
  }

  return (
    <div className="h-screen w-screen bg-background">
      <Gallery snippets={snippets} />
    </div>
  );
}
