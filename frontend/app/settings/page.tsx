"use client";

import React, { useState } from "react";
import { Settings, Database, Cpu, Globe, Sliders, Sparkles, Check, Moon, Sun } from "lucide-react";
import { useSettingsStore } from "../../stores/useSettingsStore";

export default function SettingsPage() {
  const {
    apiUrl,
    wsUrl,
    chatModel,
    embedModel,
    vectorDb,
    theme,
    mockMode,
    setApiUrl,
    setWsUrl,
    setChatModel,
    setEmbedModel,
    setVectorDb,
    toggleTheme,
    setMockMode
  } = useSettingsStore();

  const [localApiUrl, setLocalApiUrl] = useState(apiUrl);
  const [localWsUrl, setLocalWsUrl] = useState(wsUrl);
  const [localChatModel, setLocalChatModel] = useState(chatModel);
  const [localEmbedModel, setLocalEmbedModel] = useState(embedModel);
  const [localVectorDb, setLocalVectorDb] = useState(vectorDb);

  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setApiUrl(localApiUrl);
    setWsUrl(localWsUrl);
    setChatModel(localChatModel);
    setEmbedModel(localEmbedModel);
    setVectorDb(localVectorDb);
    
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6 max-w-3xl flex flex-col h-[calc(100vh-4rem)] overflow-y-auto select-none">
      
      {/* Top Header */}
      <div className="border-b border-border pb-4 mb-6 shrink-0">
        <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
          <Settings className="h-4 w-4 text-primary" />
          <span>System Configurations</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Configure model tags, backend server hosts, databases, and general assistant preferences
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* Section 1: Server Endpoints */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-bold text-white flex items-center gap-2 border-b border-border pb-2.5">
            <Globe className="h-4 w-4 text-primary" />
            <span>Connection Hostnames</span>
          </h3>
          
          <div className="grid grid-cols-2 gap-4">
            {/* API URL */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">API Base Endpoint</label>
              <input
                type="text"
                value={localApiUrl}
                onChange={(e) => setLocalApiUrl(e.target.value)}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* WebSocket URL */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">WebSocket URL</label>
              <input
                type="text"
                value={localWsUrl}
                onChange={(e) => setLocalWsUrl(e.target.value)}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        </div>

        {/* Section 2: AI & LLM Models */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-bold text-white flex items-center gap-2 border-b border-border pb-2.5">
            <Cpu className="h-4 w-4 text-primary" />
            <span>Ollama Target Models</span>
          </h3>

          <div className="grid grid-cols-2 gap-4">
            {/* Chat Model tag */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">Chat/Coding LLM Tag</label>
              <input
                type="text"
                value={localChatModel}
                onChange={(e) => setLocalChatModel(e.target.value)}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white outline-none focus:ring-1 focus:ring-primary"
                placeholder="e.g. qwen2.5-coder:7b"
              />
            </div>

            {/* Embedding Model tag */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">Embedding Vector Model Tag</label>
              <input
                type="text"
                value={localEmbedModel}
                onChange={(e) => setLocalEmbedModel(e.target.value)}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white outline-none focus:ring-1 focus:ring-primary"
                placeholder="e.g. nomic-embed-text"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Databases & Preferences */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-bold text-white flex items-center gap-2 border-b border-border pb-2.5">
            <Database className="h-4 w-4 text-primary" />
            <span>Databases & Custom Preferences</span>
          </h3>

          <div className="grid grid-cols-2 gap-4">
            {/* Vector DB selection */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">Vector Store Engine</label>
              <select
                value={localVectorDb}
                onChange={(e) => setLocalVectorDb(e.target.value)}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="qdrant">Qdrant Client</option>
                <option value="chroma">ChromaDB Client</option>
              </select>
            </div>

            {/* Theme selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase">Visual theme</label>
              <button
                type="button"
                onClick={toggleTheme}
                className="bg-[#09090b] border border-border rounded-lg text-xs px-3.5 py-2.5 text-white flex items-center justify-between hover:border-primary transition"
              >
                <span>{theme === "dark" ? "Dark Mode First" : "Light Mode"}</span>
                {theme === "dark" ? <Moon className="h-4 w-4 text-primary" /> : <Sun className="h-4 w-4 text-amber-500" />}
              </button>
            </div>
          </div>

          <div className="h-[1px] bg-border my-2" />

          {/* Sandbox Toggle */}
          <div className="flex items-center justify-between p-3 rounded-lg border border-primary/25 bg-primary/5">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary fill-primary" />
                <span>Sandbox Demo Mode</span>
              </span>
              <span className="text-[10px] text-muted-foreground mt-0.5">
                Toggles mocked responses to inspect styling offline without connecting to local server
              </span>
            </div>
            
            <button
              type="button"
              onClick={() => setMockMode(!mockMode)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition uppercase ${
                mockMode ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-white"
              }`}
            >
              {mockMode ? "ACTIVE (SANDBOX)" : "INACTIVE (LIVE)"}
            </button>
          </div>
        </div>

        {/* Submit Save bar */}
        <div className="flex items-center justify-end gap-3 shrink-0">
          {saved && (
            <span className="text-xs text-emerald-500 font-semibold flex items-center gap-1">
              <Check className="h-4 w-4" />
              <span>Configurations saved successfully!</span>
            </span>
          )}
          <button
            type="submit"
            className="bg-primary hover:bg-primary/95 text-white text-xs font-semibold px-6 py-3 rounded-lg transition shadow-md hover:shadow-primary/20 flex items-center gap-1.5"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Save configurations</span>
          </button>
        </div>

      </form>
    </div>
  );
}
