"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, ChevronUp, ChevronDown, Save, PanelLeftClose, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionEditor } from "@/components/editor/section-editor";
import { ContentPreview } from "@/components/editor/content-preview";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import type { ModuleSection } from "@/types/module";

const SECTION_TYPES: Partial<Record<ModuleSection["type"], string>> = {
  "kata-pengantar": "Kata Pengantar",
  "pertemuan": "Pertemuan",
  "penutup": "Penutup",
  "daftar-pustaka": "Daftar Pustaka",
};

type ManualSectionType = "kata-pengantar" | "pertemuan" | "penutup" | "daftar-pustaka";

interface SectionDraft {
  _key: string;
  type: ManualSectionType;
  title: string;
  content: string;
}

function generateSafeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

function createEmptySection(): SectionDraft {
  return {
    _key: generateSafeId(),
    type: "pertemuan",
    title: "",
    content: "",
  };
}

function createPertemuanContent(nomor: number): string {
  return `<h2>I. CPMK</h2><ul><li>Mengetahui ...</li><li>Mampu menjalankan ...</li><li>Mampu menganalisis ...</li></ul><h2>II. Alat dan Bahan / Perangkat Lunak</h2><ul><li>Laptop</li><li>Perangkat lunak yang dibutuhkan</li></ul><h2>III. Dasar Teori</h2><p>Tuliskan landasan teori yang relevan dengan materi pertemuan ini.</p><h2>IV. Kegiatan Praktikum (berupa Langkah-langkah Praktikum)</h2><ol><li>Langkah pertama</li><li>Langkah kedua</li><li>Langkah ketiga</li></ol><h2>V. Tugas / Latihan</h2><ol><li>Soal pertama</li><li>Soal kedua</li></ol>`;
}

function getPlaceholderForType(type: ManualSectionType): string {
  switch (type) {
    case "kata-pengantar":
      return "Tulis kata pengantar modul di sini...";
    case "pertemuan":
      return "Tulis konten pertemuan praktikum di sini...";
    case "penutup":
      return "Tulis kesimpulan dan saran di sini...";
    case "daftar-pustaka":
      return "Tulis referensi pustaka di sini...";
    default:
      return "Tulis konten section di sini...";
  }
}

