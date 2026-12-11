"use client";

import { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import { generateHTML, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

export function ArticleBody({ html }: { html: string }) {
  const [rendered, setRendered] = useState<{ source: string; html: string }>();
  useEffect(() => {
    void Promise.resolve().then(() => {
      let source = html;
      if (html.trimStart().startsWith("{")) {
        try {
          const document = JSON.parse(html) as JSONContent;
          if (document.type === "doc") source = generateHTML(document, [StarterKit]);
        } catch {
          // Retain the original string as text in the sanitized output.
        }
      }
      setRendered({ source: html, html: DOMPurify.sanitize(source, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ["form", "input", "textarea", "select", "button", "style"],
        FORBID_ATTR: ["style"],
      }) });
    });
  }, [html]);
  return <div className="break-words text-base leading-8 [&_a]:text-purple-500 [&_a]:underline [&_h1]:my-5 [&_h1]:text-3xl [&_h2]:my-4 [&_h2]:text-2xl [&_h3]:my-3 [&_h3]:text-xl [&_li]:ml-6 [&_ol]:list-decimal [&_p]:mb-4 [&_ul]:list-disc" dangerouslySetInnerHTML={{ __html: rendered?.source === html ? rendered.html : "" }} />;
}
