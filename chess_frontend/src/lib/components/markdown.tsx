import DOMPurify from "dompurify";
import { marked } from "marked";
import { createEffect, createSignal, type Component } from "solid-js";

interface MarkdownRendererProps {
  markdown: string;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function renderSafeMarkdown(markdown: string): string {
  const rawParsed = marked.parse(markdown, { async: false });
  const rawHtml = typeof rawParsed === "string" ? rawParsed : "";

  const styledHtml = rawHtml
    .replace(/<h1>([\s\S]*?)<\/h1>/g, (_m, inner: string) => {
      const id = slugifyHeading(inner);
      return `<h1 id="${id}" class="text-3xl font-bold my-4 border-b border-primary pb-2">${inner}</h1>`;
    })
    .replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
      const id = slugifyHeading(inner);
      return `<h2 id="${id}" class="text-2xl font-semibold my-3 border-b border-base-300 pb-1 scroll-mt-6">${inner}</h2>`;
    })
    .replace(/<h3>([\s\S]*?)<\/h3>/g, (_m, inner: string) => {
      const id = slugifyHeading(inner);
      return `<h3 id="${id}" class="text-xl font-semibold my-2 scroll-mt-6">${inner}</h3>`;
    })
    .replace(/<p>/g, '<p class="leading-relaxed my-2 text-base-content/90">')
    .replace(/<ul>/g, '<ul class="list-disc pl-6 my-2 space-y-1">')
    .replace(/<ol>/g, '<ol class="list-decimal pl-6 my-2 space-y-1">')
    .replace(
      /<blockquote>/g,
      '<blockquote class="border-l-4 border-primary pl-4 py-2 my-3 bg-base-200 rounded-r">'
    )
    .replace(
      /<a href="(https?:\/\/[^"]+)">/g,
      '<a href="$1" class="link link-primary font-medium" target="_blank" rel="noopener noreferrer">'
    )
    .replace(
      /<a href="(#[^"]+)">/g,
      '<a href="$1" class="link link-primary">'
    )
    .replace(/<table>/g, '<table class="table table-zebra my-4">');

  return DOMPurify.sanitize(styledHtml, {
    ADD_ATTR: ["target", "rel"],
  });
}

const MarkdownRenderer: Component<MarkdownRendererProps> = (props) => {
  const [safeHtml, setSafeHtml] = createSignal("");

  createEffect(() => {
    setSafeHtml(renderSafeMarkdown(props.markdown));
  });

  return <div class="max-w-none" innerHTML={safeHtml()} />;
};

export default MarkdownRenderer;
