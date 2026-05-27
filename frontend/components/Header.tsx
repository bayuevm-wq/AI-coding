"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Folder, Database, HelpCircle, Activity, Globe, ToggleLeft, ToggleRight, Sparkles, Terminal } from "lucide-react";
import { useProjectStore } from "../stores/useProjectStore";
import { useSettingsStore } from "../stores/useSettingsStore";
import { api } from "../lib/api";

export default function Header() {
  const pathname = usePathname();
  const { projects, currentProject, setCurrentProject, setProjects, indexingJob } = useProjectStore();
  const { mockMode, setMockMode, chatModel } = useSettingsStore();
  const [isBackendOnline, setIsBackendOnline] = useState(false);

  // Parse path to breadcrumbs
  const getBreadcrumbs = () => {
    if (pathname === "/") return "Dashboard";
    const segment = pathname.split("/").pop() || "";
    return segment.charAt(0).toUpperCase() + segment.slice(1);
  };

  // Fetch projects on load
  useEffect(() => {
    async function loadProjects() {
      try {
        const list = await api.getProjects();
        // Convert ProjectStatus[] to Project[]
        const mapped = list.map((p) => ({
          id: p.project_id,
          name: p.name,
          path: p.path,
          created_at: new Date().toISOString(),
          is_active: true
        }));
        setProjects(mapped);
        
        // Select first project as default if none selected
        if (mapped.length > 0 && !currentProject) {
          setCurrentProject(mapped[0]);
        }
        setIsBackendOnline(true);
      } catch (err) {
        console.error("Backend health offline:", err);
        setIsBackendOnline(false);
      }
    }
    loadProjects();
    
    // Periodically poll backend status
    const interval = setInterval(loadProjects, 10000);
    return () => clearInterval(interval);
  }, [setProjects, currentProject, setCurrentProject, mockMode]);

  const handleProjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = parseInt(e.target.value);
    const proj = projects.find((p) => p.id === selectedId);
    if (proj) setCurrentProject(proj);
  };

  return (
    <header className="h-16 border-b border-border bg-[#0e0e11] flex items-center justify-between px-6 z-10 shrink-0 select-none">
      {/* Left side: Breadcrumb and project switcher */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-white tracking-wide">{getBreadcrumbs()}</span>
        </div>
        
        <div className="h-4 w-[1px] bg-border" />

        {/* Project Selector */}
        <div className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-muted-foreground" />
          <select
            value={currentProject?.id || ""}
            onChange={handleProjectChange}
            className="bg-[#18181b] border border-border rounded-md text-xs px-2.5 py-1.5 text-white font-medium focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {projects.length === 0 ? (
              <option value="" disabled>No projects loaded</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))
            )}
          </select>
        </div>

        {/* Show live indexing loader */}
        {indexingJob && indexingJob.status === "running" && (
          <div className="flex items-center gap-3">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            <div className="flex flex-col">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Indexing project...</div>
              <div className="w-24 bg-border h-1 rounded-full overflow-hidden mt-0.5">
                <div 
                  className="bg-primary h-full transition-all duration-300" 
                  style={{ width: `${indexingJob.progress}%` }} 
                />
              </div>
            </div>
            <span className="text-[10px] text-primary font-medium">{indexingJob.progress}%</span>
          </div>
        )}
      </div>

      {/* Right side: Mock mode, status, shortcuts */}
      <div className="flex items-center gap-4">
        {/* Toggle Mock Mode */}
        <button
          onClick={() => setMockMode(!mockMode)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
            mockMode 
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" 
              : "bg-muted border-border text-muted-foreground hover:text-white"
          }`}
          title="Toggles mock datasets if local backend is offline"
        >
          <Sparkles className="h-3.5 w-3.5 fill-current" />
          <span>{mockMode ? "Demo Sandbox: ON" : "Sandbox"}</span>
        </button>

        {/* Connection Status */}
        <div className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 rounded-full ${
            mockMode || isBackendOnline ? "bg-emerald-500 shadow-sm shadow-emerald-500/50" : "bg-amber-500 shadow-sm shadow-amber-500/50"
          }`} />
          <span className="text-[11px] font-medium text-muted-foreground">
            {mockMode ? "Sandbox mode" : isBackendOnline ? "Backend Connected" : "Local Backend Offline"}
          </span>
        </div>

        <div className="h-4 w-[1px] bg-border" />

        {/* Active Model Indicator */}
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#18181b] border border-border">
          <Database className="h-3.5 w-3.5 text-primary" />
          <span className="text-[10px] font-semibold text-white tracking-tight">{chatModel}</span>
        </div>

        {/* Keybinding Info */}
        <div className="hidden lg:flex items-center gap-1 text-[10px] font-semibold text-muted-foreground border border-border px-2 py-1 rounded bg-[#121214]">
          <span>Ctrl + K</span>
        </div>
      </div>
    </header>
  );
}
