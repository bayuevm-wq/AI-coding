"use client";

import React, { useState } from "react";
import { ShieldCheck, Sparkles, Copy, FileCode, Code, Check } from "lucide-react";
import { api } from "../../lib/api";

export default function TestsPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [copied, setCopied] = useState(false);

  const handleGenerateTests = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setTestResult("");
    try {
      const res = await api.generateTests(code);
      setTestResult(res.test_cases);
    } catch (err) {
      console.error("Test generation failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!testResult) return;
    navigator.clipboard.writeText(testResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!testResult) return;
    const blob = new Blob([testResult], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `test_generated.py`;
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
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span>Unit Test Generator</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Generate robust, ready-to-run unit tests utilizing pytest and mocking strategies for your python methods
        </p>
      </div>

      {/* Split Window Workspace */}
      <div className="flex-1 flex gap-6 min-h-0">
        
        {/* Left Side: Code Input Area */}
        <div className="w-1/2 flex flex-col gap-4 min-h-0">
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col flex-grow min-h-0">
            <label className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5 select-none">
              <Code className="h-4 w-4 text-primary" />
              <span>Input function or method to test</span>
            </label>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={`Paste your function or logic block here...\nExample:\n\ndef authenticate_user(db, username, password):\n    user = db.query(User).filter_by(username=username).first()\n    if user and user.verify_password(password):\n        return user\n    return None`}
              className="flex-1 bg-[#09090b] border border-border rounded-lg p-3 text-xs text-white font-mono placeholder-muted-foreground outline-none resize-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Action Row */}
          <div className="bg-card border border-border rounded-xl p-4 shrink-0 select-none flex justify-end">
            <button
              onClick={handleGenerateTests}
              disabled={loading || !code.trim()}
              className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-6 py-2.5 rounded-lg transition shadow-md hover:shadow-primary/20 flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 fill-current" />
              <span>{loading ? "Writing tests..." : "Generate Pytest Cases"}</span>
            </button>
          </div>
        </div>

        {/* Right Side: Code Preview Output */}
        <div className="w-1/2 bg-card border border-border rounded-xl p-4 flex flex-col min-h-0 select-none">
          <div className="flex items-center justify-between border-b border-border pb-3 mb-4 shrink-0">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <FileCode className="h-4 w-4 text-primary" />
              <span>Generated Pytest Suite Preview</span>
            </div>
            
            {testResult && (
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
                  <span>Export test_*.py</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 relative">
            {testResult ? (
              <div className="h-full overflow-y-auto bg-[#09090b] border border-border rounded-lg p-5 font-mono text-[11px] leading-relaxed text-emerald-400">
                <pre className="whitespace-pre-wrap">{testResult}</pre>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs">
                <ShieldCheck className="h-10 w-10 text-muted-foreground opacity-20 mb-3 animate-pulse" />
                <span>Submit a target function to generate unit test assertions</span>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
