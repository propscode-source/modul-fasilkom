"use client";

/**
 * DOCX export service using the `docx` npm package.
 * Generates a Word-compatible .docx file from module content,
 * keeping fidelity with the live preview (preview-content CSS).
 */
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  TableOfContents,
  PageBreak,
  Header,
  Footer,
  PageNumber,
  Tab,
  TabStopPosition,
  TabStopType,
  AlignmentType,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  VerticalAlignSection,
  SectionType,
  type ISectionOptions,
} from "docx";
import type { Module, ModuleContent, ModuleSection } from "@/types/module";
import {
  type TemplateConfig,
  PAGE_SIZES_MM,
  DEFAULT_TEMPLATE_CONFIG,
  mergeTemplateConfig,
} from "@/types/template";
import { preprocessLatexInHtml } from "./latex-to-image";

const TABLE_BORDER_COLOR = "D1D5DB"; // matches preview .preview-content table
const TABLE_HEADER_FILL = "F3F4F6";

interface ExportDocxOptions {
  module: Module;
  template?: TemplateConfig;
}

const cellBorder = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: TABLE_BORDER_COLOR,
};

const cellAllBorders = {
  top: cellBorder,
  bottom: cellBorder,
  left: cellBorder,
  right: cellBorder,
};

const SPECIAL_OWN_PAGE = new Set([
  "penutup",
  "daftar-pustaka",
]);

function stripLeadingHeading(html: string, title?: string): string {
  if (!title || !html) return html;
  const match = html.match(/^\s*<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/i);
  if (!match) return html;
  const headingText = match[2].replace(/<[^>]+>/g, "").trim();
  if (headingText.toLowerCase() === title.trim().toLowerCase()) {
    return html.slice(match[0].length).trim();
  }
  return html;
}

/**
 * Generate a professional DOCX document from a module.
 * Returns a Blob suitable for downloading.
 */
