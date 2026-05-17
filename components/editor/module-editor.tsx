"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Eye,
  FileText,
} from "lucide-react";
import { useEditorStore, type SaveStatus } from "@/stores/editor-store";
import { useAutoSave } from "@/hooks/useAutoSave";
import { SectionManager } from "./section-manager";
import { SectionEditor } from "./section-editor";
import { ContentPreview } from "./content-preview";
import { ModuleMetadataForm } from "./module-metadata-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Module, ModuleSection } from "@/types/module";

interface ModuleEditorProps {
  module: Module;
}

/** Template konten untuk satu pertemuan praktikum */
function createPertemuanContent(nomor: number, judul: string): string {
  return `<h2>I. CPMK</h2><ul><li>Mengetahui ...</li><li>Mampu menjalankan ...</li><li>Mampu menganalisis ...</li></ul><h2>II. Alat dan Bahan / Perangkat Lunak</h2><ul><li>Laptop</li><li>Perangkat lunak yang dibutuhkan</li></ul><h2>III. Dasar Teori</h2><p>Tuliskan landasan teori yang relevan dengan materi pertemuan ini.</p><h2>IV. Kegiatan Praktikum (berupa Langkah-langkah Praktikum)</h2><ol><li>Langkah pertama</li><li>Langkah kedua</li><li>Langkah ketiga</li></ol><h2>V. Tugas / Latihan</h2><ol><li>Soal pertama</li><li>Soal kedua</li></ol>`;
}

const ACADEMIC_TEMPLATE: Omit<ModuleSection, "id">[] = [
  {
    type: "kata-pengantar",
    title: "Kata Pengantar",
    order: 1,
    content: `<p>Puji syukur kami panjatkan atas terselesaikannya modul praktikum ini. Modul ini disusun sebagai panduan bagi mahasiswa dalam melaksanakan kegiatan praktikum.</p><p>Kami menyadari bahwa modul ini masih jauh dari sempurna. Oleh karena itu, kritik dan saran yang membangun sangat kami harapkan demi perbaikan di masa mendatang.</p><p>Terima kasih kepada semua pihak yang telah membantu penyusunan modul ini.</p>`,
  },
  {
    type: "pertemuan",
    title: "Pertemuan 1 - Judul Materi",
    order: 2,
    content: createPertemuanContent(1, "Judul Materi Pertemuan 1"),
  },
  {
    type: "pertemuan",
    title: "Pertemuan 2 - Judul Materi",
    order: 3,
    content: createPertemuanContent(2, "Judul Materi Pertemuan 2"),
  },
  {
    type: "pertemuan",
    title: "Pertemuan 3 - Judul Materi",
    order: 4,
    content: createPertemuanContent(3, "Judul Materi Pertemuan 3"),
  },
  {
    type: "penutup",
    title: "Penutup",
    order: 5,
    content: `<h3>Kesimpulan</h3><ol><li>Kesimpulan pertama berdasarkan tujuan.</li><li>Kesimpulan kedua berdasarkan analisis data.</li></ol><h3>Saran</h3><p>Saran untuk pengembangan dan perbaikan ke depan.</p>`,
  },
  {
    type: "daftar-pustaka",
    title: "Daftar Pustaka",
    order: 6,
    content: `<ol><li>Penulis, A. (Tahun). <em>Judul Buku</em>. Penerbit.</li><li>Penulis, B. (Tahun). Judul Artikel. <em>Nama Jurnal</em>, Volume(Nomor), halaman.</li></ol>`,
  },
];

function generateId(): string {
  return `sec-${crypto.randomUUID().slice(0, 8)}`;
}

function newSection(order: number): ModuleSection {
  const pertemuanCount = order; // approximate
  return {
    id: generateId(),
    type: "pertemuan",
    title: `Pertemuan ${pertemuanCount} - Judul Materi`,
    content: createPertemuanContent(pertemuanCount, "Judul Materi"),
    order,
  };
}

function createAcademicSections(): ModuleSection[] {
  return ACADEMIC_TEMPLATE.map((t) => ({ ...t, id: generateId() }));
}

