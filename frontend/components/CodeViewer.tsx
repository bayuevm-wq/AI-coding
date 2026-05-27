"use client";

import React from "react";
import Editor from "@monaco-editor/react";
import { Copy, Sparkles, ShieldCheck, Cpu, Code } from "lucide-react";
import { useState } from "react";

interface CodeViewerProps {
  code: string;
  language: string;
  filePath?: string;
  onExplain?: (code: string) => void;
  onRefactor?: (code: string) => void;
  onGenerateTests?: (code: string) => void;
  readOnly?: boolean;
}

export default function CodeViewer({
  code,
  language,
  filePath,
  onExplain,
  onRefactor,
  onGenerateTests,
  readOnly = true,
}: CodeViewerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getMonacoLanguage = (lang: string) => {
    const l = lang.toLowerCase();
    if (l === "js" || l === "jsx") return "javascript";
    if (l === "ts" || l === "tsx") return "typescript";
    if (l === "py") return "python";
    if (l === "rs") return "rust";
    if (l === "go") return "go";
    if (l === "cpp" || l === "hpp" || l === "h" || l === "cc" || l === "c") return "cpp";
    return lang;
  };

  if (!code) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground bg-[#0a0a0c]">
        <Code className="h-10 w-10 text-muted-foreground opacity-30 mb-3 animate-pulse" />
        <span className="text-sm">Select a file to inspect its source code and trigger AI actions</span>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col h-full bg-[#0a0a0c] border border-border rounded-lg overflow-hidden">
      {/* File Action Topbar */}
      <div className="h-10 border-b border-border bg-[#121214] flex items-center justify-between px-4 shrink-0 select-none">
        <span className="text-xs font-semibold text-white font-mono truncate max-w-sm">
          {filePath || "snippet"}
        </span>

        <div className="flex items-center gap-2">
          {/* Action Buttons */}
          {onExplain && (
            <button
              onClick={() => onExplain(code)}
              className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition"
            >
              <Sparkles className="h-3 w-3 text-primary" />
              <span>Explain</span>
            </button>
          )}
          {onRefactor && (
            <button
              onClick={() => onRefactor(code)}
              className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition"
            >
              <Cpu className="h-3 w-3 text-amber-500" />
              <span>Refactor</span>
            </button>
          )}
          {onGenerateTests && (
            <button
              onClick={() => onGenerateTests(code)}
              className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition"
            >
              <ShieldCheck className="h-3 w-3 text-emerald-500" />
              <span>Test</span>
            </button>
          )}

          <div className="h-4 w-[1px] bg-border mx-1" />

          {/* Copy Button */}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition"
          >
            <Copy className="h-3 w-3" />
            <span>{copied ? "Copied!" : "Copy"}</span>
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="flex-1 min-h-0 relative">
        <Editor
          height="100%"
          language={getMonacoLanguage(language)}
          theme="vs-dark"
          value={code}
          options={{
            readOnly,
            minimap: { enabled: true },
            fontSize: 12,
            fontFamily: "Geist Mono, JetBrains Mono, Fira Code, monospace",
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 8 }
          }}
          loading={
            <div className="absolute inset-0 flex items-center justify-center bg-[#0a0a0c] text-muted-foreground text-xs select-none">
              Loading Monaco Editor...
            </div>
          }
        />
      </div>
    </div>
  );
}