export async function generateDocx({
  module,
  template: rawTemplate,
}: ExportDocxOptions): Promise<Blob> {
  const template = mergeTemplateConfig(rawTemplate);
  const dim = PAGE_SIZES_MM[template.layout.pageSize];
  const isLandscape = template.layout.orientation === "landscape";
  const pageW = isLandscape ? dim.h : dim.w;
  const pageH = isLandscape ? dim.w : dim.h;

  const content: ModuleContent =
    (module.content as unknown as ModuleContent) ?? { sections: [] };
  const sections = [...(content.sections ?? [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );

  const baseFontSize = template.typography.baseSize * 2; // half-points
  const headingFontSize = template.typography.headingSize
    ? template.typography.headingSize * 2
    : Math.round(baseFontSize * template.typography.headingScale);
  const h2FontSize = Math.round(headingFontSize * 0.85);
  const h3FontSize = Math.round(headingFontSize * 0.72);
  const fontName = getFontName(template.typography.fontFamily);
  const headingFontName = getFontName(
    template.typography.headingFamily ?? template.typography.fontFamily,
  );
  const lineSpacing = Math.round(template.layout.lineSpacing * 240);

  // ── Build document blocks grouped into sections ──────────────────
  // Each pertemuan divider becomes its own section with vertical centering,
  // so the title block sits in the middle of the page (Word's per-section
  // verticalAlign is the only way to truly vertically center content).
  type DocBlock = Paragraph | TableOfContents | Table;
  const sectionGroups: { children: DocBlock[]; verticallyCentered?: boolean }[] = [];
  let blocks: DocBlock[] = [];

  function flushSection() {
    if (blocks.length === 0) return;
    sectionGroups.push({ children: blocks });
    blocks = [];
  }

  // ── Cover page ────────────────────────────────────────────────────
  if (template.cover.enabled) {
    // Logo at top
    if (template.cover.logoUrl && template.cover.logoPosition === "top") {
      const logoRun = await buildImageRunFromUrl(
        template.cover.logoUrl,
        template.cover.logoSize ?? 96,
      );
      if (logoRun) {
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 600, after: 400 },
            children: [logoRun],
          }),
        );
      }
    }

    const coverBg = template.cover.backgroundColor ?? "#ffffff";
    const coverBgHex =
      coverBg.replace("#", "").substring(0, 6) || "FFFFFF";
    const accentColor =
      coverBgHex.toUpperCase() === "FFFFFF" ? "1F4E79" : coverBgHex;

    blocks.push(new Paragraph({ spacing: { before: 2400 } }));

    // Decorative line above title
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: 12,
            color: accentColor,
            space: 8,
          },
        },
        children: [new TextRun({ text: "" })],
      }),
    );

    // "MODUL PRAKTIKUM" header
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: "MODUL PRAKTIKUM",
            bold: true,
            size: Math.round(baseFontSize * 1.4),
            font: headingFontName,
            color: accentColor,
            characterSpacing: 80,
          }),
        ],
      }),
    );

    // Title
    const displayTitle =
      template.cover.title || module.title || "Modul Praktikum";
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: displayTitle,
            bold: true,
            size: Math.round(baseFontSize * 2),
            font: headingFontName,
            color: "1A1A28",
          }),
        ],
      }),
    );

    // Subtitle / subject
    if (template.cover.subtitle || module.subject) {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: template.cover.subtitle || module.subject || "",
              size: Math.round(baseFontSize * 1.3),
              font: fontName,
              color: "555555",
            }),
          ],
        }),
      );
    }

    // Decorative line below subtitle
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 600 },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: 12,
            color: accentColor,
            space: 8,
          },
        },
        children: [new TextRun({ text: "" })],
      }),
    );

    // Logo at center
    if (template.cover.logoUrl && template.cover.logoPosition === "center") {
      const logoRun = await buildImageRunFromUrl(
        template.cover.logoUrl,
        template.cover.logoSize ?? 96,
      );
      if (logoRun) {
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 600 },
            children: [logoRun],
          }),
        );
      }
    }

    // Metadata
    blocks.push(new Paragraph({ spacing: { before: 800 } }));

    // "Disusun Oleh" + lecturer
    if (template.cover.showLecturer !== false && module.lecturer) {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: "DISUSUN OLEH",
              size: Math.round(baseFontSize * 0.85),
              font: fontName,
              color: "666666",
              characterSpacing: 40,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [
            new TextRun({
              text: module.lecturer,
              bold: true,
              size: Math.round(baseFontSize * 1.05),
              font: headingFontName,
              color: "1E1E28",
            }),
          ],
        }),
      );
    }

    const metaLines: string[] = [];
    if (template.cover.showProgram !== false && module.program)
      metaLines.push(module.program);
    if (module.semester) metaLines.push(`Semester ${module.semester}`);
    if (module.lab) metaLines.push(`Laboratorium ${module.lab}`);
    if (template.cover.showAcademicYear !== false && module.academic_year)
      metaLines.push(`Tahun Akademik ${module.academic_year}`);

    for (const line of metaLines) {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: line,
              size: baseFontSize,
              font: fontName,
              color: "444444",
            }),
          ],
        }),
      );
    }

    blocks.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // ── Content spacing (needed by Kata Pengantar and subsequent sections) ──
  const spacingAfter = Math.round(template.typography.paragraphSpacing * 20);

  // ── Kata Pengantar (rendered before TOC) ─────────────────────────
  for (const section of sections) {
    if (section.type !== "kata-pengantar") continue;

    if (section.title) {
      blocks.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120, line: lineSpacing },
          children: [
            new TextRun({
              text: section.title,
              bold: true,
              size: headingFontSize,
              font: headingFontName,
            }),
          ],
        }),
      );
    }

    if (section.content) {
      const elements = await parseHtmlToDocx(
        stripLeadingHeading(section.content, section.title),
        baseFontSize,
        lineSpacing,
        spacingAfter,
        fontName,
        headingFontName,
        template,
        { h1: headingFontSize, h2: h2FontSize, h3: h3FontSize },
      );
      blocks.push(...elements);
    }

    blocks.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // ── Table of Contents ─────────────────────────────────────────────
  if (content.toc !== false && sections.length > 0) {
    blocks.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        children: [
          new TextRun({
            text: "Daftar Isi",
            bold: true,
            size: headingFontSize,
            font: headingFontName,
          }),
        ],
      }),
      new TableOfContents("Daftar Isi", {
        hyperlink: true,
        headingStyleRange: "1-3",
      }),
    );
  }

  // ── Content sections ──────────────────────────────────────────────
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];

    // Skip cover, daftar-isi & kata-pengantar — already handled above
    if (
      section.type === "cover" ||
      section.type === "daftar-isi" ||
      section.type === "kata-pengantar"
    ) {
      continue;
    }

    // ── Kata Pengantar / Penutup / Daftar Pustaka → own page ────────
    if (SPECIAL_OWN_PAGE.has(section.type)) {
      blocks.push(new Paragraph({ children: [new PageBreak()] }));

      if (section.title) {
        blocks.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120, line: lineSpacing },
            children: [
              new TextRun({
                text: section.title,
                bold: true,
                size: headingFontSize,
                font: headingFontName,
              }),
            ],
          }),
        );
      }

      if (section.content) {
        const elements = await parseHtmlToDocx(
          stripLeadingHeading(section.content, section.title),
          baseFontSize,
          lineSpacing,
          spacingAfter,
          fontName,
          headingFontName,
          template,
          { h1: headingFontSize, h2: h2FontSize, h3: h3FontSize },
        );
        blocks.push(...elements);
      }

      continue;
    }

    // ── Pertemuan → centered divider section + content section ──────
    if (section.type === "pertemuan") {
      // Close the previous section so the divider starts on a fresh page,
      // then emit the divider as its own vertically-centered section.
      flushSection();
      const dividerBlocks: DocBlock[] = [];
      pushPertemuanDivider(dividerBlocks, section, template, baseFontSize, fontName, headingFontName);
      sectionGroups.push({ children: dividerBlocks, verticallyCentered: true });

      if (section.content) {
        const elements = await parseHtmlToDocx(
          stripLeadingHeading(section.content, section.title),
          baseFontSize,
          lineSpacing,
          spacingAfter,
          fontName,
          headingFontName,
          template,
          { h1: headingFontSize, h2: h2FontSize, h3: h3FontSize },
        );
        blocks.push(...elements);
      }

      // Collect sub-sections that belong to this pertemuan
      while (
        i + 1 < sections.length &&
        !SPECIAL_OWN_PAGE.has(sections[i + 1].type) &&
        sections[i + 1].type !== "pertemuan" &&
        sections[i + 1].type !== "cover" &&
        sections[i + 1].type !== "daftar-isi"
      ) {
        i++;
        const sub = sections[i];
        if (sub.title) {
          blocks.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 240, after: 120, line: lineSpacing },
              children: [
                new TextRun({
                  text: sub.title,
                  bold: true,
                  size: h2FontSize,
                  font: headingFontName,
                }),
              ],
            }),
          );
        }
        if (sub.content) {
          const elements = await parseHtmlToDocx(
            stripLeadingHeading(sub.content, sub.title),
            baseFontSize,
            lineSpacing,
            spacingAfter,
            fontName,
            headingFontName,
            template,
          );
          blocks.push(...elements);
        }
      }

      continue;
    }

    // ── Regular section ─────────────────────────────────────────────
    if (section.title) {
      blocks.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120, line: lineSpacing },
          children: [
            new TextRun({
              text: section.title,
              bold: true,
              size: headingFontSize,
              font: headingFontName,
            }),
          ],
        }),
      );
    }

    if (section.content) {
      const elements = await parseHtmlToDocx(
        stripLeadingHeading(section.content, section.title),
        baseFontSize,
        lineSpacing,
        spacingAfter,
        fontName,
        headingFontName,
        template,
      );
      blocks.push(...elements);
    }
  }

  // ── Watermark via header ──────────────────────────────────────────
  const headerChildren: Paragraph[] = [];
  if (template.header.text || module.title) {
    headerChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: template.header.text ?? module.title ?? "",
            size: 16,
            color: "888888",
            font: fontName,
          }),
        ],
      }),
    );
  }
  if (template.watermark.enabled && template.watermark.text) {
    headerChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: template.watermark.text,
            size: 120,
            color: "C0C0C0",
            font: fontName,
            bold: true,
          }),
        ],
      }),
    );
  }

  // Flush any trailing content into a final section
  flushSection();
  if (sectionGroups.length === 0) {
    sectionGroups.push({ children: [new Paragraph({})] });
  }

  const sharedHeaders = template.header.enabled
    ? {
        default: new Header({
          children:
            headerChildren.length > 0
              ? headerChildren
              : [new Paragraph({})],
        }),
      }
    : undefined;

  const footerRuns: (TextRun | Tab)[] = [];
  if (template.footer.text) {
    footerRuns.push(
      new TextRun({
        text: template.footer.text,
        size: 16,
        color: "888888",
        font: fontName,
      }),
    );
  }
  const rightParts: (TextRun | Tab)[] = [];
  if (template.footer.showCopyright && template.footer.copyright) {
    rightParts.push(
      new TextRun({
        text: template.footer.copyright,
        size: 16,
        color: "888888",
        font: fontName,
      }),
    );
  }
  if (template.footer.showPageNumber) {
    if (rightParts.length > 0) {
      rightParts.push(
        new TextRun({
          text: "    ",
          size: 16,
          color: "888888",
          font: fontName,
        }),
      );
    }
    rightParts.push(
      new TextRun({
        children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES],
        size: 16,
        color: "888888",
        font: fontName,
      }),
    );
  }
  if (rightParts.length > 0) {
    footerRuns.push(new Tab());
    footerRuns.push(...rightParts);
  }
  const footerParagraphs: Paragraph[] =
    footerRuns.length > 0
      ? [
          new Paragraph({
            tabStops: [
              {
                type: TabStopType.RIGHT,
                position: TabStopPosition.MAX,
              },
            ],
            children: footerRuns,
          }),
        ]
      : [];
  const sharedFooters = template.footer.enabled
    ? {
        default: new Footer({
          children:
            footerParagraphs.length > 0
              ? footerParagraphs
              : [new Paragraph({})],
        }),
      }
    : undefined;

  const docSections: ISectionOptions[] = sectionGroups.map((group, idx) => ({
    properties: {
      page: {
        size: {
          width: `${pageW}mm`,
          height: `${pageH}mm`,
          orientation: isLandscape ? "landscape" : undefined,
        },
        margin: {
          top: `${template.layout.marginTop}mm`,
          right: `${template.layout.marginRight}mm`,
          bottom: `${template.layout.marginBottom}mm`,
          left: `${template.layout.marginLeft}mm`,
        },
      },
      type: SectionType.NEXT_PAGE,
      titlePage: idx === 0 ? template.header.differentFirstPage : false,
      verticalAlign: group.verticallyCentered
        ? VerticalAlignSection.CENTER
        : VerticalAlignSection.TOP,
    },
    headers: sharedHeaders,
    footers: sharedFooters,
    children: group.children,
  }));

  // ── Build the Document ─────────────────────────────────────────────
  const doc = new Document({
    creator: module.lecturer ?? "Modul Praktikum Generator",
    title: module.title ?? "Modul Praktikum",
    description: `Modul praktikum ${module.subject ?? ""}`,
    styles: {
      default: {
        document: {
          run: { font: fontName, size: baseFontSize },
          paragraph: { spacing: { line: lineSpacing } },
        },
        heading1: {
          run: {
            font: headingFontName,
            size: headingFontSize,
            bold: true,
          },
        },
        heading2: {
          run: {
            font: headingFontName,
            size: h2FontSize,
            bold: true,
          },
        },
        heading3: {
          run: {
            font: headingFontName,
            size: h3FontSize,
            bold: true,
          },
        },
      },
    },
    sections: docSections,
  });

  return Packer.toBlob(doc);
}

