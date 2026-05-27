"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, FolderOpen, MessageSquare, Cpu, BookOpen, ShieldCheck, Settings, Sparkles, Terminal } from "lucide-react";
import { useSettingsStore } from "../stores/useSettingsStore";
import { useAuthStore } from "../stores/useAuthStore";
import { cn } from "../lib/utils";

interface CommandPaletteProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export default function CommandPalette({ isOpen, setIsOpen }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  
  const { mockMode, setMockMode } = useSettingsStore();
  const { isAuthenticated, logout } = useAuthStore();

  const commands = [
    { name: "Explore project files", desc: "Open the file explorer workspace", icon: FolderOpen, action: () => router.push("/explorer") },
    { name: "Ask AI a question", desc: "Open the streaming assistant chat panel", icon: MessageSquare, action: () => router.push("/chat") },
    { name: "Run refactor diagnosis", desc: "Analyze code smells and complexity", icon: Cpu, action: () => router.push("/refactor") },
    { name: "Generate codebase documentation", desc: "Create markdown READMEs and API summaries", icon: BookOpen, action: () => router.push("/docs") },
    { name: "Generate unit tests", desc: "Write pytest cases for function blocks", icon: ShieldCheck, action: () => router.push("/tests") },
    { name: "Search code semantically", desc: "Search repository using vector embeddings", icon: Search, action: () => router.push("/search") },
    { name: "Toggle Sandbox Demo mode", desc: `Currently: ${mockMode ? "ON" : "OFF"}`, icon: Sparkles, action: () => setMockMode(!mockMode) },
    { name: "Open application settings", desc: "Configure model endpoints and vector stores", icon: Settings, action: () => router.push("/settings") },
  ];

  // Filter commands by query
  const filteredCommands = commands.filter((c) =>
    c.name.toLowerCase().includes(query.toLowerCase()) ||
    c.desc.toLowerCase().includes(query.toLowerCase())
  );

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          filteredCommands[selectedIndex].action();
          setIsOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, setIsOpen]);

  // Auto-scroll selected command into view
  useEffect(() => {
    if (!listRef.current) return;
    const selectedEl = listRef.current.children[selectedIndex] as HTMLElement;
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/60 backdrop-blur-xs">
      <div 
        className="w-full max-w-xl bg-[#121214] border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[450px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search actions..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            className="flex-1 bg-transparent border-none text-sm text-white placeholder-muted-foreground outline-none"
          />
          <span className="text-[10px] font-semibold text-muted-foreground border border-border px-1.5 py-0.5 rounded bg-[#18181b]">
            ESC
          </span>
        </div>

        {/* Commands List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 max-h-[300px]">
          {filteredCommands.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
              <Terminal className="h-6 w-6 text-muted-foreground opacity-50" />
              <span>No commands or pages match your search</span>
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = cmd.icon;

              return (
                <div
                  key={cmd.name}
                  onClick={() => {
                    cmd.action();
                    setIsOpen(false);
                  }}
                  className={cn(
                    "flex items-center gap-3.5 px-3 py-3 rounded-lg cursor-pointer transition select-none",
                    isSelected 
                      ? "bg-primary text-white" 
                      : "hover:bg-muted text-muted-foreground hover:text-white"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", isSelected ? "text-white" : "text-primary")} />
                  <div className="flex-1 min-w-0">
                    <div className={cn("text-xs font-semibold", isSelected ? "text-white" : "text-white")}>
                      {cmd.name}
                    </div>
                    <div className={cn("text-[10px] truncate", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {cmd.desc}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="text-[10px] font-semibold bg-white/20 px-2 py-0.5 rounded text-white">
                      Enter
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 border-t border-border bg-[#0a0a0c] flex items-center justify-between text-[10px] font-semibold text-muted-foreground select-none">
          <div className="flex items-center gap-4">
            <span>↑↓ to navigate</span>
            <span>Enter to select</span>
          </div>
          <span>Antigravity Control Center</span>
        </div>
      </div>
    </div>
  );
}
