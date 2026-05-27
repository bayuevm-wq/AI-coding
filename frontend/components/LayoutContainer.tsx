"use client";

import React, { useState, useEffect } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import CommandPalette from "./CommandPalette";
import { useWebSocket } from "../hooks/useWebSocket";
import { useAuthStore } from "../stores/useAuthStore";

interface LayoutContainerProps {
  children: React.ReactNode;
}

export default function LayoutContainer({ children }: LayoutContainerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { initializeAuth } = useAuthStore();

  // Initialize background WS progress observer
  useWebSocket();

  // Restore authentication state from localStorage on load
  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  // Bind Ctrl+K / Cmd+K to toggle Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#09090b] text-foreground">
      {/* Sidebar Navigation */}
      <Sidebar />

      {/* Main Panel Viewport */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
        <Header />

        {/* Scrollable Page Content Container */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-[#09090b]">
          {children}
        </main>
      </div>

      {/* Spotlight Command Palette Dialog Overlay */}
      <CommandPalette isOpen={isOpen} setIsOpen={setIsOpen} />
    </div>
  );
}