/**
 * Trigger browser download of the generated DOCX.
 */
export async function downloadDocx(options: ExportDocxOptions): Promise<void> {
  const blob = await generateDocx(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${options.module.title ?? "modul"}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────────────
// Pertemuan divider builder
// ─────────────────────────────────────────────────────────────────────

function pushPertemuanDivider(
  blocks: (Paragraph | TableOfContents | Table)[],
  section: ModuleSection,
  template: TemplateConfig,
  baseFontSize: number,
  fontName: string,
  headingFontName: string,
) {
  const coverBg = template.cover.backgroundColor ?? "#ffffff";
  const coverBgHex =
    coverBg.replace("#", "").substring(0, 6) || "FFFFFF";
  const accentColor =
    coverBgHex.toUpperCase() === "FFFFFF" ? "1F4E79" : coverBgHex;

  const title = section.title ?? "Pertemuan";

  // Top decorative border
  blocks.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 200 },
      border: {
        top: {
          style: BorderStyle.SINGLE,
          size: 24,
          color: accentColor,
          space: 12,
        },
        bottom: {
          style: BorderStyle.SINGLE,
          size: 6,
          color: accentColor,
          space: 12,
        },
      },
      children: [new TextRun({ text: "" })],
    }),
  );

  blocks.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 400 },
      children: [
        new TextRun({
          text: title.toUpperCase(),
          bold: true,
          size: Math.round(baseFontSize * 2.2),
          font: headingFontName,
          color: accentColor,
        }),
      ],
    }),
  );

  // Bottom decorative border
  blocks.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 0 },
      border: {
        top: {
          style: BorderStyle.SINGLE,
          size: 6,
          color: accentColor,
          space: 12,
        },
        bottom: {
          style: BorderStyle.SINGLE,
          size: 24,
          color: accentColor,
          space: 12,
        },
      },
      children: [new TextRun({ text: "" })],
    }),
  );

  // Topic info if available
  const topic = section.metadata?.topic as string | undefined;
  if (topic) {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 400 },
        children: [
          new TextRun({
            text: topic,
            size: baseFontSize,
            font: fontName,
            color: "666666",
            italics: true,
          }),
        ],
      }),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────
