import type { ModuleSection } from "@/types/module";
import { cn } from "@/lib/utils";

const SKIP_TYPES = new Set([
  "cover",
  "daftar-isi",
  "daftar-gambar",
  "daftar-tabel",
]);

interface TocEntry {
  title: string;
  level: 1 | 2;
}

function extractTocEntries(sections: ModuleSection[]): TocEntry[] {
  const entries: TocEntry[] = [];

  for (const section of sections) {
    if (SKIP_TYPES.has(section.type)) continue;
    if (!section.title) continue;

    entries.push({ title: section.title, level: 1 });

    if (section.type === "pertemuan" && section.content) {
      const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
      let match;
      while ((match = h2Regex.exec(section.content)) !== null) {
        const text = match[1].replace(/<[^>]+>/g, "").trim();
        if (text) {
          entries.push({ title: text, level: 2 });
        }
      }
    }
  }

  return entries;
}

export function TableOfContents({ sections }: { sections: ModuleSection[] }) {
  const entries = extractTocEntries(sections);
  if (entries.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-center text-xl font-bold uppercase tracking-wide">
        Daftar Isi
      </h2>
      <div className="space-y-0.5 text-sm">
        {entries.map((entry, i) => (
          <div
            key={i}
            className={cn(
              "flex items-baseline gap-1",
              entry.level === 2 && "pl-8",
            )}
          >
            <span
              className={cn(
                "shrink-0 whitespace-nowrap",
                entry.level === 1
                  ? "font-semibold"
                  : "text-muted-foreground",
              )}
            >
              {entry.title}
            </span>
            <span className="min-w-8 grow border-b border-dotted border-muted-foreground/40" />
          </div>
        ))}
      </div>
    </section>
  );
}
