"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { common, createLowlight } from "lowlight";
import { useEffect } from "react";
import { LatexExtension } from "./latex-extension";
import { EditorToolbar } from "./editor-toolbar";
import { cn } from "@/lib/utils";

const lowlight = createLowlight(common);

interface SectionEditorProps {
  initialHTML: string;
  placeholder?: string;
  onChange: (html: string) => void;
  className?: string;
  contentClassName?: string;
}

export function SectionEditor({
  initialHTML,
  placeholder = "Tulis konten section di sini...",
  onChange,
  className,
  contentClassName,
}: SectionEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
      Placeholder.configure({ placeholder }),
      Image.configure({
        inline: false,
        allowBase64: true,
        resize: {
          enabled: true,
          directions: [
            "right",
            "left",
            "bottom",
            "top-left",
            "top-right",
            "bottom-left",
            "bottom-right",
          ],
          minWidth: 50,
          minHeight: 50,
          alwaysPreserveAspectRatio: true,
        },
      }),
      CodeBlockLowlight.configure({ lowlight }),
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      LatexExtension,
    ],
    content: initialHTML,
    editorProps: {
      attributes: {
        class:
          "max-w-none min-h-[200px] px-4 py-3 focus:outline-none",
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });

  useEffect(() => {
    if (editor && initialHTML !== editor.getHTML()) {
      editor.commands.setContent(initialHTML, { emitUpdate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHTML]);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <EditorToolbar editor={editor} />
      <div
        className={cn(
          "rounded-md border bg-background overflow-y-auto scrollbar-hidden max-h-[50vh]",
          contentClassName,
        )}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
