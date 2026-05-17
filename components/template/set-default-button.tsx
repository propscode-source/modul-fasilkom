"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SetDefaultButtonProps {
  templateId: string;
  isDefault: boolean;
}

export function SetDefaultButton({ templateId, isDefault }: SetDefaultButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSetDefault() {
    setLoading(true);
    try {
      const res = await fetch(`/api/templates/${templateId}/set-default`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed");
      toast.success("Template aktif berhasil diubah");
      router.refresh();
    } catch {
      toast.error("Gagal mengatur template aktif");
    } finally {
      setLoading(false);
    }
  }

  if (isDefault) {
    return (
      <Button size="sm" variant="secondary" disabled className="pointer-events-none">
        <Check className="mr-1.5 size-3.5" />
        Aktif
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={handleSetDefault}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
      ) : null}
      Set Aktif
    </Button>
  );
}
