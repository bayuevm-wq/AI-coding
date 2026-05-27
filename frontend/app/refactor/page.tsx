"use client";

import React, { useState } from "react";
import { AlertTriangle, Sparkles, Cpu, CheckCircle, Code, ListFilter, BarChart3, HelpCircle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { api } from "../../lib/api";
import { RefactorIssue } from "../../types";

export default function RefactorPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [issues, setIssues] = useState<RefactorIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<RefactorIssue | null>(null);
  const [activeTab, setActiveTab] = useState<"analyze" | "metrics">("analyze");

  // Mock charts data for code metrics
  const complexityData = [
    { name: "app/main.py", complexity: 12 },
    { name: "app/api/projects.py", complexity: 32 },
    { name: "app/services/project_service.py", complexity: 54 },
    { name: "app/indexing/engine.py", complexity: 41 },
    { name: "app/parsers/python.py", complexity: 28 },
    { name: "app/embeddings/pipeline.py", complexity: 22 },
  ];

  const handleAnalyze = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setSelectedIssue(null);
    setIssues([]);
    try {
      const res = await api.refactorCode(code);
      setIssues(res.issues);
      if (res.issues.length > 0) {
        setSelectedIssue(res.issues[0]);
      }
    } catch (err) {
      console.error("Refactor query failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (sev: string) => {
    const s = sev.toLowerCase();
    if (s === "high") return "bg-red-500/10 text-red-400 border-red-500/25";
    if (s === "medium") return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    return "bg-zinc-500/10 text-zinc-400 border-zinc-500/25";
  };

  return (
    <div className="p-6 flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
      
      {/* Top Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-border pb-4 mb-6 shrink-0 select-none">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab("analyze")}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition ${
              activeTab === "analyze" ? "bg-primary text-white" : "text-muted-foreground hover:text-white"
            }`}
          >
            <Cpu className="h-4 w-4" />
            <span>Refactor Assistant</span>
          </button>
          <button
            onClick={() => setActiveTab("metrics")}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition ${
              activeTab === "metrics" ? "bg-primary text-white" : "text-muted-foreground hover:text-white"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Codebase Diagnostics</span>
          </button>
        </div>
      </div>

      {activeTab === "analyze" ? (
        // Main Workspace Split
        <div className="flex-1 flex gap-6 min-h-0">
          
          {/* Left panel: Code input & suggestion list */}
          <div className="w-1/2 flex flex-col gap-4 min-h-0">
            {/* Code Input Card */}
            <div className="bg-card border border-border rounded-xl p-4 flex flex-col h-1/2 shrink-0">
              <label className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5 select-none">
                <Code className="h-4 w-4 text-primary" />
                <span>Paste code snippet to analyze</span>
              </label>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={`Paste your code segment here...\nExample:\n\nfunction check(order) {\n  if(order) {\n    if(order.status == 'pending') {\n       return true;\n    }\n  }\n}`}
                className="flex-1 bg-[#09090b] border border-border rounded-lg p-3 text-xs text-white font-mono placeholder-muted-foreground outline-none resize-none focus:ring-1 focus:ring-primary"
              />
              <button
                onClick={handleAnalyze}
                disabled={loading || !code.trim()}
                className="mt-3 bg-primary hover:bg-primary/90 text-white font-semibold py-2 rounded-lg text-xs transition flex items-center justify-center gap-1.5 select-none"
              >
                <Sparkles className="h-3.5 w-3.5 fill-current" />
                <span>{loading ? "Analyzing..." : "Analyze Code Quality"}</span>
              </button>
            </div>

            {/* Suggestions list */}
            <div className="bg-card border border-border rounded-xl p-4 flex flex-col h-1/2 min-h-0">
              <h3 className="text-xs font-semibold text-white mb-3 flex items-center gap-1.5 select-none">
                <ListFilter className="h-4 w-4 text-primary" />
                <span>Identified Issues ({issues.length})</span>
              </h3>
              
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {issues.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs select-none">
                    <CheckCircle className="h-8 w-8 text-muted-foreground opacity-20 mb-2" />
                    <span>No audits loaded. Paste code and submit.</span>
                  </div>
                ) : (
                  issues.map((iss, index) => (
                    <div
                      key={index}
                      onClick={() => setSelectedIssue(iss)}
                      className={`p-3 rounded-lg border cursor-pointer transition select-none ${
                        selectedIssue === iss 
                          ? "bg-primary/10 border-primary" 
                          : "bg-muted/40 border-border hover:border-muted-foreground"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-xs font-bold text-white leading-normal pr-4">
                          {iss.issue}
                        </div>
                        <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded border shrink-0 ${getSeverityColor(iss.severity)}`}>
                          {iss.severity}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground line-clamp-1 mt-1">{iss.recommendation}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right panel: Detailed comparison diff viewer */}
          <div className="w-1/2 bg-card border border-border rounded-xl p-4 flex flex-col min-h-0 select-none">
            <h3 className="text-xs font-semibold text-white mb-3 flex items-center gap-1.5 shrink-0">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <span>Diagnostic Refactor View</span>
            </h3>

            {selectedIssue ? (
              <div className="flex-1 flex flex-col min-h-0 gap-4">
                {/* Description info */}
                <div className="p-3.5 rounded-lg border border-border bg-[#09090b]">
                  <div className="flex items-center gap-2">
                    <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded border ${getSeverityColor(selectedIssue.severity)}`}>
                      {selectedIssue.severity}
                    </span>
                    <span className="text-xs font-bold text-white">{selectedIssue.issue}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-2 leading-relaxed">
                    <strong>Recommendation:</strong> {selectedIssue.recommendation}
                  </div>
                </div>

                {/* Diff Viewer Panel */}
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1">
                    Suggested replacement implementation
                  </div>
                  {selectedIssue.refactored_code ? (
                    <pre className="flex-1 bg-[#09090b] border border-border rounded-lg p-3 text-[11px] text-emerald-400 font-mono overflow-auto leading-relaxed">
                      {selectedIssue.refactored_code}
                    </pre>
                  ) : (
                    <div className="flex-1 bg-[#09090b] border border-border rounded-lg flex items-center justify-center text-xs text-muted-foreground">
                      No refactored code block supplied.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground text-xs">
                <Code className="h-10 w-10 text-muted-foreground opacity-20 mb-3 animate-pulse" />
                <span>Select an issue from the list to display details and code diff replacements</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        // Metrics & Heatmap Visualizations
        <div className="flex-1 flex flex-col gap-6 min-h-0">
          <div className="grid grid-cols-3 gap-6 shrink-0 select-none">
            {/* Widget 1 */}
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Average Cyclomatic Complexity</div>
              <div className="text-2xl font-bold text-white mt-1">31.5</div>
              <div className="text-[10px] text-amber-500 font-medium mt-0.5">⚠️ Medium overall risk profile</div>
            </div>
            
            {/* Widget 2 */}
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Duplicated Code Percentage</div>
              <div className="text-2xl font-bold text-white mt-1">4.2%</div>
              <div className="text-[10px] text-emerald-500 font-medium mt-0.5">✅ Healthy duplication index</div>
            </div>

            {/* Widget 3 */}
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">SOLID Compliance Rating</div>
              <div className="text-2xl font-bold text-white mt-1">84%</div>
              <div className="text-[10px] text-primary font-medium mt-0.5">✦ Highly compliant interface abstraction</div>
            </div>
          </div>

          {/* Complexity Chart Card */}
          <div className="flex-1 bg-card border border-border rounded-xl p-6 flex flex-col min-h-0">
            <h3 className="text-xs font-semibold text-white mb-4 flex items-center gap-1.5 shrink-0 select-none">
              <BarChart3 className="h-4 w-4 text-primary" />
              <span>Cyclomatic Complexity by File</span>
            </h3>

            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={complexityData} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
                  <XAxis 
                    dataKey="name" 
                    tick={{ fill: "#71717a", fontSize: 10 }}
                    stroke="#27272a"
                  />
                  <YAxis 
                    tick={{ fill: "#71717a", fontSize: 10 }}
                    stroke="#27272a"
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", borderRadius: "8px" }}
                    labelStyle={{ color: "#ffffff", fontSize: "11px", fontWeight: "bold" }}
                    itemStyle={{ color: "#a78bfa", fontSize: "11px" }}
                  />
                  <Bar dataKey="complexity" fill="#7c3aed" radius={[4, 4, 0, 0]}>
                    {complexityData.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={entry.complexity > 40 ? "#f59e0b" : "#7c3aed"} 
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
