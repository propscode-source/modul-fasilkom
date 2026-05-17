"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { Upload, Trash2, ImageIcon } from "lucide-react";
import { useTemplateStore } from "@/stores/template-store";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NumberField, TextField, Toggle } from "./designer-controls";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB

export function CoverDesigner() {
  const { config, set } = useTemplateStore();
  const c = config.cover;
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar");
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      toast.error("Ukuran logo maksimal 2MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        set("cover", { logoUrl: reader.result });
        toast.success("Logo berhasil diupload");
      }
    };
    reader.onerror = () => {
      toast.error("Gagal membaca file gambar");
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveLogo() {
    set("cover", { logoUrl: undefined });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cover</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Toggle
          label="Aktifkan halaman cover"
          checked={c.enabled}
          onCheckedChange={(v) => set("cover", { enabled: v })}
          description="Halaman judul ditampilkan sebagai halaman pertama."
        />
        {c.enabled && (
          <>
            <TextField
              label="Judul cover (opsional, override judul modul)"
              value={c.title}
              onChange={(v) => set("cover", { title: v || undefined })}
            />
            <TextField
              label="Subjudul"
              value={c.subtitle}
              onChange={(v) => set("cover", { subtitle: v || undefined })}
            />

            <div className="space-y-2">
              <label className="text-sm font-medium">Logo</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />
              {c.logoUrl ? (
                <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.logoUrl}
                    alt="Logo preview"
                    className="size-12 shrink-0 rounded border bg-white object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">
                      Logo terpasang
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Klik &ldquo;Ganti&rdquo; untuk mengubah
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="mr-1 size-3" />
                    Ganti
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleRemoveLogo}
                    aria-label="Hapus logo"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-center"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageIcon className="mr-2 size-4" />
                  Upload Logo
                </Button>
              )}
              <p className="text-[11px] text-muted-foreground">
                Format: PNG, JPG, WEBP, SVG. Maks 2MB.
              </p>
            </div>

            <NumberField
              label="Ukuran logo"
              unit="px"
              value={c.logoSize}
              min={32}
              max={256}
              step={4}
              onChange={(v) => set("cover", { logoSize: v })}
            />
            <TextField
              label="Warna background"
              value={c.backgroundColor}
              placeholder="#ffffff"
              onChange={(v) => set("cover", { backgroundColor: v })}
            />
            <Toggle
              label="Tampilkan dosen"
              checked={!!c.showLecturer}
              onCheckedChange={(v) => set("cover", { showLecturer: v })}
            />
            <Toggle
              label="Tampilkan program studi"
              checked={!!c.showProgram}
              onCheckedChange={(v) => set("cover", { showProgram: v })}
            />
            <Toggle
              label="Tampilkan tahun akademik"
              checked={!!c.showAcademicYear}
              onCheckedChange={(v) => set("cover", { showAcademicYear: v })}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
