"use client";

/**
 * PDF export service using jsPDF.
 * Renders module content as a professional A4 academic document
 * while staying faithful to the live preview (preview-content CSS).
 */
import jsPDF from "jspdf";
import type { Module, ModuleContent } from "@/types/module";
import {
  type TemplateConfig,
  PAGE_SIZES_MM,
  DEFAULT_TEMPLATE_CONFIG,
  mergeTemplateConfig,
} from "@/types/template";
import { preprocessLatexInHtml } from "./latex-to-image";

const LINE_HEIGHT_FACTOR = 1.45;
const MM_PER_PT = 0.3527777778;
const TABLE_BORDER_RGB: [number, number, number] = [209, 213, 219]; // #d1d5db
const TABLE_HEADER_FILL_RGB: [number, number, number] = [243, 244, 246]; // #f3f4f6
const BODY_TEXT_RGB: [number, number, number] = [33, 37, 41];

interface ExportPdfOptions {
  module: Module;
  template?: TemplateConfig;
}

type FontStyle = "normal" | "bold" | "italic" | "bolditalic";

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  code: boolean;
}

const SPECIAL_OWN_PAGE = new Set([
  "penutup",
  "daftar-pustaka",
]);

interface TocEntry {
  title: string;
  level: 1 | 2;
  page: number;
}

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
 * Generate a professional A4 PDF document from a module.
 * Returns a Blob suitable for downloading.
 */
