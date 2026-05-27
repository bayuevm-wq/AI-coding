"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ToggleLeft, ToggleRight, Sparkles, Code, FileText, ChevronRight, CornerDownLeft } from "lucide-react";
import { api, SearchResult } from "../../lib/api";
import { useProjectStore } from "../../stores/useProjectStore";

export default function SearchPage() {
  const router = useRouter();
  const { currentProject } = useProjectStore();
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"semantic" | "hybrid">("hybrid");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim() || !currentProject) return;

    setLoading(true);
    setSearched(true);
    try {
      let res: SearchResult[] = [];
      if (searchMode === "semantic") {
        res = await api.searchSemantic(currentProject.id, query, 5);
      } else {
        res = await api.searchHybrid(currentProject.id, query, 5);
      }
      setResults(res);
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleResultClick = (filePath: string) => {
    // Navigate to explorer with target file parameter
    router.push(`/explorer?file=${encodeURIComponent(filePath)}`);
  };

  return (
    <div className="p-6 flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
      
      {/* Top Banner */}
      <div className="border-b border-border pb-4 mb-6 shrink-0 select-none">
        <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
          <Search className="h-4 w-4 text-primary" />
          <span>Semantic Code Search</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Perform vector-based semantic lookup or metadata hybrid search on active repository indexes
        </p>
      </div>

      {/* Query Bar Container */}
      <div className="bg-card border border-border rounded-xl p-4 shrink-0 mb-6 select-none">
        <form onSubmit={handleSearch} className="flex gap-4">
          
          {/* Main search bar */}
          <div className="flex-1 bg-[#09090b] border border-border rounded-lg px-3.5 py-2.5 flex items-center gap-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              placeholder="Search functions, decorators, DB connections (e.g. 'JWT verification logic')"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 bg-transparent border-none text-xs text-white placeholder-muted-foreground outline-none"
            />
            <button 
              type="submit"
              className="text-[10px] font-semibold text-muted-foreground border border-border px-1.5 py-0.5 rounded bg-[#18181b] flex items-center gap-1 hover:text-white"
            >
              <span>Search</span>
              <CornerDownLeft className="h-2.5 w-2.5" />
            </button>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center gap-2 bg-[#18181b] border border-border rounded-lg px-3 py-1">
            <span className="text-[10px] font-semibold text-muted-foreground">Search Mode</span>
            <button
              type="button"
              onClick={() => setSearchMode(searchMode === "semantic" ? "hybrid" : "semantic")}
              className="flex items-center gap-1 bg-[#09090b] border border-border rounded-md px-2 py-1 text-[9px] font-bold uppercase text-white hover:border-primary transition"
            >
              <Sparkles className="h-3 w-3 text-primary fill-primary" />
              <span>{searchMode}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Search results output container */}
      <div className="flex-1 min-h-0 bg-card border border-border rounded-xl p-6 flex flex-col">
        <h3 className="text-xs font-semibold text-white mb-4 shrink-0 select-none">
          Results ({results.length})
        </h3>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs select-none">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
              <span>Searching vector database and compiling ranks...</span>
            </div>
          ) : results.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs select-none">
              <Search className="h-10 w-10 text-muted-foreground opacity-20 mb-3" />
              <span>
                {searched 
                  ? "No results matched your query. Try different words." 
                  : "Input keywords or questions above to retrieve source chunks"}
              </span>
            </div>
          ) : (
            results.map((res, index) => (
              <div
                key={index}
                onClick={() => handleResultClick(res.file)}
                className="group border border-border bg-muted/20 rounded-lg p-4 cursor-pointer hover:border-primary transition flex flex-col gap-3"
              >
                {/* Result header */}
                <div className="flex items-center justify-between shrink-0 select-none">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-xs font-bold text-white font-mono leading-none group-hover:text-primary transition">
                      {res.file}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-semibold">
                      (Lines {res.start_line}-{res.end_line})
                    </span>
                  </div>
                  
                  {/* Score badge */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-muted-foreground font-semibold">Relevance</span>
                    <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full">
                      {res.score}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-white group-hover:translate-x-0.5 transition" />
                  </div>
                </div>

                {/* Function signature tag */}
                {(res.function || res.class) && (
                  <div className="flex gap-2 text-[10px] select-none">
                    {res.class && (
                      <span className="bg-[#18181b] border border-border px-2 py-0.5 rounded font-mono text-zinc-300">
                        class: {res.class}
                      </span>
                    )}
                    {res.function && (
                      <span className="bg-[#18181b] border border-border px-2 py-0.5 rounded font-mono text-zinc-300">
                        def: {res.function}
                      </span>
                    )}
                  </div>
                )}

                {/* Matching code snippet block */}
                <pre className="bg-[#09090b] border border-border rounded-lg p-3 text-[11px] text-zinc-300 font-mono overflow-x-auto leading-relaxed max-h-[160px]">
                  {res.code_snippet}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  );
}
export type { SearchResult };
