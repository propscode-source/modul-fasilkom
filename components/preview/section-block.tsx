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
  "dasar-teori": "Dasar Teori",
  "prosedur-praktikum": "Prosedur Praktikum",
  "hasil-pembahasan": "Hasil dan Pembahasan",
  "penutup": "Penutup",
  "daftar-pustaka": "Daftar Pustaka",
};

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

interface SectionBlockProps {
  section: ModuleSection;
  index: number;
}

export function SectionBlock({ section, index }: SectionBlockProps) {
  const heading =
    section.title ?? TYPE_LABEL[section.type] ?? `Section ${index + 1}`;

  const cleanContent = stripLeadingHeading(section.content || "", heading);

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold tracking-tight">
        {index + 1}. {heading}
      </h2>
      <div
        className="preview-content max-w-none"
        dangerouslySetInnerHTML={{ __html: cleanContent }}
      />
    </section>
  );
}
