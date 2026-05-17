"use client";

import { useMemo } from "react";
import katex from "katex";
import { cn } from "@/lib/utils";

interface LatexPreviewProps {
  latex: string;
  className?: string;
}

function renderLatexToHTML(src: string): string {
  let html = src;

  // Strip comments
  html = html.replace(/%.*$/gm, "");

  // Block math: \[ ... \] and $$ ... $$
  html = html.replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => {
    try {
      return `<div style="margin:1rem 0;text-align:center">${katex.renderToString(m.trim(), { displayMode: true, throwOnError: false })}</div>`;
    } catch {
      return `<div style="margin:1rem 0;text-align:center;color:#ef4444">[Math Error]</div>`;
    }
  });
  html = html.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => {
    try {
      return `<div style="margin:1rem 0;text-align:center">${katex.renderToString(m.trim(), { displayMode: true, throwOnError: false })}</div>`;
    } catch {
      return `<div style="margin:1rem 0;text-align:center;color:#ef4444">[Math Error]</div>`;
    }
  });

  // Equation environment
  html = html.replace(/\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g, (_, m) => {
    try {
      return `<div style="margin:1rem 0;text-align:center">${katex.renderToString(m.trim(), { displayMode: true, throwOnError: false })}</div>`;
    } catch {
      return `<div style="margin:1rem 0;text-align:center;color:#ef4444">[Math Error]</div>`;
    }
  });

  // Inline math: $ ... $
  html = html.replace(/\$([^$\n]+?)\$/g, (_, m) => {
    try {
      return katex.renderToString(m.trim(), { displayMode: false, throwOnError: false });
    } catch {
      return `<span style="color:#ef4444">[Math Error]</span>`;
    }
  });

  // Sections
  html = html.replace(/\\section\{([^}]*)\}/g, '<h2 style="margin-top:1.5rem;margin-bottom:0.75rem;font-size:1.25rem;font-weight:700;border-bottom:1px solid #e5e7eb;padding-bottom:0.25rem">$1</h2>');
  html = html.replace(/\\subsection\{([^}]*)\}/g, '<h3 style="margin-top:1rem;margin-bottom:0.5rem;font-size:1.125rem;font-weight:600">$1</h3>');
  html = html.replace(/\\subsubsection\{([^}]*)\}/g, '<h4 style="margin-top:0.75rem;margin-bottom:0.25rem;font-size:1rem;font-weight:600">$1</h4>');

  // Title, author, date (preamble)
  html = html.replace(/\\title\{([^}]*)\}/g, '<h1 style="margin-top:1rem;margin-bottom:0.25rem;font-size:1.5rem;font-weight:700;text-align:center">$1</h1>');
  html = html.replace(/\\author\{([^}]*)\}/g, '<p style="text-align:center;color:#6b7280">$1</p>');
  html = html.replace(/\\date\{([^}]*)\}/g, '<p style="text-align:center;font-size:0.875rem;color:#6b7280;margin-bottom:1rem">$1</p>');
  html = html.replace(/\\maketitle/g, '<hr style="margin:1rem 0"/>');

  // Text formatting
  html = html.replace(/\\textbf\{([^}]*)\}/g, "<strong>$1</strong>");
  html = html.replace(/\\textit\{([^}]*)\}/g, "<em>$1</em>");
  html = html.replace(/\\underline\{([^}]*)\}/g, '<u>$1</u>');
  html = html.replace(/\\emph\{([^}]*)\}/g, "<em>$1</em>");

  // Enumerate
  html = html.replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_, inner) => {
    const items = inner.split(/\\item\s*/).filter((s: string) => s.trim());
    return `<ol style="list-style-type:decimal;padding-left:1.5rem;margin:0.5rem 0">${items.map((it: string) => `<li style="margin:0.25rem 0">${it.trim()}</li>`).join("")}</ol>`;
  });

  // Itemize
  html = html.replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_, inner) => {
    const items = inner.split(/\\item\s*/).filter((s: string) => s.trim());
    return `<ul style="list-style-type:disc;padding-left:1.5rem;margin:0.5rem 0">${items.map((it: string) => `<li style="margin:0.25rem 0">${it.trim()}</li>`).join("")}</ul>`;
  });

  // Table (basic tabular)
  html = html.replace(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, (_, inner) => {
    const rows = inner.split("\\\\").filter((r: string) => r.trim() && !r.trim().startsWith("\\hline"));
    const tableRows = rows.map((row: string) => {
      const cells = row.split("&").map((c: string) => c.trim());
      return `<tr>${cells.map((c: string) => `<td style="border:1px solid #d1d5db;padding:0.375rem 0.75rem">${c}</td>`).join("")}</tr>`;
    });
    return `<div style="margin:1rem 0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;border:1px solid #d1d5db;font-size:0.875rem">${tableRows.join("")}</table></div>`;
  });
  html = html.replace(/\\begin\{table\}(\[.*?\])?([\s\S]*?)\\end\{table\}/g, "$2");
  html = html.replace(/\\centering/g, "");
  html = html.replace(/\\label\{[^}]*\}/g, "");
  html = html.replace(/\\hline/g, "");

  // Figure
  html = html.replace(/\\begin\{figure\}(\[.*?\])?([\s\S]*?)\\end\{figure\}/g, (_, _pos, inner) => {
    return `<div style="margin:1rem 0;text-align:center">${inner}</div>`;
  });
  html = html.replace(/\\includegraphics(\[.*?\])?\{([^}]*)\}/g, '<img src="$2" style="margin:0 auto;max-width:100%;border-radius:0.25rem" alt="figure"/>');
  html = html.replace(/\\caption\{([^}]*)\}/g, '<p style="text-align:center;font-size:0.875rem;color:#6b7280;margin-top:0.25rem;font-style:italic">$1</p>');

  // Newline and paragraph
  html = html.replace(/\\\\/g, "<br/>");
  html = html.replace(/\\newline/g, "<br/>");
  html = html.replace(/\\par\b/g, '<div style="height:0.75rem"></div>');

  // Strip remaining LaTeX commands that don't render
  html = html.replace(/\\(documentclass|usepackage|begin\{document\}|end\{document\}|tableofcontents|newpage|clearpage|pagebreak|vspace|hspace|noindent|bigskip|medskip|smallskip)(\{[^}]*\}|\[[^\]]*\])*/g, "");
  html = html.replace(/\\ref\{[^}]*\}/g, "[ref]");
  html = html.replace(/\\cite\{([^}]*)\}/g, "[$1]");

  // Paragraphs from double newlines, line breaks from single newlines
  html = html.replace(/\n{2,}/g, '</p><p style="margin:0.5rem 0;line-height:1.625">');
  html = html.replace(/\n/g, "<br/>");
  html = `<p style="margin:0.5rem 0;line-height:1.625">${html}</p>`;
  html = html.replace(
    /<p style="margin:0.5rem 0;line-height:1.625">(\s|<br\/>)*<\/p>/g,
    '<p style="margin:0.5rem 0;line-height:1.625;min-height:1.2em">&nbsp;</p>',
  );

  return html;
}

export function LatexPreview({ latex, className }: LatexPreviewProps) {
  const rendered = useMemo(() => renderLatexToHTML(latex), [latex]);

  return (
    <div
      className={cn(
        "h-full overflow-y-auto rounded-md border bg-white p-8 text-sm text-black dark:bg-[#fafafa]",
        className,
      )}
    >
      <div
        className="preview-content max-w-none font-serif"
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
    </div>
  );
}
