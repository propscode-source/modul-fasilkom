"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { ModuleSection } from "@/types/module";

const TYPE_LABEL: Partial<Record<ModuleSection["type"], string>> = {
  "cover": "Cover",
  "kata-pengantar": "Kata Pengantar",
  "daftar-isi": "Daftar Isi",
  "daftar-gambar": "Daftar Gambar",
  "daftar-tabel": "Daftar Tabel",
  "pendahuluan": "Pendahuluan",
  "pertemuan": "Pertemuan",
  "kegiatan-belajar": "Kegiatan Belajar",
  "penutup": "Penutup",
  "daftar-pustaka": "Daftar Pustaka",
};

const PREVIEW_CHAR_LIMIT = 180;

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

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function getPreview(html: string): string {
  const text = htmlToText(html);
  if (text.length <= PREVIEW_CHAR_LIMIT) return text;
  return text.slice(0, PREVIEW_CHAR_LIMIT).trimEnd() + "…";
}

export function SectionList({ sections }: { sections: ModuleSection[] }) {
  if (sections.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed py-12 text-center">
        <FileText className="size-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Konten kosong. Tambahkan section melalui editor.
        </p>
      </div>
    );
  }

  const ordered = sections
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <div className="space-y-3">
      {ordered.map((section) => (
        <SectionItem key={section.id} section={section} />
      ))}
    </div>
  );
}

function SectionItem({ section }: { section: ModuleSection }) {
  const [open, setOpen] = useState(false);
  const heading =
    section.title ?? TYPE_LABEL[section.type] ?? "Tanpa judul";
  const cleaned = stripLeadingHeading(section.content || "", heading);
  const preview = getPreview(cleaned);
  const hasContent = preview.length > 0;

  return (
    <article className="rounded-md border bg-card">
      <header className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold leading-tight">{heading}</h2>
            {TYPE_LABEL[section.type] && (
              <Badge variant="secondary" className="text-xs font-normal">
                {TYPE_LABEL[section.type]}
              </Badge>
            )}
          </div>
          {!open && hasContent && (
            <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
              {preview}
            </p>
          )}
        </div>
        {hasContent && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen((v) => !v)}
            className="shrink-0"
            aria-expanded={open}
          >
            {open ? (
              <>
                <ChevronUp className="mr-1 size-4" />
                Tutup
              </>
            ) : (
              <>
                <ChevronDown className="mr-1 size-4" />
                Lihat selengkapnya
              </>
            )}
          </Button>
        )}
      </header>

      {open && hasContent && (
        <>
          <Separator />
          <div className="px-4 py-3">
            <div
              className="preview-content prose prose-sm max-w-none break-words dark:prose-invert text-muted-foreground [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-md [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:p-2 [&_th]:bg-muted [&_td]:border [&_td]:border-border [&_td]:p-2 [&_p]:min-h-[1.2em] [&_p:empty]:before:content-['\\00a0']"
              dangerouslySetInnerHTML={{ __html: cleaned }}
            />
          </div>
        </>
      )}
    </article>
  );
}