export async function generatePdf({
  module,
  template: rawTemplate,
}: ExportPdfOptions): Promise<Blob> {
  const template = mergeTemplateConfig(rawTemplate);
  const dim = PAGE_SIZES_MM[template.layout.pageSize];
  const isLandscape = template.layout.orientation === "landscape";
  const orientation = isLandscape ? "landscape" : "portrait";

  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: [dim.w, dim.h],
    compress: true,
  });

  const pageW = isLandscape ? dim.h : dim.w;
  const pageH = isLandscape ? dim.w : dim.h;
  const ml = template.layout.marginLeft;
  const mr = template.layout.marginRight;
  const mt = template.layout.marginTop;
  const mb = template.layout.marginBottom;
  const contentW = pageW - ml - mr;

  const fontFamily = getFontFamily(template.typography.fontFamily);
  const headingFontFamily = getFontFamily(
    template.typography.headingFamily ?? template.typography.fontFamily,
  );
  const baseFontSize = template.typography.baseSize;
  const headingBaseSize = template.typography.headingSize ?? Math.round(baseFontSize * 1.55);
  const h2Size = Math.round(headingBaseSize * 0.85);
  const h3Size = Math.round(headingBaseSize * 0.72);

  let currentPage = 1;
  let cursorY = mt;

  // Track which pages are "divider" or "cover" pages (no header/footer)
  const noHeaderFooterPages = new Set<number>();
  const tocEntries: TocEntry[] = [];

  // ── helpers ─────────────────────────────────────────────────────────
  function pickStyle(bold: boolean, italic: boolean): FontStyle {
    if (bold && italic) return "bolditalic";
    if (bold) return "bold";
    if (italic) return "italic";
    return "normal";
  }

  function applyFont(
    family: "helvetica" | "courier" | "times",
    style: FontStyle,
    size: number,
  ) {
    doc.setFont(family, style);
    doc.setFontSize(size);
  }

  function addWatermark() {
    if (!template.watermark.enabled || !template.watermark.text) return;
    doc.saveGraphicsState();
    const opacity = template.watermark.opacity ?? 0.08;
    // @ts-expect-error - jsPDF setGState for opacity
    doc.setGState(new doc.GState({ opacity }));
    doc.setFontSize(48);
    doc.setTextColor(150);
    const rotation = template.watermark.rotation ?? -30;
    doc.text(template.watermark.text, pageW / 2, pageH / 2, {
      align: "center",
      angle: rotation,
    });
    doc.restoreGraphicsState();
  }

  function ensureSpace(needed: number) {
    if (cursorY + needed > pageH - mb) {
      doc.addPage([dim.w, dim.h], orientation);
      currentPage++;
      cursorY = mt;
    }
  }

  function startNewContentPage() {
    doc.addPage([dim.w, dim.h], orientation);
    currentPage++;
    cursorY = mt;
  }

  /** Move to a fresh page only if the current one already has content. */
  function ensureFreshPage() {
    if (cursorY > mt + 0.5) {
      startNewContentPage();
    }
  }

  // ── inline-runs rendering (preserves bold/italic/underline) ────────
  function renderRuns(
    runs: Run[],
    options: {
      indentMm?: number;
      size?: number;
      align?: "left" | "center" | "right" | "justify";
      colorRGB?: [number, number, number];
      maxWidthMm?: number;
      italicAll?: boolean;
      family?: "helvetica" | "courier" | "times";
    } = {},
  ) {
    const size = options.size ?? baseFontSize;
    const indent = options.indentMm ?? 0;
    const colorRGB = options.colorRGB ?? BODY_TEXT_RGB;
    const maxW = options.maxWidthMm ?? contentW - indent;
    const align = options.align ?? "left";
    const baseFamily = options.family ?? fontFamily;
    doc.setTextColor(colorRGB[0], colorRGB[1], colorRGB[2]);

    type Token = {
      text: string;
      bold: boolean;
      italic: boolean;
      underline: boolean;
      code: boolean;
      isSpace: boolean;
    };

    const tokens: Token[] = [];
    for (const r of runs) {
      const parts = r.text.split(/(\s+)/);
      for (const p of parts) {
        if (!p) continue;
        tokens.push({
          text: p,
          bold: r.bold,
          italic: r.italic || !!options.italicAll,
          underline: r.underline,
          code: r.code,
          isSpace: /^\s+$/.test(p),
        });
      }
    }

    function tokenFamily(t: Token): "helvetica" | "courier" | "times" {
      return t.code ? "courier" : baseFamily;
    }

    function tokenWidth(t: Token): number {
      applyFont(tokenFamily(t), pickStyle(t.bold, t.italic), size);
      return doc.getTextWidth(t.text);
    }

    const lineH = size * MM_PER_PT * LINE_HEIGHT_FACTOR;

    // Greedy wrap into lines
    const lines: Token[][] = [];
    let line: Token[] = [];
    let lineW = 0;

    for (const t of tokens) {
      const w = tokenWidth(t);
      if (lineW + w > maxW && line.length > 0) {
        while (line.length && line[line.length - 1].isSpace) line.pop();
        lines.push(line);
        line = [];
        lineW = 0;
        if (t.isSpace) continue;
      }
      line.push(t);
      lineW += w;
    }
    if (line.length) {
      while (line.length && line[line.length - 1].isSpace) line.pop();
      lines.push(line);
    }

    if (lines.length === 0) return;

    for (let li = 0; li < lines.length; li++) {
      const row = lines[li];
      ensureSpace(lineH + 0.5);

      let rowW = 0;
      for (const t of row) rowW += tokenWidth(t);
      let x = ml + indent;
      if (align === "right") x = ml + indent + (maxW - rowW);
      else if (align === "center") x = ml + indent + (maxW - rowW) / 2;
      const isLastLine = li === lines.length - 1;
      const justifySpaces =
        align === "justify" && !isLastLine
          ? row.filter((t) => t.isSpace).length
          : 0;
      const extraPerSpace =
        justifySpaces > 0 ? (maxW - rowW) / justifySpaces : 0;

      const baselineY = cursorY + size * MM_PER_PT * 0.85;

      for (const t of row) {
        applyFont(tokenFamily(t), pickStyle(t.bold, t.italic), size);
        const w = doc.getTextWidth(t.text);
        if (!t.isSpace) {
          doc.text(t.text, x, baselineY);
          if (t.underline) {
            const yU = baselineY + 0.4;
            doc.setDrawColor(colorRGB[0], colorRGB[1], colorRGB[2]);
            doc.setLineWidth(0.15);
            doc.line(x, yU, x + w, yU);
          }
        }
        x += w + (t.isSpace ? extraPerSpace : 0);
      }
      cursorY += lineH;
    }
  }

  // ── HTML → run extraction ──────────────────────────────────────────
  function collectRuns(
    node: Node,
    state: { bold: boolean; italic: boolean; underline: boolean; code: boolean },
  ): Run[] {
    const out: Run[] = [];
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.textContent ?? "";
        if (!raw) continue;
        const text = raw.replace(
          /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/g,
          "[gambar]",
        );
        out.push({ ...state, text });
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        out.push({ ...state, text: "\n" });
        continue;
      }
      if (tag === "img") {
        continue;
      }
      const next = {
        bold: state.bold || tag === "strong" || tag === "b",
        italic: state.italic || tag === "em" || tag === "i",
        underline: state.underline || tag === "u",
        code: state.code || tag === "code",
      };
      out.push(...collectRuns(el, next));
    }
    return out;
  }

  function readAlign(
    el: Element,
  ): "left" | "center" | "right" | "justify" | undefined {
    const style = (el.getAttribute("style") ?? "").toLowerCase();
    const m = style.match(/text-align\s*:\s*(left|center|right|justify)/);
    if (m) return m[1] as "left" | "center" | "right" | "justify";
    const dataAlign = el.getAttribute("data-text-align");
    if (
      dataAlign === "left" ||
      dataAlign === "center" ||
      dataAlign === "right" ||
      dataAlign === "justify"
    )
      return dataAlign;
    return undefined;
  }

  function writeHeading(el: Element, level: 1 | 2 | 3) {
    const sizes: Record<number, number> = {
      1: headingBaseSize,
      2: Math.round(headingBaseSize * 0.85),
      3: Math.round(headingBaseSize * 0.72),
    };
    const size = sizes[level];
    cursorY += size * MM_PER_PT * 0.4;
    const runs = collectRuns(el, {
      bold: true,
      italic: false,
      underline: false,
      code: false,
    });
    renderRuns(runs, {
      size,
      align: readAlign(el) ?? "left",
      colorRGB: [25, 30, 40],
      family: headingFontFamily,
    });
    cursorY += size * MM_PER_PT * 0.3;
    if (level === 2) {
      const headingText = (el.textContent || "").trim();
      if (headingText) {
        tocEntries.push({ title: headingText, level: 2, page: currentPage });
      }
    }
  }

  // ── core writeHtmlContent ──────────────────────────────────────────
  async function writeHtmlContent(html: string) {
    const processed = await preprocessLatexInHtml(html, baseFontSize, {
      preferUnicodeForInline: true,
    });
    const parser = new DOMParser();
    const parsed = parser.parseFromString(processed, "text/html");

    for (const node of parsed.body.childNodes) {
      await processHtmlNode(node);
    }
  }

  async function processHtmlNode(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent?.trim();
      if (t) {
        renderRuns([
          { text: t, bold: false, italic: false, underline: false, code: false },
        ]);
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    switch (tag) {
      case "p": {
        const imgs = el.querySelectorAll(":scope img");
        const align = readAlign(el);
        if (imgs.length > 0) {
          for (const child of el.childNodes) {
            await processHtmlNode(child);
          }
        } else {
          const runs = collectRuns(el, {
            bold: false,
            italic: false,
            underline: false,
            code: false,
          });
          const hasText = runs.some((r) => r.text.trim());
          if (hasText) {
            renderRuns(runs, { align });
            cursorY += template.typography.paragraphSpacing * MM_PER_PT;
          } else {
            const blankH =
              baseFontSize * MM_PER_PT * LINE_HEIGHT_FACTOR +
              template.typography.paragraphSpacing * MM_PER_PT;
            ensureSpace(blankH);
            cursorY += blankH;
          }
        }
        break;
      }
      case "h1":
      case "h2":
      case "h3": {
        writeHeading(el, parseInt(tag[1]) as 1 | 2 | 3);
        break;
      }
      case "ul":
      case "ol": {
        const items = Array.from(el.querySelectorAll(":scope > li"));
        const ordered = tag === "ol";
        const startAttr = el.getAttribute("start");
        let idx = startAttr ? parseInt(startAttr, 10) : 1;
        const indent = 6;
        const markerColW = ordered ? 7 : 5;

        for (const li of items) {
          const liChildren = Array.from(li.childNodes);
          const inlineNode = document.createElement("span");
          const nested: Element[] = [];
          const blockImages: Element[] = [];
          for (const c of liChildren) {
            if (c.nodeType === Node.ELEMENT_NODE) {
              const t = (c as Element).tagName.toLowerCase();
              if (t === "ul" || t === "ol") {
                nested.push(c as Element);
                continue;
              }
              if (t === "img" || t === "figure") {
                // Images inside list items are rendered as block content
                // beneath the item text, not as part of the inline runs
                // (collectRuns skips <img>).
                blockImages.push(c as Element);
                continue;
              }
              // Nested element containing an image (e.g. <p><img/></p>)
              const innerImg = (c as Element).querySelector("img");
              if (innerImg) {
                blockImages.push(c as Element);
                continue;
              }
            }
            inlineNode.appendChild(c.cloneNode(true));
          }
          const runs = collectRuns(inlineNode, {
            bold: false,
            italic: false,
            underline: false,
            code: false,
          });

          const marker = ordered ? `${idx}.` : "•";
          applyFont(fontFamily, "normal", baseFontSize);
          doc.setTextColor(BODY_TEXT_RGB[0], BODY_TEXT_RGB[1], BODY_TEXT_RGB[2]);
          const lineH = baseFontSize * MM_PER_PT * LINE_HEIGHT_FACTOR;
          ensureSpace(lineH + 0.5);
          const markerY = cursorY + baseFontSize * MM_PER_PT * 0.85;
          doc.text(marker, ml + indent, markerY);

          const savedY = cursorY;
          renderRuns(runs, {
            indentMm: indent + markerColW,
            maxWidthMm: contentW - indent - markerColW,
          });

          // Render images at the list item's text indent so they align
          // beneath the item content rather than centered on the page.
          const liIndentMm = indent + markerColW;
          const liMaxWidthMm = contentW - liIndentMm;
          const rawAlign = readAlign(li);
          const liAlign: "left" | "center" | "right" =
            rawAlign === "center" || rawAlign === "right" ? rawAlign : "left";
          for (const block of blockImages) {
            const tag = block.tagName.toLowerCase();
            if (tag === "img") {
              await embedImage(block, liAlign, {
                indentMm: liIndentMm,
                maxWidthMm: liMaxWidthMm,
              });
            } else {
              const inner = block.querySelector("img");
              if (inner) {
                await embedImage(inner, liAlign, {
                  indentMm: liIndentMm,
                  maxWidthMm: liMaxWidthMm,
                });
              }
            }
          }

          for (const sub of nested) {
            await processHtmlNode(sub);
          }

          if (cursorY === savedY) cursorY += lineH;
          idx++;
        }
        cursorY += template.typography.paragraphSpacing * MM_PER_PT;
        break;
      }
      case "blockquote": {
        const runs = collectRuns(el, {
          bold: false,
          italic: false,
          underline: false,
          code: false,
        });
        const blockTop = cursorY;
        renderRuns(runs, {
          indentMm: 6,
          colorRGB: [107, 114, 128],
          italicAll: true,
        });
        doc.setDrawColor(209, 213, 219);
        doc.setLineWidth(0.8);
        doc.line(ml + 2, blockTop, ml + 2, cursorY - 1);
        cursorY += template.typography.paragraphSpacing * MM_PER_PT;
        break;
      }
      case "pre": {
        const code = el.textContent || "";
        const size = baseFontSize - 1;
        const lineH = size * MM_PER_PT * LINE_HEIGHT_FACTOR;
        const lines = code.split("\n");
        const blockH = lines.length * lineH + 4;
        ensureSpace(blockH);
        doc.setFillColor(243, 244, 246);
        doc.rect(ml, cursorY, contentW, blockH, "F");
        applyFont("courier", "normal", size);
        doc.setTextColor(40);
        let y = cursorY + size * MM_PER_PT * 0.85 + 2;
        for (const line of lines) {
          doc.text(line, ml + 2, y);
          y += lineH;
        }
        cursorY += blockH;
        cursorY += template.typography.paragraphSpacing * MM_PER_PT;
        break;
      }
      case "img": {
        await embedImage(el);
        break;
      }
      case "figure": {
        const figImg = el.querySelector("img");
        const figCaption = el.querySelector("figcaption");
        const figAlign =
          (readAlign(el) as "left" | "center" | "right" | undefined) ??
          "center";

        if (figImg) {
          await embedImage(figImg, figAlign);
        }
        if (figCaption) {
          const captionText = (figCaption.textContent ?? "").trim();
          if (captionText) {
            const capSize = baseFontSize - 1;
            applyFont(fontFamily, "italic", capSize);
            doc.setTextColor(100, 100, 105);
            const lineH = capSize * MM_PER_PT * LINE_HEIGHT_FACTOR;
            ensureSpace(lineH + 1);
            const capAlign = figAlign === "right" ? "right" : figAlign === "left" ? "left" : "center";
            const capX =
              capAlign === "right"
                ? pageW - mr
                : capAlign === "left"
                  ? ml
                  : pageW / 2;
            doc.text(captionText, capX, cursorY + capSize * MM_PER_PT * 0.85, {
              align: capAlign,
              maxWidth: contentW,
            });
            cursorY += lineH + 2;
            doc.setTextColor(
              BODY_TEXT_RGB[0],
              BODY_TEXT_RGB[1],
              BODY_TEXT_RGB[2],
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
          await processHtmlNode(child);
        }
        break;
      }
      case "table": {
        await renderTable(el);
        break;
      }
      default: {
        const dataType = el.getAttribute?.("data-type");
        if (
          dataType === "inline-math" ||
          dataType === "block-math"
        ) {
          const latex = el.getAttribute("data-latex");
          if (latex) {
            const { renderLatexToImage: renderLatex } = await import(
              "./latex-to-image"
            );
            const isBlock = dataType === "block-math";
            const result = await renderLatex(latex, isBlock, baseFontSize);
            if (result) {
              const imgW = (result.width * 25.4) / 96;
              const imgH = (result.height * 25.4) / 96;
              const s = Math.min(1, contentW / imgW);
              const dw = imgW * s;
              const dh = imgH * s;
              ensureSpace(dh + 4);
              const ix = isBlock
                ? ml + (contentW - dw) / 2
                : ml;
              doc.addImage(result.dataUrl, "PNG", ix, cursorY, dw, dh);
              cursorY += dh + 4;
            } else {
              const { latexToUnicode } = await import("./latex-to-image");
              const text = latexToUnicode(latex) ?? latex;
              renderRuns(
                [
                  {
                    text,
                    bold: false,
                    italic: true,
                    underline: false,
                    code: false,
                  },
                ],
                { family: "times" },
              );
            }
          }
          break;
        }
        for (const child of el.childNodes) {
          await processHtmlNode(child);
        }
      }
    }
  }

  // ── image embedding ──────────────────────────────────────────────────

  function readImageAlign(
    el: Element,
  ): "left" | "center" | "right" {
    const style = (el.getAttribute("style") ?? "").toLowerCase();
    if (
      style.includes("margin-left: auto") &&
      style.includes("margin-right: auto")
    )
      return "center";
    if (style.includes("float: right") || style.includes("margin-left: auto"))
      return "right";
    if (style.includes("float: left") || style.includes("margin-right: auto"))
      return "left";

    const dataAlign =
      el.getAttribute("data-text-align") ??
      el.closest?.("[data-text-align]")?.getAttribute("data-text-align");
    if (dataAlign === "left" || dataAlign === "right" || dataAlign === "center")
      return dataAlign;

    const parentStyle = (
      el.parentElement?.getAttribute("style") ?? ""
    ).toLowerCase();
    const pm = parentStyle.match(/text-align\s*:\s*(left|center|right)/);
    if (pm) return pm[1] as "left" | "center" | "right";

    return "center";
  }

  async function embedImage(
    el: Element,
    alignOverride?: "left" | "center" | "right",
    layout?: { indentMm?: number; maxWidthMm?: number },
  ) {
    const rawSrc = el.getAttribute("src");
    if (!rawSrc) return;
    try {
      let src = rawSrc;
      if (!src.startsWith("data:")) {
        const fetched = await fetchImageAsDataUrl(src);
        if (!fetched) {
          console.error(
            "[PDF] embedImage: failed to fetch remote image",
            rawSrc.slice(0, 80),
          );
          return;
        }
        src = fetched;
      }

      // Re-encode through a canvas. Photo-like sources go to JPEG q=0.82
      // (huge size win, imperceptible quality loss); transparent sources
      // stay PNG. Also caps very large bitmaps. This also bypasses
      // jsPDF's strict JFIF/Exif checks on direct JPEG embedding.
      const encoded = await convertImageForPdf(src);
      if (
        encoded.w <= 0 ||
        encoded.h <= 0 ||
        !encoded.dataUrl ||
        encoded.dataUrl === "data:,"
      ) {
        console.error("[PDF] embedImage: canvas conversion failed", {
          w: encoded.w,
          h: encoded.h,
          dataUrlLen: encoded.dataUrl?.length,
        });
        return;
      }
      const imgData = encoded.dataUrl;
      const imgFormat = encoded.format;
      const natW = encoded.w;
      const natH = encoded.h;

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
            : natW;
      const pxH =
        Number.isFinite(cssH) && cssH > 0
          ? cssH
          : Number.isFinite(attrH) && attrH > 0
            ? attrH
            : natH;

      const indentMm = layout?.indentMm ?? 0;
      const availableW = layout?.maxWidthMm ?? contentW - indentMm;

      const mmW = (pxW * 25.4) / 96;
      const mmH = (pxH * 25.4) / 96;
      const maxContentH = pageH - mt - mb;
      const imgScale = Math.min(1, availableW / mmW, maxContentH / mmH);
      const drawW = mmW * imgScale;
      const drawH = mmH * imgScale;

      if (drawW <= 0 || drawH <= 0) {
        console.error("[PDF] embedImage: computed zero draw size", {
          pxW, pxH, mmW, mmH, drawW, drawH, availableW, maxContentH,
        });
        return;
      }

      ensureSpace(drawH + 4);

      const align = alignOverride ?? readImageAlign(el);
      const leftEdge = ml + indentMm;
      let x: number;
      switch (align) {
        case "left":
          x = leftEdge;
          break;
        case "right":
          x = leftEdge + availableW - drawW;
          break;
        default:
          x = leftEdge + (availableW - drawW) / 2;
      }

      try {
        doc.addImage(imgData, imgFormat, x, cursorY, drawW, drawH);
      } catch (addErr) {
        console.error("[PDF] embedImage: jsPDF.addImage failed", addErr);
        return;
      }
      cursorY += drawH + 4;
    } catch (err) {
      console.error("[PDF] embedImage failed:", err);
    }
  }

  // ── table rendering ──────────────────────────────────────────────────
  async function renderTable(tableEl: Element) {
    const trs = Array.from(
      tableEl.querySelectorAll(
        ":scope > thead > tr, :scope > tbody > tr, :scope > tr",
      ),
    );
    if (trs.length === 0) return;

    const firstRowCells = trs[0].querySelectorAll(":scope > th, :scope > td");
    const colCount = firstRowCells.length || 1;
    const colW = contentW / colCount;
    const cellPad = 1.8;
    const cellFontSize = Math.max(baseFontSize - 1, 8);

    cursorY += 2;

    for (const tr of trs) {
      const cells = Array.from(
        tr.querySelectorAll(":scope > th, :scope > td"),
      );
      if (cells.length === 0) continue;

      type CellPlan = {
        runs: Run[];
        lines: string[];
        isHeader: boolean;
        align: "left" | "center" | "right" | "justify";
      };
      const plans: CellPlan[] = cells.map((cell) => {
        const isHeader = cell.tagName.toLowerCase() === "th";
        const runs = collectRuns(cell, {
          bold: isHeader,
          italic: false,
          underline: false,
          code: false,
        });
        const flat = runs.map((r) => r.text).join("");
        applyFont(fontFamily, isHeader ? "bold" : "normal", cellFontSize);
        const lines = doc.splitTextToSize(
          flat.replace(/\s+/g, " ").trim() || " ",
          colW - 2 * cellPad,
        ) as string[];
        return {
          runs,
          lines,
          isHeader,
          align: readAlign(cell) ?? "left",
        };
      });

      const lineH = cellFontSize * MM_PER_PT * LINE_HEIGHT_FACTOR;
      const rowH = Math.max(
        ...plans.map((p) => p.lines.length * lineH + 2 * cellPad),
      );

      ensureSpace(rowH);
      const rowY = cursorY;

      plans.forEach((p, ci) => {
        const x = ml + ci * colW;
        if (p.isHeader) {
          doc.setFillColor(
            TABLE_HEADER_FILL_RGB[0],
            TABLE_HEADER_FILL_RGB[1],
            TABLE_HEADER_FILL_RGB[2],
          );
          doc.rect(x, rowY, colW, rowH, "F");
        }
        doc.setDrawColor(
          TABLE_BORDER_RGB[0],
          TABLE_BORDER_RGB[1],
          TABLE_BORDER_RGB[2],
        );
        doc.setLineWidth(0.2);
        doc.rect(x, rowY, colW, rowH, "S");

        applyFont(fontFamily, p.isHeader ? "bold" : "normal", cellFontSize);
        doc.setTextColor(33, 37, 41);

        let textY = rowY + cellPad + cellFontSize * MM_PER_PT * 0.85;
        for (const line of p.lines) {
          const tw = doc.getTextWidth(line);
          let tx = x + cellPad;
          if (p.align === "right") tx = x + colW - cellPad - tw;
          else if (p.align === "center") tx = x + (colW - tw) / 2;
          doc.text(line, tx, textY);
          textY += lineH;
        }
      });

      cursorY = rowY + rowH;
    }
    cursorY += 4;
    cursorY += template.typography.paragraphSpacing * MM_PER_PT;
  }

  // ── Pertemuan divider page ────────────────────────────────────────
  function renderPertemuanDivider(title: string) {
    ensureFreshPage();
    noHeaderFooterPages.add(currentPage);
    tocEntries.push({ title, level: 1, page: currentPage });

    const accentHex = template.cover.backgroundColor ?? "#1F4E79";
    const hex = accentHex.replace("#", "");
    const r = parseInt(hex.substring(0, 2) || "1F", 16);
    const g = parseInt(hex.substring(2, 4) || "4E", 16);
    const b = parseInt(hex.substring(4, 6) || "79", 16);
    const isWhite = r > 240 && g > 240 && b > 240;
    const ar = isWhite ? 31 : r;
    const ag = isWhite ? 78 : g;
    const ab = isWhite ? 121 : b;

    const dividerFontSize = baseFontSize * 2.2;
    const titleLineH = dividerFontSize * MM_PER_PT * LINE_HEIGHT_FACTOR;

    applyFont(headingFontFamily, "bold", dividerFontSize);
    const maxTitleW = contentW - 40;
    const titleLines = doc.splitTextToSize(
      title.toUpperCase(),
      maxTitleW,
    ) as string[];
    const titleBlockH = titleLines.length * titleLineH;

    const topBorderH = 3 + 15;
    const bottomBorderH = 3;
    const blockH = topBorderH + titleBlockH + 8 + bottomBorderH;

    cursorY = (pageH - blockH) / 2;

    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(1.5);
    doc.line(ml + 20, cursorY, pageW - mr - 20, cursorY);
    doc.setLineWidth(0.4);
    doc.line(ml + 20, cursorY + 3, pageW - mr - 20, cursorY + 3);
    cursorY += 15;

    applyFont(headingFontFamily, "bold", dividerFontSize);
    doc.setTextColor(ar, ag, ab);
    for (const line of titleLines) {
      doc.text(
        line,
        pageW / 2,
        cursorY + dividerFontSize * MM_PER_PT * 0.85,
        { align: "center" },
      );
      cursorY += titleLineH;
    }
    cursorY += 8;

    // Bottom decorative lines
    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(0.4);
    doc.line(ml + 20, cursorY, pageW - mr - 20, cursorY);
    doc.setLineWidth(1.5);
    doc.line(ml + 20, cursorY + 3, pageW - mr - 20, cursorY + 3);

    // Start content page after divider
    startNewContentPage();
  }

  // ── COVER PAGE ──────────────────────────────────────────────────────
  if (template.cover.enabled) {
    noHeaderFooterPages.add(currentPage);

    // Page background color (edge-to-edge)
    if (
      template.cover.backgroundColor &&
      template.cover.backgroundColor !== "#ffffff"
    ) {
      doc.setFillColor(template.cover.backgroundColor);
      doc.rect(0, 0, pageW, pageH, "F");
    }

    // Compute accent color (from backgroundColor, fallback to navy if white)
    const coverBg = template.cover.backgroundColor ?? "#ffffff";
    const accHex = coverBg.replace("#", "").substring(0, 6) || "FFFFFF";
    const isWhiteBg = accHex.toUpperCase() === "FFFFFF";
    const ar = isWhiteBg ? 31 : parseInt(accHex.substring(0, 2), 16);
    const ag = isWhiteBg ? 78 : parseInt(accHex.substring(2, 4), 16);
    const ab = isWhiteBg ? 121 : parseInt(accHex.substring(4, 6), 16);

    let coverY = mt + 10;
    const logoPosition = template.cover.logoPosition ?? "top";
    const logoSizePx = template.cover.logoSize ?? 96;
    const logoSizeMm = (logoSizePx * 25.4) / 96;

    // ── Top logo ──
    if (template.cover.logoUrl && logoPosition === "top") {
      try {
        let src = template.cover.logoUrl;
        if (!src.startsWith("data:")) {
          const fetched = await fetchImageAsDataUrl(src);
          if (fetched) src = fetched;
        }
        if (src.startsWith("data:")) {
          const logo = await convertImageForPdf(src);
          if (logo.w > 0 && logo.h > 0) {
            const aspect = logo.h / logo.w;
            const drawW = logoSizeMm;
            const drawH = logoSizeMm * aspect;
            doc.addImage(
              logo.dataUrl,
              logo.format,
              (pageW - drawW) / 2,
              coverY,
              drawW,
              drawH,
            );
            coverY += drawH + 10;
          }
        }
      } catch (err) {
        console.warn("PDF cover logo (top) failed:", err);
      }
    }

    // Push title block to ~30% down the page
    coverY = Math.max(coverY, pageH * 0.28);

    // Top decorative border (thick + thin)
    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(1.2);
    doc.line(ml + 15, coverY, pageW - mr - 15, coverY);
    doc.setLineWidth(0.3);
    doc.line(ml + 15, coverY + 2, pageW - mr - 15, coverY + 2);
    coverY += 10;

    // "MODUL PRAKTIKUM" header
    applyFont(headingFontFamily, "bold", baseFontSize * 1.4);
    doc.setTextColor(ar, ag, ab);
    doc.text(
      "MODUL PRAKTIKUM",
      pageW / 2,
      coverY + baseFontSize * MM_PER_PT * 1.2,
      { align: "center" },
    );
    coverY += baseFontSize * MM_PER_PT * 1.4 + 8;

    // Title
    applyFont(headingFontFamily, "bold", baseFontSize * 2);
    doc.setTextColor(20, 20, 30);
    const displayTitle =
      template.cover.title || module.title || "Modul Praktikum";
    const titleLines = doc.splitTextToSize(
      displayTitle,
      contentW * 0.85,
    ) as string[];
    for (const line of titleLines) {
      doc.text(line, pageW / 2, coverY + baseFontSize * MM_PER_PT * 1.5, {
        align: "center",
      });
      coverY += baseFontSize * MM_PER_PT * 2 + 2;
    }

    // Subtitle
    const subtitle = template.cover.subtitle || module.subject;
    if (subtitle) {
      applyFont(fontFamily, "normal", baseFontSize * 1.2);
      doc.setTextColor(80, 80, 85);
      doc.text(subtitle, pageW / 2, coverY + baseFontSize * MM_PER_PT * 1.0, {
        align: "center",
      });
      coverY += baseFontSize * MM_PER_PT * 1.2 + 6;
    }

    // Module code
    if (module.code) {
      applyFont(fontFamily, "normal", baseFontSize);
      doc.setTextColor(100, 100, 105);
      doc.text(
        `Kode: ${module.code}`,
        pageW / 2,
        coverY + baseFontSize * MM_PER_PT * 0.85,
        { align: "center" },
      );
      coverY += baseFontSize * MM_PER_PT * 1.0 + 6;
    }

    // Bottom decorative border (thin + thick)
    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(0.3);
    doc.line(ml + 15, coverY, pageW - mr - 15, coverY);
    doc.setLineWidth(1.2);
    doc.line(ml + 15, coverY + 2, pageW - mr - 15, coverY + 2);
    coverY += 14;

    // ── Center logo (between title block and metadata) ──
    if (template.cover.logoUrl && logoPosition === "center") {
      try {
        let src = template.cover.logoUrl;
        if (!src.startsWith("data:")) {
          const fetched = await fetchImageAsDataUrl(src);
          if (fetched) src = fetched;
        }
        if (src.startsWith("data:")) {
          const logo = await convertImageForPdf(src);
          if (logo.w > 0 && logo.h > 0) {
            const aspect = logo.h / logo.w;
            const drawW = logoSizeMm;
            const drawH = logoSizeMm * aspect;
            doc.addImage(
              logo.dataUrl,
              logo.format,
              (pageW - drawW) / 2,
              coverY,
              drawW,
              drawH,
            );
            coverY += drawH + 10;
          }
        }
      } catch (err) {
        console.warn("PDF cover logo (center) failed:", err);
      }
    }

    // ── Metadata block (push toward bottom) ──
    let metaY = Math.max(coverY + 10, pageH * 0.68);

    if (template.cover.showLecturer !== false && module.lecturer) {
      applyFont(fontFamily, "normal", baseFontSize * 0.85);
      doc.setTextColor(100, 100, 105);
      doc.text("DISUSUN OLEH", pageW / 2, metaY, { align: "center" });
      metaY += 5;
      applyFont(headingFontFamily, "bold", baseFontSize * 1.05);
      doc.setTextColor(30, 30, 40);
      doc.text(module.lecturer, pageW / 2, metaY, { align: "center" });
      metaY += 9;
    }

    applyFont(fontFamily, "normal", baseFontSize);
    doc.setTextColor(60, 60, 70);

    const metaItems = [
      template.cover.showProgram !== false &&
        module.program &&
        module.program,
      module.semester && `Semester ${module.semester}`,
      module.lab && `Laboratorium ${module.lab}`,
      template.cover.showAcademicYear !== false &&
        module.academic_year &&
        `Tahun Akademik ${module.academic_year}`,
    ].filter(Boolean) as string[];

    for (const item of metaItems) {
      doc.text(item, pageW / 2, metaY, { align: "center" });
      metaY += 6;
    }

    addWatermark();
    startNewContentPage();
  }

  // ── TABLE OF CONTENTS ───────────────────────────────────────────────
  const content: ModuleContent =
    (module.content as unknown as ModuleContent) ?? { sections: [] };
  const sections = [...(content.sections ?? [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );

  // ── KATA PENGANTAR (rendered before TOC) ───────────────────────────
  for (const section of sections) {
    if (section.type !== "kata-pengantar") continue;

    if (section.title) {
      tocEntries.push({ title: section.title, level: 1, page: currentPage });
      cursorY += 2;
      applyFont(headingFontFamily, "bold", headingBaseSize);
      doc.setTextColor(25, 30, 40);
      const kpTitleLines = doc.splitTextToSize(
        section.title,
        contentW,
      ) as string[];
      const kpTitleH =
        kpTitleLines.length *
        headingBaseSize *
        MM_PER_PT *
        LINE_HEIGHT_FACTOR;
      ensureSpace(kpTitleH + 2);
      doc.text(
        kpTitleLines,
        ml,
        cursorY + headingBaseSize * MM_PER_PT * 0.85,
      );
      cursorY += kpTitleH + 2;
    }

    if (section.content) {
      await writeHtmlContent(
        stripLeadingHeading(section.content, section.title),
      );
    }
    cursorY += 4;
    startNewContentPage();
  }

  let tocPageNumber = -1;

  if (content.toc !== false && sections.length > 0) {
    tocPageNumber = currentPage;
    startNewContentPage();
  }

  // ── CONTENT PAGES ───────────────────────────────────────────────────
  for (let si = 0; si < sections.length; si++) {
    const section = sections[si];

    // Skip cover, daftar-isi & kata-pengantar — already handled
    if (
      section.type === "cover" ||
      section.type === "daftar-isi" ||
      section.type === "kata-pengantar"
    ) {
      continue;
    }

    // ── Special sections → own page ─────────────────────────────────
    if (SPECIAL_OWN_PAGE.has(section.type)) {
      ensureFreshPage();

      if (section.title) {
        tocEntries.push({ title: section.title, level: 1, page: currentPage });
        cursorY += 2;
        applyFont(headingFontFamily, "bold", headingBaseSize);
        doc.setTextColor(25, 30, 40);
        const titleLines = doc.splitTextToSize(
          section.title,
          contentW,
        ) as string[];
        const titleH =
          titleLines.length *
          headingBaseSize *
          MM_PER_PT *
          LINE_HEIGHT_FACTOR;
        ensureSpace(titleH + 2);
        doc.text(
          titleLines,
          ml,
          cursorY + headingBaseSize * MM_PER_PT * 0.85,
        );
        cursorY += titleH + 2;
      }

      if (section.content) {
        await writeHtmlContent(stripLeadingHeading(section.content, section.title));
      }
      cursorY += 4;
      continue;
    }

    // ── Pertemuan → divider page + content ───────────────────────────
    if (section.type === "pertemuan") {
      renderPertemuanDivider(section.title ?? "Pertemuan");

      if (section.content) {
        await writeHtmlContent(stripLeadingHeading(section.content, section.title));
      }
      cursorY += 4;

      // Collect sub-sections belonging to this pertemuan
      while (
        si + 1 < sections.length &&
        !SPECIAL_OWN_PAGE.has(sections[si + 1].type) &&
        sections[si + 1].type !== "pertemuan" &&
        sections[si + 1].type !== "cover" &&
        sections[si + 1].type !== "daftar-isi"
      ) {
        si++;
        const sub = sections[si];
        if (sub.title) {
          tocEntries.push({ title: sub.title, level: 2, page: currentPage });
          cursorY += 2;
          applyFont(headingFontFamily, "bold", h2Size);
          doc.setTextColor(25, 30, 40);
          const titleLines = doc.splitTextToSize(
            sub.title,
            contentW,
          ) as string[];
          const titleH =
            titleLines.length * h2Size * MM_PER_PT * LINE_HEIGHT_FACTOR;
          ensureSpace(titleH + 2);
          doc.text(titleLines, ml, cursorY + h2Size * MM_PER_PT * 0.85);
          cursorY += titleH + 2;
        }
        if (sub.content) {
          await writeHtmlContent(stripLeadingHeading(sub.content, sub.title));
        }
        cursorY += 4;
      }
      continue;
    }

    // ── Regular section ─────────────────────────────────────────────
    if (section.title) {
      tocEntries.push({ title: section.title, level: 1, page: currentPage });
      cursorY += 2;
      applyFont(headingFontFamily, "bold", headingBaseSize);
      doc.setTextColor(25, 30, 40);
      const titleLines = doc.splitTextToSize(
        section.title,
        contentW,
      ) as string[];
      const titleH =
        titleLines.length *
        headingBaseSize *
        MM_PER_PT *
        LINE_HEIGHT_FACTOR;
      ensureSpace(titleH + 2);
      doc.text(
        titleLines,
        ml,
        cursorY + headingBaseSize * MM_PER_PT * 0.85,
      );
      cursorY += titleH + 2;
    }

    if (section.content) {
      await writeHtmlContent(stripLeadingHeading(section.content, section.title));
    }

    cursorY += 4;
  }

  // ── Render TOC with page numbers (deferred) ───────────────────────
  if (tocPageNumber > 0 && tocEntries.length > 0) {
    doc.setPage(tocPageNumber);
    let tocY = mt + 4;

    applyFont(headingFontFamily, "bold", headingBaseSize);
    doc.setTextColor(25, 30, 40);
    doc.text(
      "DAFTAR ISI",
      pageW / 2,
      tocY + headingBaseSize * MM_PER_PT * 0.85,
      { align: "center" },
    );
    tocY += headingBaseSize * MM_PER_PT * LINE_HEIGHT_FACTOR + 8;

    for (const entry of tocEntries) {
      const indent = entry.level === 1 ? 0 : 10;
      const fontSize = entry.level === 1 ? baseFontSize : baseFontSize - 0.5;
      const isBold = entry.level === 1;
      const lineH = fontSize * MM_PER_PT * LINE_HEIGHT_FACTOR;

      if (tocY + lineH > pageH - mb) break;

      applyFont(fontFamily, isBold ? "bold" : "normal", fontSize);
      doc.setTextColor(33, 37, 41);

      const titleX = ml + indent;
      const baselineY = tocY + fontSize * MM_PER_PT * 0.85;

      doc.text(entry.title, titleX, baselineY);
      const titleWidth = doc.getTextWidth(entry.title);

      const pageStr = `${entry.page}`;
      applyFont(fontFamily, "normal", fontSize);
      const pageNumWidth = doc.getTextWidth(pageStr);
      const pageNumX = ml + contentW - pageNumWidth;
      doc.text(pageStr, pageNumX, baselineY);

      const dotStart = titleX + titleWidth + 2;
      const dotEnd = pageNumX - 2;
      if (dotEnd > dotStart + 5) {
        doc.setTextColor(180, 180, 180);
        applyFont(fontFamily, "normal", fontSize);
        const dotW = doc.getTextWidth(". ");
        let dx = dotStart;
        while (dx + dotW < dotEnd) {
          doc.text(".", dx, baselineY);
          dx += dotW;
        }
        doc.setTextColor(33, 37, 41);
      }

      tocY += lineH + (entry.level === 1 ? 1.5 : 0.5);
    }
  }

  // ── Apply watermark, header & footer to all pages ─────────────────
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addWatermark();

    if (noHeaderFooterPages.has(i)) continue;

    // Header
    if (template.header.enabled) {
      const isFirstContent = template.cover.enabled ? i === 2 : i === 1;
      if (!(isFirstContent && template.header.differentFirstPage)) {
        applyFont(fontFamily, "normal", 8);
        doc.setTextColor(128);
        const headerText = template.header.text ?? module.title ?? "";
        doc.text(headerText, ml, mt - 5, { maxWidth: contentW });
        doc.setDrawColor(200);
        doc.line(ml, mt - 2, pageW - mr, mt - 2);
      }
    }

    // Footer
    if (template.footer.enabled) {
      const footerY = pageH - mb + 8;
      applyFont(fontFamily, "normal", 8);
      doc.setTextColor(128);

      doc.setDrawColor(200);
      doc.line(ml, footerY - 3, pageW - mr, footerY - 3);

      if (template.footer.text) {
        doc.text(template.footer.text, ml, footerY);
      }

      const rightParts: string[] = [];
      if (template.footer.showCopyright && template.footer.copyright) {
        rightParts.push(template.footer.copyright);
      }
      if (template.footer.showPageNumber) {
        rightParts.push(`${i} / ${totalPages}`);
      }
      if (rightParts.length > 0) {
        const rightText = rightParts.join("    ");
        doc.text(rightText, pageW - mr, footerY, { align: "right" });
      }
    }
  }

  return doc.output("blob");
}

/**
 * Trigger browser download of the generated PDF.
 */
export async function downloadPdf(options: ExportPdfOptions): Promise<void> {
  const blob = await generatePdf(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${options.module.title ?? "modul"}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Utility ─────────────────────────────────────────────────────────────

/**
 * Re-encode an image for PDF embedding. Picks the smallest reasonable
 * format/quality combination while preserving visible fidelity:
 *  - Sources with alpha (PNG / WebP) → PNG (lossless, keeps transparency)
 *  - Sources without alpha (JPEG / unknown) → JPEG at quality 0.82
 *  - Downscales the long edge to MAX_DIM px (~200 DPI on A4 width)
 *    so 4K phone photos don't bloat the PDF.
 */
function convertImageForPdf(src: string): Promise<{
  dataUrl: string;
  format: "PNG" | "JPEG";
  w: number;
  h: number;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      const nw = img.naturalWidth || 800;
      const nh = img.naturalHeight || 600;

      // Cap the long edge. 1600px on A4 (170mm content) ≈ 240 DPI —
      // sharper than most printers and well above visual perception.
      const MAX_DIM = 1600;
      let w = nw;
      let h = nh;
      const longEdge = Math.max(nw, nh);
      if (longEdge > MAX_DIM) {
        const scale = MAX_DIM / longEdge;
        w = Math.max(1, Math.floor(nw * scale));
        h = Math.max(1, Math.floor(nh * scale));
      }

      const isTransparentSource =
        /^data:image\/(png|webp|gif|svg)/i.test(src) ||
        /\.(png|webp|gif|svg)(\?|#|$)/i.test(src);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas-unavailable"));

      // JPEG has no alpha channel — paint a white background first so
      // transparent regions don't render as black inside the PDF.
      if (!isTransparentSource) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);

      try {
        if (isTransparentSource) {
          resolve({
            dataUrl: canvas.toDataURL("image/png"),
            format: "PNG",
            w: nw,
            h: nh,
          });
        } else {
          // 0.82 quality is visually lossless for photographs while
          // cutting size by 70-90% vs PNG of the same pixel grid.
          resolve({
            dataUrl: canvas.toDataURL("image/jpeg", 0.82),
            format: "JPEG",
            w: nw,
            h: nh,
          });
        }
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("image-load-failed"));
    img.src = src;
  });
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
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

function getFontFamily(
  family: string,
): "helvetica" | "courier" | "times" {
  switch (family) {
    case "serif":
      return "times";
    case "mono":
      return "courier";
    default:
      return "helvetica";
  }
}
