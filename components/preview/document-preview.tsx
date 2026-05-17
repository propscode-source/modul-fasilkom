"use client";

import { useMemo } from "react";
import type { Module, ModuleContent, ModuleSection } from "@/types/module";
import {
  type TemplateConfig,
  PAGE_SIZES_MM,
  DEFAULT_TEMPLATE_CONFIG,
} from "@/types/template";
import { CoverPage } from "./cover-page";
import { TableOfContents } from "./table-of-contents";
import { PageHeader, PageFooter } from "./header-footer";
import { Watermark } from "./watermark";
import { cn } from "@/lib/utils";

interface DocumentPreviewProps {
  module: Module;
  template?: TemplateConfig;
  className?: string;
  scale?: number;
}

const MM_TO_PX = 96 / 25.4;

function resolveFontStack(family: string): string {
  switch (family) {
    case "serif":
      return "Georgia, serif";
    case "mono":
      return "ui-monospace, monospace";
    case "poppins":
      return "var(--font-poppins, Poppins), system-ui, sans-serif";
    default:
      return "var(--font-sans), Inter, system-ui, sans-serif";
  }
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

type PageSlot =
  | { type: "cover" }
  | { type: "kata-pengantar"; section: ModuleSection }
  | { type: "toc" }
  | { type: "pertemuan-divider"; section: ModuleSection }
  | { type: "pertemuan-content"; section: ModuleSection }
  | { type: "penutup"; section: ModuleSection }
  | { type: "daftar-pustaka"; section: ModuleSection };

function getDocumentOrderSections(sections: ModuleSection[]): ModuleSection[] {
  const kata = sections.filter((s) => s.type === "kata-pengantar");
  const pertemuan = sections.filter((s) => s.type === "pertemuan");
  const penutup = sections.filter((s) => s.type === "penutup");
  const daftarPustaka = sections.filter((s) => s.type === "daftar-pustaka");
  return [...kata, ...pertemuan, ...penutup, ...daftarPustaka];
}

export function DocumentPreview({
  module,
  template: rawTemplate,
  className,
  scale = 1,
}: DocumentPreviewProps) {
  const template: TemplateConfig = {
    cover: { ...DEFAULT_TEMPLATE_CONFIG.cover, ...rawTemplate?.cover },
    header: { ...DEFAULT_TEMPLATE_CONFIG.header, ...rawTemplate?.header },
    footer: { ...DEFAULT_TEMPLATE_CONFIG.footer, ...rawTemplate?.footer },
    watermark: {
      ...DEFAULT_TEMPLATE_CONFIG.watermark,
      ...rawTemplate?.watermark,
    },
    layout: { ...DEFAULT_TEMPLATE_CONFIG.layout, ...rawTemplate?.layout },
    typography: {
      ...DEFAULT_TEMPLATE_CONFIG.typography,
      ...rawTemplate?.typography,
    },
  };

  const content = (module.content as unknown as ModuleContent) ?? {
    sections: [],
  };
  const sections = [...(content.sections ?? [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );

  const orderedSections = useMemo(
    () => getDocumentOrderSections(sections),
    [sections],
  );

  const dim = PAGE_SIZES_MM[template.layout.pageSize];
  const isLandscape = template.layout.orientation === "landscape";
  const widthMm = isLandscape ? dim.h : dim.w;
  const heightMm = isLandscape ? dim.w : dim.h;
  const pageWidth = widthMm * MM_TO_PX;
  const pageHeight = heightMm * MM_TO_PX;

  const accentColor = useMemo(() => {
    const bg = template.cover.backgroundColor ?? "#ffffff";
    const hex = bg.replace("#", "");
    const r = parseInt(hex.substring(0, 2) || "1F", 16);
    const g = parseInt(hex.substring(2, 4) || "4E", 16);
    const b = parseInt(hex.substring(4, 6) || "79", 16);
    if (r > 240 && g > 240 && b > 240) return "#1F4E79";
    return bg;
  }, [template.cover.backgroundColor]);

  const pageSlots = useMemo(() => {
    const slots: PageSlot[] = [];

    if (template.cover.enabled) {
      slots.push({ type: "cover" });
    }

    for (const s of sections) {
      if (s.type === "kata-pengantar") {
        slots.push({ type: "kata-pengantar", section: s });
      }
    }

    if (content.toc !== false && sections.length > 0) {
      slots.push({ type: "toc" });
    }

    for (const s of sections) {
      if (s.type === "pertemuan") {
        slots.push({ type: "pertemuan-divider", section: s });
        slots.push({ type: "pertemuan-content", section: s });
      }
    }

    for (const s of sections) {
      if (s.type === "penutup") {
        slots.push({ type: "penutup", section: s });
      }
    }

    for (const s of sections) {
      if (s.type === "daftar-pustaka") {
        slots.push({ type: "daftar-pustaka", section: s });
      }
    }

    return slots;
  }, [template.cover.enabled, content.toc, sections]);

  const totalPages = pageSlots.length;

  return (
    <div className={cn("flex flex-col items-center gap-6", className)}>
      {pageSlots.map((slot, i) => {
        const pageNumber = i + 1;
        const isFullPage =
          slot.type === "cover" || slot.type === "pertemuan-divider";
        const isCover = slot.type === "cover";

        return (
          <Page
            key={`page-${i}-${slot.type}`}
            width={pageWidth}
            height={pageHeight}
            scale={scale}
            template={template}
            pageNumber={pageNumber}
            pageCount={totalPages}
            isFirst={slot.type === "cover"}
            isFullPage={isFullPage}
            edgeToEdge={isCover}
          >
            {slot.type === "cover" && (
              <CoverPage module={module} config={template.cover} />
            )}
            {slot.type === "kata-pengantar" && (
              <SectionContent section={slot.section} />
            )}
            {slot.type === "toc" && (
              <TableOfContents sections={orderedSections} />
            )}
            {slot.type === "pertemuan-divider" && (
              <PertemuanDivider
                title={slot.section.title ?? "Pertemuan"}
                accentColor={accentColor}
              />
            )}
            {slot.type === "pertemuan-content" && (
              <SectionContent section={slot.section} showTitle={false} />
            )}
            {slot.type === "penutup" && (
              <SectionContent section={slot.section} />
            )}
            {slot.type === "daftar-pustaka" && (
              <SectionContent section={slot.section} />
            )}
          </Page>
        );
      })}
    </div>
  );
}

const TYPE_LABEL: Partial<Record<ModuleSection["type"], string>> = {
  "kata-pengantar": "Kata Pengantar",
  "pertemuan": "Pertemuan",
  "penutup": "Penutup",
  "daftar-pustaka": "Daftar Pustaka",
};

function SectionContent({
  section,
  showTitle = true,
}: {
  section: ModuleSection;
  showTitle?: boolean;
}) {
  const heading = section.title ?? TYPE_LABEL[section.type] ?? "Section";
  const cleanContent = stripLeadingHeading(section.content || "", heading);

  return (
    <section className="space-y-3">
      {showTitle && (
        <h2
          className="text-lg font-bold tracking-tight"
          style={{ fontFamily: "var(--heading-font)" }}
        >
          {heading}
        </h2>
      )}
      {cleanContent && (
        <div
          className="preview-content max-w-none text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: cleanContent }}
        />
      )}
    </section>
  );
}

function PertemuanDivider({
  title,
  accentColor,
}: {
  title: string;
  accentColor: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6">
      <div className="flex w-3/4 flex-col gap-[3px]">
        <div className="h-[3px]" style={{ backgroundColor: accentColor }} />
        <div className="h-px" style={{ backgroundColor: accentColor }} />
      </div>
      <h1
        className="text-2xl font-bold uppercase tracking-widest"
        style={{ color: accentColor, fontFamily: "var(--heading-font)" }}
      >
        {title}
      </h1>
      <p
        className="text-base tracking-[0.3em]"
        style={{ color: accentColor }}
      >
        ◆ ◆ ◆
      </p>
      <div className="flex w-3/4 flex-col gap-[3px]">
        <div className="h-px" style={{ backgroundColor: accentColor }} />
        <div className="h-[3px]" style={{ backgroundColor: accentColor }} />
      </div>
    </div>
  );
}

interface PageProps {
  width: number;
  height: number;
  scale: number;
  template: TemplateConfig;
  pageNumber: number;
  pageCount: number;
  isFirst?: boolean;
  isFullPage?: boolean;
  edgeToEdge?: boolean;
  children: React.ReactNode;
}

function Page({
  width,
  height,
  scale,
  template,
  pageNumber,
  pageCount,
  isFirst,
  isFullPage,
  edgeToEdge,
  children,
}: PageProps) {
  const style: React.CSSProperties = {
    width,
    height,
    transform: `scale(${scale})`,
    transformOrigin: "top center",
    fontFamily: resolveFontStack(template.typography.fontFamily),
    fontSize: template.typography.baseSize,
    ...({
      "--heading-font": resolveFontStack(
        template.typography.headingFamily ?? template.typography.fontFamily,
      ),
      "--heading-size": `${template.typography.headingSize}px`,
    } as React.CSSProperties),
  };
  if (!edgeToEdge) {
    style.paddingTop = template.layout.marginTop * MM_TO_PX;
    style.paddingRight = template.layout.marginRight * MM_TO_PX;
    style.paddingBottom = template.layout.marginBottom * MM_TO_PX;
    style.paddingLeft = template.layout.marginLeft * MM_TO_PX;
  }

  return (
    <div
      className="relative bg-white text-black shadow-md ring-1 ring-border dark:bg-zinc-100"
      style={style}
    >
      <Watermark config={template.watermark} />
      <div className="relative z-10 flex h-full flex-col">
        {!isFullPage && (
          <PageHeader config={template.header} isFirstPage={isFirst} />
        )}
        <div className="flex-1 overflow-hidden">{children}</div>
        {!isFullPage && (
          <PageFooter
            config={template.footer}
            pageNumber={pageNumber}
            pageCount={pageCount}
          />
        )}
      </div>
    </div>
  );
}
