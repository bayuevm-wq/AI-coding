"use client";

import React, { useState } from "react";
import { BookOpen, Sparkles, Copy, FileText, Code, Check } from "lucide-react";
import { api } from "../../lib/api";

export default function DocsPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [format, setFormat] = useState("markdown");
  const [docResult, setDocResult] = useState("");
  const [copied, setCopied] = useState(false);

  const handleGenerateDocs = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setDocResult("");
    try {
      const res = await api.generateDocs(code, format);
      setDocResult(res.documentation);
    } catch (err) {
      console.error("Documentation generation failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!docResult) return;
    navigator.clipboard.writeText(docResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!docResult) return;
    const blob = new Blob([docResult], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `API_Documentation.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
      
      {/* Page Title Header */}
      <div className="border-b border-border pb-4 mb-6 shrink-0 select-none">
        <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          <span>Documentation Generator</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Automatically generate README summaries, inline comments, or structural API guides for your code snippets
        </p>
      </div>

      {/* Split Window Workspace */}
      <div className="flex-1 flex gap-6 min-h-0">
        
        {/* Left Side: Code Input & Format Settings */}
        <div className="w-1/2 flex flex-col gap-4 min-h-0">
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col flex-grow min-h-0">
            <label className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5 select-none">
              <Code className="h-4 w-4 text-primary" />
              <span>Input source code snippet</span>
            </label>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={`Paste classes, models, or module files here...\nExample:\n\nclass ConfigParser:\n    def load_env(self, path: str):\n        return os.environ.get(path)`}
              className="flex-1 bg-[#09090b] border border-border rounded-lg p-3 text-xs text-white font-mono placeholder-muted-foreground outline-none resize-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Config Settings Row */}
          <div className="bg-card border border-border rounded-xl p-4 shrink-0 select-none">
            <div className="flex items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold text-muted-foreground">Output Format</span>
                <div className="flex gap-2">
                  {["markdown", "docstrings", "json"].map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => setFormat(fmt)}
                      className={`text-[10px] font-bold uppercase px-3 py-1.5 rounded-lg border transition ${
                        format === fmt 
                          ? "bg-primary text-white border-primary" 
                          : "bg-muted border-border text-muted-foreground hover:text-white"
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerateDocs}
                disabled={loading || !code.trim()}
                className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-6 py-2.5 rounded-lg transition shadow-md hover:shadow-primary/20 flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 fill-current" />
                <span>{loading ? "Generating..." : "Generate Docs"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Markdown Generated Output Preview */}
        <div className="w-1/2 bg-card border border-border rounded-xl p-4 flex flex-col min-h-0 select-none">
          <div className="flex items-center justify-between border-b border-border pb-3 mb-4 shrink-0">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-primary" />
              <span>Generated Documentation Preview</span>
            </div>
            
            {docResult && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition border border-border"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-white px-2 py-1 rounded hover:bg-muted transition border border-border bg-[#09090b]"
                >
                  <span>Download .md</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 relative">
            {docResult ? (
              <div className="h-full overflow-y-auto bg-[#09090b] border border-border rounded-lg p-5 font-sans leading-relaxed text-xs text-white">
                {/* Simulated Markdown output rendering */}
                <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-zinc-300">
                  {docResult}
                </pre>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs">
                <BookOpen className="h-10 w-10 text-muted-foreground opacity-20 mb-3 animate-pulse" />
                <span>Submit a code block to preview generated documentation</span>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
