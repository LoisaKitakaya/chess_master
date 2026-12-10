import { describe, expect, it } from "vitest";
import { renderSafeMarkdown, slugifyHeading } from "../components/markdown";

describe("MarkdownRenderer security & formatting", () => {
  it("slugifies headings for Table of Contents anchors", () => {
    expect(slugifyHeading("Getting Started")).toBe("getting-started");
    expect(slugifyHeading("Opening Principles ♟️")).toBe("opening-principles");
  });

  it("strips XSS script and event-handler payloads via DOMPurify", () => {
    const malicious =
      '## Getting Started\n\n<script>alert("xss")</script><img src=x onerror="alert(1)" />';
    const html = renderSafeMarkdown(malicious);

    expect(html).toContain('id="getting-started"');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("onerror");
  });

  it("adds rel=noopener noreferrer to external links", () => {
    const html = renderSafeMarkdown("[Lichess](https://lichess.org)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
