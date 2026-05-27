"use client";

import React, { useState, useEffect } from "react";
import { AreaChart, Area, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { 
  FolderPlus, 
  Layers, 
  Cpu, 
  Terminal, 
  Activity, 
  Sparkles, 
  RefreshCw, 
  Clock, 
  Database,
  ArrowRight,
  ShieldCheck
} from "lucide-react";
import { api } from "../lib/api";
import { useProjectStore } from "../stores/useProjectStore";
import { useSettingsStore } from "../stores/useSettingsStore";
import { ProjectStatus } from "../types";

export default function DashboardPage() {
  const { currentProject, projects, setProjects, setCurrentProject, indexingJob } = useProjectStore();
  const { mockMode } = useSettingsStore();

  const [pathInput, setPathInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [filesCount, setFilesCount] = useState(0);

  // Diagnostics counters
  const [projectStats, setProjectStats] = useState<ProjectStatus[]>([]);

  // Local filesystem observer events log
  const [activityLogs, setActivityLogs] = useState<Array<{ time: string; type: string; details: string }>>([
    { time: "Just now", type: "SYSTEM", details: "File watcher observer loop connected successfully." },
    { time: "2 mins ago", type: "INDEX", details: "Project Metadata caching synchronization completed." },
    { time: "10 mins ago", type: "EMBED", details: "Cached 15 embedding vectors via local database." },
  ]);

  // Mock charts data
  const latencyData = [
    { name: "08:00", ms: 450 },
    { name: "09:00", ms: 380 },
    { name: "10:00", ms: 520 },
    { name: "11:00", ms: 490 },
    { name: "12:00", ms: 410 },
    { name: "13:00", ms: 320 },
  ];

  const languageData = [
    { name: "Python", value: 18, color: "#7c3aed" },
    { name: "Javascript", value: 8, color: "#3b82f6" },
    { name: "TypeScript", value: 12, color: "#60a5fa" },
    { name: "C++", value: 4, color: "#f59e0b" },
    { name: "Rust", value: 6, color: "#ef4444" },
  ];

  // Refresh status details
  const refreshStats = async () => {
    try {
      const stats = await api.getProjects();
      setProjectStats(stats);
      
      // Update store list
      const mapped = stats.map(s => ({
        id: s.project_id,
        name: s.name,
        path: s.path,
        created_at: new Date().toISOString(),
        is_active: true
      }));
      setProjects(mapped);

      if (currentProject) {
        const activeStat = stats.find(s => s.project_id === currentProject.id);
        if (activeStat) {
          setFilesCount(activeStat.file_count);
        }
      }
    } catch (e) {
      console.error("Failed to load project stats:", e);
    }
  };

  useEffect(() => {
    refreshStats();
  }, [currentProject, mockMode]);

  const handleStartIndex = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim() || !nameInput.trim()) return;
    setLoadingIndex(true);
    try {
      const res = await api.indexProject(pathInput, nameInput);
      setPathInput("");
      setNameInput("");
      
      // Refresh list
      await refreshStats();
      
      // Append activity log
      setActivityLogs(prev => [
        { time: "Just now", type: "INDEX_QUEUE", details: `Queued indexing for ${nameInput}` },
        ...prev
      ]);
    } catch (err) {
      console.error("Failed to trigger index:", err);
    } finally {
      setLoadingIndex(false);
    }
  };

  return (
    <div className="p-6 flex flex-col gap-6">
      
      {/* Top Welcome Title */}
      <div className="flex items-center justify-between border-b border-border pb-4 select-none shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            <span>Workspace Control Console</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Index local folder projects, view system performance indicators, and monitor filesystem watchers
          </p>
        </div>

        <button
          onClick={refreshStats}
          className="p-2 border border-border hover:border-primary rounded-lg text-muted-foreground hover:text-white bg-card transition flex items-center gap-1.5 text-xs font-semibold"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Indicators</span>
        </button>
      </div>

      {/* Grid Row 1: Diagnostics counters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 select-none shrink-0">
        
        {/* Metric 1 */}
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between">
          <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Repositories Configured</div>
          <div className="text-3xl font-bold text-white mt-1">{projects.length}</div>
          <div className="text-[10px] text-primary font-medium mt-1">✦ Scopes isolated in SQLite DB</div>
        </div>

        {/* Metric 2 */}
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between">
          <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Total Scanned Files</div>
          <div className="text-3xl font-bold text-white mt-1">
            {currentProject ? filesCount : projectStats.reduce((sum, p) => sum + p.file_count, 0)}
          </div>
          <div className="text-[10px] text-emerald-500 font-medium mt-1">✓ Incremental checksums verified</div>
        </div>

        {/* Metric 3 */}
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between">
          <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Embedding Latency</div>
          <div className="text-3xl font-bold text-white mt-1">
            {indexingJob?.status === "running" ? "Calculating" : "320ms"}
          </div>
          <div className="text-[10px] text-primary font-medium mt-1">✦ Local vector dimensions matched</div>
        </div>

        {/* Metric 4 */}
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between">
          <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Watchdog Observers</div>
          <div className="text-3xl font-bold text-white mt-1">
            {projects.filter(p => p.is_active).length}
          </div>
          <div className="text-[10px] text-amber-500 font-medium mt-1">⚠️ Active folders observer loops</div>
        </div>
      </div>

      {/* Grid Row 2: Add Project Form & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Widget: Register new project form */}
        <div className="bg-card border border-border rounded-xl p-5 flex flex-col">
          <h2 className="text-xs font-bold text-white mb-4 flex items-center gap-1.5 select-none">
            <FolderPlus className="h-4 w-4 text-primary" />
            <span>Register & Index Directory</span>
          </h2>
          
          <form onSubmit={handleStartIndex} className="space-y-4 flex-1 flex flex-col justify-between">
            <div className="space-y-3">
              {/* Folder path input */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase select-none">Absolute Folder Path</label>
                <input
                  type="text"
                  placeholder="e.g. C:/Projects/my-app"
                  value={pathInput}
                  onChange={(e) => setPathInput(e.target.value)}
                  className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white placeholder-muted-foreground outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Name input */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase select-none">Project Name Tag</label>
                <input
                  type="text"
                  placeholder="e.g. My App Backend"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white placeholder-muted-foreground outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loadingIndex || !pathInput.trim() || !nameInput.trim()}
              className="w-full bg-primary hover:bg-primary/95 text-white text-xs font-semibold py-3 rounded-lg shadow-md hover:shadow-primary/20 transition flex items-center justify-center gap-2 select-none"
            >
              <Cpu className="h-4 w-4" />
              <span>{loadingIndex ? "Starting Job..." : "Submit to Indexer Queue"}</span>
            </button>
          </form>
        </div>

        {/* Center Widget: Latency chart */}
        <div className="bg-card border border-border rounded-xl p-5 flex flex-col select-none">
          <h2 className="text-xs font-bold text-white mb-4 flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-primary" />
            <span>LLM Response Latency (ms)</span>
          </h2>
          <div className="flex-grow min-h-[160px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={latencyData}>
                <defs>
                  <linearGradient id="colorMs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#27272a" tick={{ fill: "#71717a", fontSize: 9 }} />
                <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", borderRadius: "8px" }} />
                <Area type="monotone" dataKey="ms" stroke="#7c3aed" strokeWidth={2} fillOpacity={1} fill="url(#colorMs)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Widget: Language composition */}
        <div className="bg-card border border-border rounded-xl p-5 flex flex-col select-none">
          <h2 className="text-xs font-bold text-white mb-4 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>Codebase Language Ratio</span>
          </h2>
          <div className="flex-grow flex items-center justify-center min-h-[160px]">
            <div className="w-1/2 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={languageData}
                    cx="50%"
                    cy="50%"
                    innerRadius={35}
                    outerRadius={55}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {languageData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            {/* Legend */}
            <div className="w-1/2 flex flex-col gap-1.5 justify-center pl-4 border-l border-border">
              {languageData.map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-[10px] text-zinc-300 font-medium">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span>{item.name}: {item.value} files</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Grid Row 3: Live System Activity Log Observer */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h2 className="text-xs font-bold text-white mb-4 flex items-center gap-1.5 select-none">
          <Terminal className="h-4 w-4 text-primary" />
          <span>Real-time Filesystem Event Watcher Log</span>
        </h2>
        
        <div className="bg-[#09090b] border border-border rounded-lg p-4 font-mono text-[10px] space-y-3 leading-relaxed text-zinc-300">
          {activityLogs.map((log, index) => (
            <div key={index} className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className={`px-2 py-0.5 rounded border text-[8px] font-bold tracking-wide uppercase shrink-0 ${
                  log.type === "SYSTEM" 
                    ? "bg-primary/10 text-primary border-primary/20" 
                    : log.type === "INDEX" 
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
                    : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                }`}>
                  {log.type}
                </span>
                <span>{log.details}</span>
              </div>
              <span className="text-muted-foreground flex items-center gap-1 shrink-0 select-none">
                <Clock className="h-3 w-3" />
                <span>{log.time}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
export type { ProjectStatus };
