"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface ContentPreviewProps {
  html: string;
  className?: string;
}

/**
 * Ensure empty paragraphs from the TipTap editor still render as visible
 * line breaks in plain HTML rendering. TipTap outputs `<p></p>` (no <br>),
 * which browsers can collapse to zero height — by inserting a non-breaking
 * space + <br>, we preserve the user's Enter-driven spacing.
 */
function normalizeHtmlForPreview(html: string): string {
  if (!html) return html;
  return html
    .replace(/<p><\/p>/g, "<p><br/></p>")
    .replace(/<p>(\s|&nbsp;)*<\/p>/g, "<p><br/></p>");
}

export function ContentPreview({ html, className }: ContentPreviewProps) {
  const normalized = useMemo(() => normalizeHtmlForPreview(html), [html]);

  return (
    <div
      className={cn(
        "h-full overflow-y-auto scrollbar-hidden rounded-md border bg-white p-8 text-sm text-black dark:bg-[#fafafa]",
        className,
      )}
    >
      <div
        className="preview-content max-w-none"
        dangerouslySetInnerHTML={{ __html: normalized }}
      />
    </div>
  );
}
