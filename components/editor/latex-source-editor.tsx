"use client";

import { useCallback, useRef, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface LatexSourceEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function LatexSourceEditor({
  value,
  onChange,
  className,
}: LatexSourceEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const [lineCount, setLineCount] = useState(1);

  useEffect(() => {
    setLineCount(Math.max(value.split("\n").length, 1));
  }, [value]);

  const syncScroll = useCallback(() => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const ta = e.currentTarget;
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const next = value.slice(0, start) + "  " + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + 2;
        });
      }
    },
    [value, onChange],
  );

  return (
    <div className={cn("flex h-full overflow-hidden rounded-md border bg-[#1e1e2e] font-mono text-sm", className)}>
      <div
        ref={lineNumbersRef}
        className="flex-none select-none overflow-hidden border-r border-white/10 bg-[#181825] px-3 py-3 text-right text-xs leading-[1.625rem] text-[#6c7086]"
        aria-hidden
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll}
        onKeyDown={handleKeyDown}
        spellCheck={false}
        className="flex-1 resize-none bg-transparent px-4 py-3 leading-[1.625rem] text-[#cdd6f4] caret-[#89b4fa] outline-none placeholder:text-[#585b70]"
        placeholder="% Tulis kode LaTeX di sini..."
      />
    </div>
  );
}