// HTML → DOCX conversion
// ─────────────────────────────────────────────────────────────────────

async function parseHtmlToDocx(
  html: string,
  baseFontSize: number,
  lineSpacing: number,
  spacingAfter: number,
  fontName: string,
  headingFontName: string,
  template: TemplateConfig,
  headingSizes?: { h1: number; h2: number; h3: number },
): Promise<(Paragraph | Table)[]> {
  if (!html?.trim()) return [];

  const preprocessed = await preprocessLatexInHtml(
    html,
    template.typography.baseSize,
  );

  const parser = new DOMParser();
  const htmlDoc = parser.parseFromString(preprocessed, "text/html");
  const results: (Paragraph | Table)[] = [];

  function readAlign(el: Element) {
    const style = (el.getAttribute("style") ?? "").toLowerCase();
    const m = style.match(/text-align\s*:\s*(left|center|right|justify)/);
    if (!m) return undefined;
    switch (m[1]) {
      case "center":
        return AlignmentType.CENTER;
      case "right":
        return AlignmentType.RIGHT;
      case "justify":
        return AlignmentType.JUSTIFIED;
      default:
        return AlignmentType.LEFT;
    }
  }

  /** Walk inline content, emit TextRun + ImageRun in document order. */
  async function extractInline(
    node: Node,
    state: {
      bold: boolean;
      italic: boolean;
      underline: boolean;
      code: boolean;
    },
  ): Promise<(TextRun | ImageRun)[]> {
    const runs: (TextRun | ImageRun)[] = [];
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.textContent;
        if (!raw) continue;
        // Guard against base64 leaks
        const t = raw.replace(
          /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/g,
          "[gambar]",
        );
        runs.push(
          new TextRun({
            text: t,
            size: baseFontSize,
            font: state.code ? "Courier New" : fontName,
            bold: state.bold || undefined,
            italics: state.italic || undefined,
            underline: state.underline ? {} : undefined,
          }),
        );
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        runs.push(
          new TextRun({ break: 1, size: baseFontSize, font: fontName }),
        );
        continue;
      }
      if (tag === "img") {
        const ir = await buildInlineImageRun(el);
        if (ir) runs.push(ir);
        continue;
      }
      const next = {
        bold: state.bold || tag === "strong" || tag === "b",
        italic: state.italic || tag === "em" || tag === "i",
        underline: state.underline || tag === "u",
        code: state.code || tag === "code",
      };
      runs.push(...(await extractInline(el, next)));
    }
    return runs;
  }

  async function processNode(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent?.trim();
      if (raw) {
        const t = raw.replace(
          /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/g,
          "[gambar]",
        );
        results.push(
          new Paragraph({
            spacing: { after: spacingAfter, line: lineSpacing },
            children: [
              new TextRun({ text: t, size: baseFontSize, font: fontName }),
            ],
          }),
        );
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    switch (tag) {
      case "p": {
        const align = readAlign(el);
        const children = await extractInline(el, {
          bold: false,
          italic: false,
          underline: false,
          code: false,
        });
        // Preserve empty paragraph as a visible blank line.
        if (children.length === 0) {
          results.push(
            new Paragraph({
              spacing: { after: spacingAfter, line: lineSpacing },
              alignment: align,
              children: [
                new TextRun({ text: " ", size: baseFontSize, font: fontName }),
              ],
            }),
          );
        } else {
          results.push(
            new Paragraph({
              spacing: { after: spacingAfter, line: lineSpacing },
              alignment: align,
              children,
            }),
          );
        }
        break;
      }
      case "h1":
      case "h2":
      case "h3": {
        const lvl = parseInt(tag[1]);
        const hSize = headingSizes
          ? lvl === 1 ? headingSizes.h1 : lvl === 2 ? headingSizes.h2 : headingSizes.h3
          : Math.round(baseFontSize * (lvl === 1 ? 1.55 : lvl === 2 ? 1.3 : 1.1));
        const text = (el.textContent || "").trim();
        results.push(
          new Paragraph({
            heading:
              lvl === 1
                ? HeadingLevel.HEADING_1
                : lvl === 2
                  ? HeadingLevel.HEADING_2
                  : HeadingLevel.HEADING_3,
            spacing: { before: 240, after: 120, line: lineSpacing },
            alignment: readAlign(el),
            children: [
              new TextRun({
                text,
                bold: true,
                size: hSize,
                font: headingFontName,
              }),
            ],
          }),
        );
        break;
      }
      case "ul":
      case "ol": {
        const items = Array.from(el.querySelectorAll(":scope > li"));
        for (let i = 0; i < items.length; i++) {
          const li = items[i];
          // Inline content of <li>, skipping nested lists
          const cloned = li.cloneNode(true) as Element;
          const nested = Array.from(
            cloned.querySelectorAll(":scope > ul, :scope > ol"),
          );
          for (const n of nested) n.remove();
          const inlineRuns = await extractInline(cloned, {
            bold: false,
            italic: false,
            underline: false,
            code: false,
          });

          if (tag === "ul") {
            results.push(
              new Paragraph({
                spacing: { after: 60, line: lineSpacing },
                bullet: { level: 0 },
                children: inlineRuns,
              }),
            );
          } else {
            results.push(
              new Paragraph({
                spacing: { after: 60, line: lineSpacing },
                children: [
                  new TextRun({
                    text: `${i + 1}. `,
                    size: baseFontSize,
                    font: fontName,
                  }),
                  ...inlineRuns,
                ],
              }),
            );
          }

          // Process nested lists after the item paragraph
          const nestedInDom = Array.from(
            li.querySelectorAll(":scope > ul, :scope > ol"),
          );
          for (const sub of nestedInDom) {
            await processNode(sub);
          }
        }
        break;
      }
      case "blockquote": {
        const inlineRuns = await extractInline(el, {
          bold: false,
          italic: true,
          underline: false,
          code: false,
        });
        results.push(
          new Paragraph({
            spacing: { after: spacingAfter, line: lineSpacing },
            indent: { left: 720 },
            border: {
              left: {
                style: BorderStyle.SINGLE,
                size: 18,
                color: "D1D5DB",
                space: 8,
              },
            },
            children: inlineRuns.length
              ? inlineRuns
              : [
                  new TextRun({
                    text: el.textContent || "",
                    italics: true,
                    size: baseFontSize,
                    font: fontName,
                    color: "6B7280",
                  }),
                ],
          }),
        );
        break;
      }
      case "pre": {
        const code = el.textContent || "";
        for (const line of code.split("\n")) {
          results.push(
            new Paragraph({
              spacing: { after: 20 },
              shading: {
                type: ShadingType.SOLID,
                color: TABLE_HEADER_FILL,
                fill: TABLE_HEADER_FILL,
              },
              children: [
                new TextRun({
                  text: line || " ",
                  size: baseFontSize - 2,
                  font: "Courier New",
                }),
              ],
            }),
          );
        }
        break;
      }
      case "figure": {
        const figImg = el.querySelector("img");
        const figCaption = el.querySelector("figcaption");
        const figAlignRaw = readAlign(el);
        const figAlignment =
          figAlignRaw ?? AlignmentType.CENTER;

        if (figImg) {
          const ir = await buildInlineImageRun(figImg);
          if (ir) {
            results.push(
              new Paragraph({
                spacing: { after: figCaption ? 60 : spacingAfter },
                alignment: figAlignment,
                children: [ir],
              }),
            );
          }
        }

        if (figCaption) {
          const captionText = (figCaption.textContent ?? "").trim();
          if (captionText) {
            results.push(
              new Paragraph({
                spacing: { after: spacingAfter },
                alignment: figAlignment,
                children: [
                  new TextRun({
                    text: captionText,
                    size: baseFontSize - 2,
                    font: fontName,
                    italics: true,
                    color: "666666",
                  }),
                ],
              }),
            );
          }
        }

        for (const child of el.childNodes) {
          const childEl = child as Element;
          if (
            child === figImg ||
            child === figCaption ||
            childEl?.tagName?.toLowerCase() === "img" ||
            childEl?.tagName?.toLowerCase() === "figcaption"
          )
            continue;
          await processNode(child);
        }
        break;
      }
      case "img": {
        const imgAlignRaw = readAlign(el) ?? readAlign(el.parentElement!);
        const imgAlignment = imgAlignRaw ?? AlignmentType.CENTER;
        const ir = await buildInlineImageRun(el);
        if (ir) {
          results.push(
            new Paragraph({
              spacing: { after: spacingAfter },
              alignment: imgAlignment,
              children: [ir],
            }),
          );
        }
        break;
      }
      case "table": {
        const tbl = await buildTable(el);
        if (tbl) {
          results.push(tbl);
          // trailing spacer paragraph
          results.push(new Paragraph({ spacing: { after: spacingAfter } }));
        }
        break;
      }
      default: {
        const dataType = el.getAttribute?.("data-type");
        if (dataType === "inline-math" || dataType === "block-math") {
          const latex = el.getAttribute("data-latex");
          if (latex) {
            const { renderLatexToImage: renderLatex, latexToUnicode } =
              await import("./latex-to-image");
            const isBlock = dataType === "block-math";
            const imgResult = await renderLatex(
              latex,
              isBlock,
              template.typography.baseSize,
            );
            if (imgResult) {
              const png = imgResult.dataUrl.split(",")[1];
              const buf = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
              const maxW = isBlock ? 480 : 240;
              const s = Math.min(1, maxW / imgResult.width);
              const imgRun = new ImageRun({
                type: "png",
                data: buf,
                transformation: {
                  width: Math.round(imgResult.width * s),
                  height: Math.round(imgResult.height * s),
                },
              } as ConstructorParameters<typeof ImageRun>[0]);
              results.push(
                new Paragraph({
                  spacing: { after: isBlock ? spacingAfter : 60 },
                  alignment: isBlock ? AlignmentType.CENTER : undefined,
                  children: [imgRun],
                }),
              );
            } else {
              const fallback = latexToUnicode(latex) ?? latex;
              results.push(
                new Paragraph({
                  spacing: { after: isBlock ? spacingAfter : 60 },
                  alignment: isBlock ? AlignmentType.CENTER : undefined,
                  children: [
                    new TextRun({
                      text: fallback,
                      size: baseFontSize,
                      font: "Times New Roman",
                      italics: true,
                    }),
                  ],
                }),
              );
            }
          }
          break;
        }
        for (const child of el.childNodes) {
          await processNode(child);
        }
      }
    }
  }

  // ── Image helpers ────────────────────────────────────────────────
  async function buildInlineImageRun(el: Element): Promise<ImageRun | null> {
    const rawSrc = el.getAttribute("src");
    if (!rawSrc) return null;
    try {
      let src = rawSrc;
      if (!src.startsWith("data:")) {
        const fetched = await fetchAsDataUrl(src);
        if (!fetched) return null;
        src = fetched;
      }
      const png = await convertImageToPng(src);
      const base64 = png.split(",")[1];
      const buf = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const natural = await getImageDimensions(png);
      if (natural.w <= 0 || natural.h <= 0) return null;

      const attrW = parseFloat(el.getAttribute("width") || "");
      const attrH = parseFloat(el.getAttribute("height") || "");
      const cssStyle = el.getAttribute("style") || "";
      const cssWM = cssStyle.match(/width\s*:\s*(\d+(?:\.\d+)?)\s*px/);
      const cssHM = cssStyle.match(/height\s*:\s*(\d+(?:\.\d+)?)\s*px/);
      const cssW = cssWM ? parseFloat(cssWM[1]) : NaN;
      const cssH = cssHM ? parseFloat(cssHM[1]) : NaN;

      const pxW =
        Number.isFinite(cssW) && cssW > 0
          ? cssW
          : Number.isFinite(attrW) && attrW > 0
            ? attrW
            : natural.w;
      const pxH =
        Number.isFinite(cssH) && cssH > 0
          ? cssH
          : Number.isFinite(attrH) && attrH > 0
            ? attrH
            : natural.h;
      const maxW = 480;
      const scale = Math.min(1, maxW / pxW);

      return new ImageRun({
        type: "png",
        data: buf,
        transformation: {
          width: Math.round(pxW * scale),
          height: Math.round(pxH * scale),
        },
      } as ConstructorParameters<typeof ImageRun>[0]);
    } catch (err) {
      console.warn("DOCX image embed failed:", err);
      return null;
    }
  }

  async function buildBlockImageParagraph(
    el: Element,
    spacing: number,
  ): Promise<Paragraph | null> {
    const ir = await buildInlineImageRun(el);
    if (!ir) return null;
    return new Paragraph({
      spacing: { after: spacing },
      alignment: AlignmentType.CENTER,
      children: [ir],
    });
  }

  // ── Table builder ────────────────────────────────────────────────
  async function buildTable(tableEl: Element): Promise<Table | null> {
    const trs = Array.from(
      tableEl.querySelectorAll(
        ":scope > thead > tr, :scope > tbody > tr, :scope > tr",
      ),
    );
    if (trs.length === 0) return null;

    const docxRows: TableRow[] = [];
    for (const tr of trs) {
      const cells = Array.from(
        tr.querySelectorAll(":scope > th, :scope > td"),
      );
      if (cells.length === 0) continue;

      const docxCells: TableCell[] = [];
      for (const cell of cells) {
        const isHeader = cell.tagName.toLowerCase() === "th";
        const inlineRuns = await extractInline(cell, {
          bold: isHeader,
          italic: false,
          underline: false,
          code: false,
        });
        docxCells.push(
          new TableCell({
            children: [
              new Paragraph({
                alignment: readAlign(cell),
                spacing: { line: lineSpacing },
                children: inlineRuns.length
                  ? inlineRuns
                  : [
                      new TextRun({
                        text: " ",
                        size: baseFontSize,
                        font: fontName,
                      }),
                    ],
              }),
            ],
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            borders: cellAllBorders,
            shading: isHeader
              ? {
                  type: ShadingType.SOLID,
                  color: TABLE_HEADER_FILL,
                  fill: TABLE_HEADER_FILL,
                }
              : undefined,
            verticalAlign: "top" as never,
          }),
        );
      }
      if (docxCells.length > 0) {
        docxRows.push(
          new TableRow({
            children: docxCells,
            tableHeader: tr.parentElement?.tagName.toLowerCase() === "thead",
          }),
        );
      }
    }

    if (docxRows.length === 0) return null;

    return new Table({
      rows: docxRows,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: cellBorder,
        bottom: cellBorder,
        left: cellBorder,
        right: cellBorder,
        insideHorizontal: cellBorder,
        insideVertical: cellBorder,
      },
    });
  }

  for (const child of htmlDoc.body.childNodes) {
    await processNode(child);
  }
  return results;
}

