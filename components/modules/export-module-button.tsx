"use client";

import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExportDialog } from "@/components/export/export-dialog";
import type { Module } from "@/types/module";
import type { TemplateConfig } from "@/types/template";

interface ExportModuleButtonProps {
  module: Module;
  template?: TemplateConfig;
}

export function ExportModuleButton({
  module,
  template,
}: ExportModuleButtonProps) {
  return (
    <ExportDialog
      module={module}
      template={template}
      trigger={
        <Button
          size="icon-sm"
          variant="ghost"
          className="text-muted-foreground hover:text-foreground"
          aria-label="Export modul"
          title="Export modul"
        >
          <FileDown className="size-4" />
        </Button>
      }
    />
  );
}