export function ManualForm() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [semester, setSemester] = useState("Ganjil 2025/2026");
  const [program, setProgram] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [lab, setLab] = useState("");
  const [code, setCode] = useState("");
  const [showPreview, setShowPreview] = useState(true);

  const [sections, setSections] = useState<SectionDraft[]>([]);

  useEffect(() => {
    setSections([
      {
        _key: generateSafeId(),
        type: "kata-pengantar",
        title: "Kata Pengantar",
        content: `<h2>Kata Pengantar</h2><p>Puji syukur kami panjatkan atas terselesaikannya modul praktikum ini. Modul ini disusun sebagai panduan bagi mahasiswa dalam melaksanakan kegiatan praktikum.</p><p>Kami menyadari bahwa modul ini masih jauh dari sempurna. Oleh karena itu, kritik dan saran yang membangun sangat kami harapkan demi perbaikan di masa mendatang.</p><p>Terima kasih kepada semua pihak yang telah membantu penyusunan modul ini.</p>`,
      },
      {
        _key: generateSafeId(),
        type: "pertemuan",
        title: "Pertemuan 1 - Judul Materi",
        content: createPertemuanContent(1),
      },
      {
        _key: generateSafeId(),
        type: "pertemuan",
        title: "Pertemuan 2 - Judul Materi",
        content: createPertemuanContent(2),
      },
      {
        _key: generateSafeId(),
        type: "pertemuan",
        title: "Pertemuan 3 - Judul Materi",
        content: createPertemuanContent(3),
      },
      {
        _key: generateSafeId(),
        type: "penutup",
        title: "Penutup",
        content: `<h2>Penutup</h2><h3>Kesimpulan</h3><ol><li>Kesimpulan pertama berdasarkan tujuan.</li><li>Kesimpulan kedua berdasarkan analisis data.</li></ol><h3>Saran</h3><p>Saran untuk pengembangan dan perbaikan ke depan.</p>`,
      },
      {
        _key: generateSafeId(),
        type: "daftar-pustaka",
        title: "Daftar Pustaka",
        content: `<h2>Daftar Pustaka</h2><ol><li>Penulis, A. (Tahun). <em>Judul Buku</em>. Penerbit.</li><li>Penulis, B. (Tahun). Judul Artikel. <em>Nama Jurnal</em>, Volume(Nomor), halaman.</li></ol>`,
      },
    ]);
  }, []);

  function addSection() {
    setSections((prev) => [...prev, createEmptySection()]);
  }

  function removeSection(key: string) {
    setSections((prev) => prev.filter((s) => s._key !== key));
  }

  function updateSection(key: string, field: keyof SectionDraft, value: string) {
    setSections((prev) =>
      prev.map((s) => (s._key === key ? { ...s, [field]: value } : s)),
    );
  }

  function moveSection(key: string, direction: "up" | "down") {
    setSections((prev) => {
      const idx = prev.findIndex((s) => s._key === key);
      if (idx === -1) return prev;
      if (direction === "up" && idx === 0) return prev;
      if (direction === "down" && idx === prev.length - 1) return prev;

      const newSections = [...prev];
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      const temp = newSections[idx];
      newSections[idx] = newSections[targetIdx];
      newSections[targetIdx] = temp;
      return newSections;
    });
  }

  const previewHtml = useMemo(
    () =>
      sections
        .filter((s) => s.title.trim() || s.content.trim())
        .map((s) => s.content)
        .join("\n\n"),
    [sections],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Judul modul wajib diisi.");
      return;
    }

    const moduleSections = sections
      .filter((s) => s.title.trim() || s.content.trim())
      .map((s, i) => ({
        id: generateSafeId(),
        type: s.type,
        title: s.title.trim(),
        content: s.content.trim(),
        order: i,
      }));

    setSaving(true);
    try {
      const res = await fetch("/api/modules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          code: code.trim() || null,
          subject: subject.trim() || null,
          semester: semester.trim() || null,
          program: program.trim() || null,
          lecturer: lecturer.trim() || null,
          lab: lab.trim() || null,
          content: {
            sections: moduleSections,
            toc: true,
            version: 1,
          },
        }),
      });

      if (!res.ok) {
        throw new Error("CREATE_FAILED");
      }

      const data = (await res.json()) as { id: string };
      toast.success("Modul berhasil dibuat");
      router.push(`/modules/${data.id}`);
      router.refresh();
    } catch {
      toast.error("Gagal membuat modul. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex h-full min-h-0 flex-1 flex-col gap-4 overflow-hidden"
    >
      {/* Action bar (sticky, non-scroll) */}
      <div className="flex flex-none items-center justify-between">
        <div className="flex items-center gap-2">
          <Label className="text-base font-medium">Konten Modul</Label>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setShowPreview((p) => !p)}
            title={showPreview ? "Sembunyikan preview" : "Tampilkan preview"}
          >
            {showPreview ? <PanelLeftClose className="size-4" /> : <PanelLeft className="size-4" />}
          </Button>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addSection}
            disabled={saving}
          >
            <Plus className="size-4" />
            Tambah Section
          </Button>
          <Button type="submit" size="sm" disabled={saving}>
            <Save className="size-4" />
            {saving ? "Menyimpan..." : "Simpan Modul"}
          </Button>
        </div>
      </div>

      {/* Body: left scrollable (metadata + sections), right preview */}
      <div
        className={`grid min-h-0 flex-1 gap-4 overflow-hidden ${
          showPreview ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* Left: scrollable area */}
        <div className="min-h-0 space-y-4 overflow-y-auto scrollbar-hidden pr-1">
          {/* Metadata modul */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="manual-title">Judul Modul *</Label>
              <Input
                id="manual-title"
                placeholder="contoh: Modul Praktikum Stack & Queue"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={saving}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-code">Kode Modul</Label>
              <Input
                id="manual-code"
                placeholder="contoh: ASD-03"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-subject">Mata Kuliah</Label>
              <Input
                id="manual-subject"
                placeholder="contoh: Algoritma & Struktur Data"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-topic">Topik</Label>
              <Input
                id="manual-topic"
                placeholder="contoh: Implementasi Stack & Queue"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-program">Program Studi</Label>
              <Input
                id="manual-program"
                placeholder="contoh: S1 Informatika"
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-semester">Semester</Label>
              <Input
                id="manual-semester"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-lecturer">Dosen Pengampu</Label>
              <Input
                id="manual-lecturer"
                placeholder="contoh: Dr. Budi Santoso, M.Kom."
                value={lecturer}
                onChange={(e) => setLecturer(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-lab">Laboratorium</Label>
              <Input
                id="manual-lab"
                placeholder="contoh: Lab Pemrograman Dasar"
                value={lab}
                onChange={(e) => setLab(e.target.value)}
                disabled={saving}
              />
            </div>
          </div>

          {/* Section list */}
          <div className="space-y-3">
            {sections.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
                  <p className="text-sm text-muted-foreground">
                    Belum ada section. Klik &quot;Tambah Section&quot; untuk mulai menulis konten modul.
                  </p>
                </CardContent>
              </Card>
            ) : (
              sections.map((section, idx) => (
                <Card key={section._key}>
                  <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                    <span className="text-xs font-medium text-muted-foreground w-6 text-center">
                      #{idx + 1}
                    </span>
                    <div className="flex flex-1 items-center gap-2">
                      <Select
                        value={section.type}
                        onValueChange={(v) =>
                          updateSection(section._key, "type", v as ManualSectionType)
                        }
                        disabled={saving}
                      >
                        <SelectTrigger className="h-8 w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(SECTION_TYPES).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-foreground"
                        onClick={() => moveSection(section._key, "up")}
                        disabled={saving || idx === 0}
                        aria-label="Pindah ke atas"
                      >
                        <ChevronUp className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-foreground"
                        onClick={() => moveSection(section._key, "down")}
                        disabled={saving || idx === sections.length - 1}
                        aria-label="Pindah ke bawah"
                      >
                        <ChevronDown className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeSection(section._key)}
                        disabled={saving}
                        aria-label="Hapus section"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    <Input
                      placeholder="Judul section"
                      value={section.title}
                      onChange={(e) => updateSection(section._key, "title", e.target.value)}
                      disabled={saving}
                    />
                    <SectionEditor
                      initialHTML={section.content}
                      placeholder={getPlaceholderForType(section.type)}
                      onChange={(html) => updateSection(section._key, "content", html)}
                    />
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>

        {/* Right: Live Preview */}
        {showPreview && (
          <div className="min-h-0 overflow-hidden">
            <ContentPreview
              html={previewHtml}
              className="h-full rounded-md border shadow-inner"
            />
          </div>
        )}
      </div>
    </form>
  );
}
