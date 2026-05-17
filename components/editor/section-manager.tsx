"use client";

import { ChevronUp, ChevronDown, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ModuleSection } from "@/types/module";
import { cn } from "@/lib/utils";

interface SectionManagerProps {
  sections: ModuleSection[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onUpdate: (id: string, patch: Partial<ModuleSection>) => void;
}

export function SectionManager({
  sections,
  activeId,
  onSelect,
  onAdd,
  onRemove,
  onMove,
  onUpdate,
}: SectionManagerProps) {
  return (
    <div className="flex h-full flex-col gap-1">
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Struktur Modul
        </h2>
        <Button size="icon-xs" variant="ghost" onClick={onAdd} aria-label="Tambah section">
          <Plus className="size-3.5" />
        </Button>
      </div>

      <nav className="flex flex-col gap-0.5 overflow-y-auto pr-1">
        {sections.length === 0 && (
          <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
            Belum ada section.
          </div>
        )}
        {sections.map((s, i) => {
          const isActive = s.id === activeId;
          return (
            <div key={s.id} className="group">
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span className="truncate">{s.title || "Tanpa Judul"}</span>
              </button>

              {isActive && (
                <div className="ml-7 mt-1 mb-1 space-y-1.5 border-l-2 border-primary/20 pl-2">
                  <Input
                    placeholder="Judul section"
                    value={s.title ?? ""}
                    onChange={(e) =>
                      onUpdate(s.id, { title: e.target.value })
                    }
                    className="h-7 text-xs"
                  />
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() => onMove(s.id, "up")}
                      disabled={i === 0}
                      aria-label="Pindah ke atas"
                    >
                      <ChevronUp className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() => onMove(s.id, "down")}
                      disabled={i === sections.length - 1}
                      aria-label="Pindah ke bawah"
                    >
                      <ChevronDown className="size-3" />
                    </Button>
                    <div className="flex-1" />
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onRemove(s.id)}
                      aria-label="Hapus section"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
