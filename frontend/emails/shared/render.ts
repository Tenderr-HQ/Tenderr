import { prerender } from "react-dom/static";
import type { ReactElement } from "react";

export async function renderEmail(element: ReactElement) {
  const { prelude } = await prerender(element);
  const html = await new Response(prelude).text();
  // Resource hints for browsers are unnecessary in an email client.
  return html.replace(/<link rel="preload" as="image"[^>]*>/g, "");
}