export function ModuleEditor({ module }: ModuleEditorProps) {
  const {
    load,
    content,
    setSection,
    addSection,
    removeSection,
    reorderSections,
    saveStatus,
    setStatus,
    markSaved,
    isDirty,
  } = useEditorStore();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [meta, setMeta] = useState<Partial<Module>>({});
  const [, startTransition] = useTransition();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showMeta, setShowMeta] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    load(module);
    const sections = (module.content as { sections?: ModuleSection[] })
      ?.sections;
    if (sections && sections.length > 0) {
      setActiveId(sections[0].id);
    } else {
      const academic = createAcademicSections();
      academic.forEach((s) => addSection(s));
      setActiveId(academic[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module.id]);

  const sortedSections = useMemo(
    () =>
      [...content.sections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [content.sections],
  );

  const activeSection = sortedSections.find((s) => s.id === activeId) ?? null;

  const fullHtml = useMemo(() => {
    return sortedSections.map((s) => s.content).join("\n\n");
  }, [sortedSections]);

  const payload = useMemo(
    () => ({ content, ...meta }),
    [content, meta],
  );

  useAutoSave(
    payload,
    async () => {
      if (!isDirty && Object.keys(meta).length === 0) return;
      setStatus("saving");
      try {
        const res = await fetch(`/api/modules/${module.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("SAVE_FAILED");
        markSaved();
      } catch {
        setStatus("error");
        toast.error("Gagal menyimpan", {
          description: "Perubahan akan dicoba lagi otomatis.",
        });
      }
    },
    { delay: 4000, enabled: true },
  );

  useEffect(() => {
    const handler = () => {
      if (!isDirty) return;
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      navigator.sendBeacon?.(`/api/modules/${module.id}`, blob);
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, payload, module.id]);

  function onAddSection() {
    const order = sortedSections.length + 1;
    const s = newSection(order);
    addSection(s);
    setActiveId(s.id);
  }

  function onMove(id: string, direction: "up" | "down") {
    const ids = sortedSections.map((s) => s.id);
    const i = ids.indexOf(id);
    if (i < 0) return;
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorderSections(ids);
  }

  function onRemove(id: string) {
    removeSection(id);
    if (activeId === id) {
      const remaining = sortedSections.filter((s) => s.id !== id);
      setActiveId(remaining[0]?.id ?? null);
    }
  }

  function onMetaChange(patch: Partial<Module>) {
    setMeta((m) => ({ ...m, ...patch }));
  }

  function onContentChange(html: string) {
    if (!activeId) return;
    startTransition(() => setSection(activeId, { content: html }));
  }

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b bg-background px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Tutup sidebar" : "Buka sidebar"}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="size-4" />
            ) : (
              <PanelLeftOpen className="size-4" />
            )}
          </Button>
          <span className="text-sm font-medium truncate max-w-[200px]">
            {module.title || "Modul Tanpa Judul"}
          </span>
          <SaveIndicator status={saveStatus} />
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={showMeta ? "secondary" : "ghost"}
            onClick={() => setShowMeta((v) => !v)}
            className="text-xs"
          >
            Metadata
          </Button>
          <Button
            size="sm"
            variant={showPreview ? "secondary" : "ghost"}
            onClick={() => setShowPreview((v) => !v)}
            className="text-xs gap-1"
          >
            <Eye className="size-3.5" />
            Preview
          </Button>
        </div>
      </div>

      {/* Metadata panel (collapsible) */}
      {showMeta && (
        <div className="border-b p-3">
          <ModuleMetadataForm
            module={{ ...module, ...meta }}
            onChange={onMetaChange}
          />
        </div>
      )}

      {/* Main editor area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="w-[220px] flex-none overflow-y-auto border-r bg-muted/30 p-2">
            <SectionManager
              sections={sortedSections}
              activeId={activeId}
              onSelect={setActiveId}
              onAdd={onAddSection}
              onRemove={onRemove}
              onMove={onMove}
              onUpdate={(id, patch) => setSection(id, patch)}
            />
          </aside>
        )}

        {/* Rich Text Editor */}
        <div className="flex min-w-0 flex-1 overflow-hidden">
          <div
            className={cn(
              "flex min-h-0 flex-col overflow-hidden",
              showPreview ? "w-1/2 border-r" : "w-full",
            )}
          >
            <div className="flex flex-none items-center gap-2 border-b bg-muted/50 px-3 py-1.5">
              <FileText className="size-3.5 text-muted-foreground" />
              <span className="text-xs font-medium text-muted-foreground">
                {activeSection?.title || "Editor"}
              </span>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {activeSection ? (
                <SectionEditor
                  key={activeId}
                  initialHTML={activeSection.content}
                  onChange={onContentChange}
                  placeholder="Tulis konten section di sini..."
                  className="h-full w-full p-3"
                  contentClassName="max-h-none min-h-0 flex-1"
                />
              ) : (
                <div className="grid h-full w-full place-items-center text-muted-foreground text-sm">
                  Pilih section untuk mulai mengedit
                </div>
              )}
            </div>
          </div>

          {/* Preview (optional) */}
          {showPreview && (
            <div className="flex min-h-0 w-1/2 flex-col overflow-hidden">
              <div className="flex flex-none items-center gap-2 border-b bg-muted/50 px-3 py-1.5">
                <Eye className="size-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground">
                  Preview
                </span>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden p-3">
                <ContentPreview
                  html={activeSection?.content ?? fullHtml}
                  className="h-full rounded-md shadow-inner"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;
  return (
    <span className="ml-2 flex items-center gap-1 text-xs text-muted-foreground">
      {status === "saving" && (
        <>
          <Loader2 className="size-3 animate-spin" /> Menyimpan...
        </>
      )}
      {status === "saved" && (
        <>
          <CheckCircle2 className="size-3 text-emerald-500" /> Tersimpan
        </>
      )}
      {status === "error" && (
        <>
          <AlertCircle className="size-3 text-destructive" /> Gagal
        </>
      )}
    </span>
  );
}