// ─────────────────────────────────────────────────────────────────────
// Top-level image helper (used by cover/divider)
// ─────────────────────────────────────────────────────────────────────

async function buildImageRunFromUrl(
  url: string,
  sizePx: number,
): Promise<ImageRun | null> {
  try {
    let src = url;
    if (!src.startsWith("data:")) {
      const fetched = await fetchAsDataUrl(src);
      if (!fetched) return null;
      src = fetched;
    }
    const png = await convertImageToPng(src);
    const base64 = png.split(",")[1];
    const buf = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const natural = await getImageDimensions(png);
    if (natural.w <= 0 || natural.h <= 0) return null;

    const scale = sizePx / Math.max(natural.w, natural.h);
    return new ImageRun({
      type: "png",
      data: buf,
      transformation: {
        width: Math.round(natural.w * scale),
        height: Math.round(natural.h * scale),
      },
    } as ConstructorParameters<typeof ImageRun>[0]);
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────

function convertImageToPng(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 600;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas-unavailable"));
      ctx.drawImage(img, 0, 0);
      try {
        resolve(canvas.toDataURL("image/png"));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("image-load-failed"));
    img.src = src;
  });
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getImageDimensions(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () =>
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = src;
  });
}

function getFontName(family: string): string {
  switch (family) {
    case "poppins":
      return "Poppins";
    case "serif":
      return "Times New Roman";
    case "mono":
      return "Courier New";
    default:
      return "Inter";
  }
}
