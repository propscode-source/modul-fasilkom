import type { CoverConfig } from "@/types/template";
import type { Module } from "@/types/module";

interface CoverPageProps {
  module: Module;
  config: CoverConfig;
}

function computeAccentColor(backgroundColor?: string): string {
  const bg = backgroundColor ?? "#ffffff";
  const hex = bg.replace("#", "");
  const r = parseInt(hex.substring(0, 2) || "1F", 16);
  const g = parseInt(hex.substring(2, 4) || "4E", 16);
  const b = parseInt(hex.substring(4, 6) || "79", 16);
  if (r > 240 && g > 240 && b > 240) return "#1F4E79";
  return bg;
}

export function CoverPage({ module, config }: CoverPageProps) {
  if (!config.enabled) return null;

  const title = config.title || module.title || "Modul Praktikum";
  const subtitle = config.subtitle || module.subject;
  const logoPosition = config.logoPosition ?? "top";
  const logoSize = config.logoSize ?? 96;
  const accentColor = computeAccentColor(config.backgroundColor);

  const showLecturer = config.showLecturer !== false;
  const showProgram = config.showProgram !== false;
  const showAcademicYear = config.showAcademicYear !== false;

  return (
    <div
      className="flex h-full w-full flex-col items-center text-center"
      style={{
        backgroundColor: config.backgroundColor,
        backgroundImage: config.backgroundUrl
          ? `url(${config.backgroundUrl})`
          : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* Top logo */}
      {config.logoUrl && logoPosition === "top" && (
        <div className="flex justify-center pt-10 pb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={config.logoUrl}
            alt="Logo"
            style={{ width: logoSize, height: "auto" }}
            className="object-contain"
          />
        </div>
      )}

      {/* Title block (vertically centered) */}
      <div className="my-auto flex w-full flex-col items-center gap-3 px-12">
        {/* Top decorative border */}
        <div className="flex w-full flex-col gap-[3px]">
          <div className="h-[3px]" style={{ backgroundColor: accentColor }} />
          <div className="h-px" style={{ backgroundColor: accentColor }} />
        </div>

        <h1
          className="text-2xl font-bold uppercase tracking-[0.2em]"
          style={{ color: accentColor, fontFamily: "var(--heading-font)" }}
        >
          Modul Praktikum
        </h1>

        <h2
          className="text-3xl font-bold leading-tight tracking-tight"
          style={{ fontFamily: "var(--heading-font)" }}
        >
          {title}
        </h2>

        {subtitle && (
          <p className="text-lg text-zinc-700">{subtitle}</p>
        )}

        {module.code && (
          <p className="text-sm text-zinc-600">Kode: {module.code}</p>
        )}

        {/* Bottom decorative border */}
        <div className="flex w-full flex-col gap-[3px]">
          <div className="h-px" style={{ backgroundColor: accentColor }} />
          <div className="h-[3px]" style={{ backgroundColor: accentColor }} />
        </div>
      </div>

      {/* Center logo (between title and metadata) */}
      {config.logoUrl && logoPosition === "center" && (
        <div className="flex justify-center py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={config.logoUrl}
            alt="Logo"
            style={{ width: logoSize, height: "auto" }}
            className="object-contain"
          />
        </div>
      )}

      {/* Metadata block at bottom */}
      <div className="flex w-full flex-col items-center gap-3 pb-12">
        {showLecturer && module.lecturer && (
          <div className="space-y-0.5">
            <p className="text-xs uppercase tracking-wider text-zinc-600">
              Disusun Oleh
            </p>
            <p className="text-base font-semibold">{module.lecturer}</p>
          </div>
        )}

        <div className="space-y-0.5 text-sm text-zinc-700">
          {showProgram && module.program && (
            <p className="font-medium">{module.program}</p>
          )}
          {module.semester && <p>Semester {module.semester}</p>}
          {module.lab && <p>Laboratorium {module.lab}</p>}
          {showAcademicYear && module.academic_year && (
            <p>Tahun Akademik {module.academic_year}</p>
          )}
        </div>
      </div>
    </div>
  );
}
