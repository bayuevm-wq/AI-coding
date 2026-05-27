"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  MessageSquare, 
  FolderOpen, 
  Search, 
  ShieldCheck, 
  BookOpen, 
  Cpu, 
  Settings, 
  ChevronLeft, 
  ChevronRight,
  LogOut,
  User,
  Zap
} from "lucide-react";
import { cn } from "../lib/utils";
import { useAuthStore } from "../stores/useAuthStore";
import { useProjectStore } from "../stores/useProjectStore";

interface SidebarProps {
  className?: string;
}

export default function Sidebar({ className }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const pathname = usePathname();
  const { username, isAuthenticated, logout } = useAuthStore();
  const { currentProject } = useProjectStore();

  const navItems = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Explorer Workspace", href: "/explorer", icon: FolderOpen },
    { name: "AI Chat Assistant", href: "/chat", icon: MessageSquare },
    { name: "Semantic Search", href: "/search", icon: Search },
    { name: "Diagnostics & Refactor", href: "/refactor", icon: Cpu },
    { name: "Doc Generator", href: "/docs", icon: BookOpen },
    { name: "Unit Test Generator", href: "/tests", icon: ShieldCheck },
    { name: "Settings", href: "/settings", icon: Settings },
  ];

  return (
    <div
      className={cn(
        "h-screen flex flex-col justify-between border-r border-border bg-[#0a0a0c] transition-all duration-300 relative z-20",
        isCollapsed ? "w-16" : "w-64",
        className
      )}
    >
      {/* Top Banner and Toggle */}
      <div>
        <div className="h-16 flex items-center justify-between px-4 border-b border-border">
          {!isCollapsed && (
            <Link href="/" className="flex items-center gap-2 font-semibold text-lg text-white">
              <Zap className="h-5 w-5 text-primary fill-primary animate-pulse" />
              <span>Antigravity</span>
              <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">Local</span>
            </Link>
          )}
          {isCollapsed && (
            <Link href="/" className="mx-auto">
              <Zap className="h-6 w-6 text-primary fill-primary" />
            </Link>
          )}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="absolute -right-3 top-5 p-1 rounded-full border border-border bg-[#121214] hover:bg-[#18181b] text-muted-foreground hover:text-white transition"
          >
            {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex flex-col gap-1 p-3">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all group relative",
                  isActive 
                    ? "bg-primary text-white shadow-md shadow-primary/20" 
                    : "text-muted-foreground hover:text-white hover:bg-muted"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-white" : "group-hover:text-white")} />
                {!isCollapsed && <span className="truncate">{item.name}</span>}
                {isCollapsed && (
                  <div className="absolute left-14 bg-[#18181b] border border-border text-xs px-2.5 py-1.5 rounded-md opacity-0 group-hover:opacity-100 pointer-events-none transition-all delay-100 whitespace-nowrap shadow-lg">
                    {item.name}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Section / Project Context */}
      <div className="p-3 border-t border-border bg-[#08080a]">
        {/* Active Project Info */}
        {!isCollapsed && currentProject && (
          <div className="mb-4 p-2.5 rounded bg-muted/30 border border-border">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Active Repository</div>
            <div className="text-xs font-medium text-white truncate mt-0.5">{currentProject.name}</div>
            <div className="text-[10px] text-muted-foreground truncate">{currentProject.path}</div>
          </div>
        )}

        {/* Session details */}
        {isAuthenticated ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="h-7 w-7 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center shrink-0">
                <User className="h-3.5 w-3.5 text-primary" />
              </div>
              {!isCollapsed && (
                <div className="flex flex-col truncate">
                  <span className="text-xs font-semibold text-white truncate">{username}</span>
                  <span className="text-[10px] text-muted-foreground uppercase">Dev Session</span>
                </div>
              )}
            </div>
            {!isCollapsed && (
              <button
                onClick={logout}
                className="p-1.5 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
                title="Log Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          <Link
            href="/login"
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-muted-foreground hover:text-white hover:bg-muted transition",
              isCollapsed && "justify-center"
            )}
          >
            <User className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Log In</span>}
          </Link>
        )}
      </div>
    </div>
  );
}
