"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { FolderOpen, FileText, ChevronRight, Sparkles, Terminal, Cpu, ShieldCheck, X } from "lucide-react";
import { api } from "../../lib/api";
import { useProjectStore } from "../../stores/useProjectStore";
import { useSettingsStore } from "../../stores/useSettingsStore";
import { FileMetadata } from "../../types";
import CodeViewer from "../../components/CodeViewer";

function ExplorerContent() {
  const searchParams = useSearchParams();
  const { currentProject } = useProjectStore();
  const { mockMode, apiUrl } = useSettingsStore();

  const [filesList, setFilesList] = useState<FileMetadata[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileMetadata | null>(null);
  const [codeContent, setCodeContent] = useState("");
  const [loadingCode, setLoadingCode] = useState(false);

  // Copilot Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerTitle, setDrawerTitle] = useState("");
  const [drawerContent, setDrawerContent] = useState("");
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Load files list on project change
  useEffect(() => {
    async function loadFiles() {
      if (!currentProject) return;
      try {
        const files = await api.getIndexedFiles(currentProject.id);
        setFilesList(files);
        
        // Auto-select file if passed in search query params (e.g. from search results)
        const fileParam = searchParams.get("file");
        if (fileParam) {
          const matched = files.find((f) => f.file_path === fileParam);
          if (matched) handleFileSelect(matched);
        } else if (files.length > 0 && !selectedFile) {
          handleFileSelect(files[0]);
        }
      } catch (err) {
        console.error("Failed to load files list:", err);
      }
    }
    loadFiles();
  }, [currentProject, searchParams, mockMode]);

  const handleFileSelect = async (file: FileMetadata) => {
    setSelectedFile(file);
    setLoadingCode(true);
    setCodeContent("");
    
    // Close drawer on file change
    setIsDrawerOpen(false);

    try {
      if (mockMode) {
        // Mock files lookup
        await new Promise((resolve) => setTimeout(resolve, 300));
        setCodeContent(getMockFileContent(file.file_path));
      } else {
        // Fetch from backend
        const response = await fetch(
          `${apiUrl}/api/v1/monitoring/file-content?project_id=${currentProject?.id}&file_path=${encodeURIComponent(
            file.file_path
          )}`
        );
        if (response.ok) {
          const data = await response.json();
          setCodeContent(data.content);
        } else {
          // Fallback to mock content if file read fails on backend
          setCodeContent(getMockFileContent(file.file_path));
        }
      }
    } catch (err) {
      console.error("Failed to fetch file content:", err);
      setCodeContent(getMockFileContent(file.file_path));
    } finally {
      setLoadingCode(false);
    }
  };

  // --- AI Co-Pilot drawer handlers ---
  const handleExplain = async (codeToAnalyze: string) => {
    setDrawerTitle("Code Explanation");
    setIsDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerContent("");
    try {
      const response = await api.explainCode(codeToAnalyze);
      setDrawerContent(response);
    } catch (err) {
      setDrawerContent("Failed to generate explanation.");
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleRefactor = async (codeToAnalyze: string) => {
    setDrawerTitle("Refactor Diagnosis");
    setIsDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerContent("");
    try {
      const response = await api.refactorCode(codeToAnalyze);
      let text = "### AI Refactoring Analysis\n";
      response.issues.forEach((iss, i) => {
        text += `\n**Issue ${i + 1}:** ${iss.issue} (Severity: *${iss.severity}*)\n`;
        text += `*Recommendation:* ${iss.recommendation}\n`;
        if (iss.refactored_code) {
          text += `\`\`\`javascript\n${iss.refactored_code}\n\`\`\`\n`;
        }
      });
      setDrawerContent(text);
    } catch (err) {
      setDrawerContent("Failed to generate refactoring review.");
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleGenerateTests = async (codeToAnalyze: string) => {
    setDrawerTitle("Unit Test Generation");
    setIsDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerContent("");
    try {
      const response = await api.generateTests(codeToAnalyze);
      setDrawerContent(`### Pytest Unit Tests\n\`\`\`python\n${response.test_cases}\n\`\`\``);
    } catch (err) {
      setDrawerContent("Failed to generate unit tests.");
    } finally {
      setDrawerLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden relative">
      
      {/* Left Workspace File list tree */}
      <div className="w-64 border-r border-border bg-[#0a0a0c] flex flex-col shrink-0 select-none">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-primary" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">Workspace Files</span>
        </div>
        
        <div className="flex-grow overflow-y-auto p-3 space-y-1">
          {filesList.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No files indexed. Click 'Dashboard' to run indexer.
            </div>
          ) : (
            filesList.map((file) => {
              const isSelected = selectedFile?.id === file.id;
              return (
                <button
                  key={file.id}
                  onClick={() => handleFileSelect(file)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono text-left truncate transition ${
                    isSelected 
                      ? "bg-muted text-white border-l-2 border-primary" 
                      : "text-muted-foreground hover:text-white hover:bg-muted/40"
                  }`}
                >
                  <FileText className={`h-4 w-4 shrink-0 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                  <span className="truncate">{file.file_path}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Center panel: Monaco Editor view */}
      <div className="flex-1 flex flex-col min-w-0 p-4 bg-[#09090b]">
        {loadingCode ? (
          <div className="flex-grow flex flex-col items-center justify-center text-center text-muted-foreground text-xs bg-[#0a0a0c] border border-border rounded-lg">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
            <span>Loading source file buffer...</span>
          </div>
        ) : (
          <CodeViewer
            code={codeContent}
            language={selectedFile?.language || "text"}
            filePath={selectedFile?.file_path}
            onExplain={handleExplain}
            onRefactor={handleRefactor}
            onGenerateTests={handleGenerateTests}
          />
        )}
      </div>

      {/* Right panel: Sliding Copilot drawer drawer */}
      <div
        className={`fixed top-16 bottom-0 right-0 w-[450px] border-l border-border bg-[#121214] shadow-2xl flex flex-col transition-all duration-300 z-30 select-none ${
          isDrawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Drawer Header */}
        <div className="h-12 border-b border-border px-4 flex items-center justify-between bg-[#0a0a0c] shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary fill-primary animate-pulse" />
            <span className="text-xs font-bold text-white">{drawerTitle}</span>
          </div>
          <button
            onClick={() => setIsDrawerOpen(false)}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-grow overflow-y-auto p-5 space-y-4">
          {drawerLoading ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground text-xs">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mb-3"></div>
              <span>Asking local assistant to analyze buffer...</span>
            </div>
          ) : (
            <div className="text-xs leading-relaxed text-zinc-300 whitespace-pre-wrap font-sans">
              {drawerContent}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}

export default function ExplorerPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground bg-[#09090b]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
        <span>Loading Explorer Workspace...</span>
      </div>
    }>
      <ExplorerContent />
    </Suspense>
  );
}

// --- Mock Code Files Database ---
function getMockFileContent(filePath: string): string {
  if (filePath.endsWith("main.py")) {
    return `from fastapi import FastAPI, Depends, Request, status
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.core.config import settings
from app.database.session import init_db

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Setup structured logger
    setup_logging()
    await init_db()
    yield
    logger.info("Server shutdown completed.")

app = FastAPI(
    title=settings.PROJECT_NAME,
    lifespan=lifespan
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
`;
  }
  
  if (filePath.endsWith("config.py")) {
    return `from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True
    )
    
    PROJECT_NAME: str = "Local AI Code Assistant"
    DATABASE_URL: str = "sqlite+aiosqlite:///backend/data/metadata.db"
    VECTOR_DB_TYPE: str = "qdrant"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_CHAT_MODEL: str = "qwen2.5-coder:7b"
    OLLAMA_EMBED_MODEL: str = "nomic-embed-text"

settings = Settings()
`;
  }

  if (filePath.endsWith("base.py")) {
    return `from tree_sitter import Node, Parser, Language
from typing import List, Optional

class BaseParser:
    def __init__(self, language_name: str, language: Optional[Language] = None):
        self.language_name = language_name
        self.parser = None
        if language:
            try:
                self.parser = Parser(language)
            except Exception as e:
                logger.error(f"Failed to initialize tree-sitter: {e}")

    def parse(self, code: str) -> ParserResult:
        if not self.parser:
            return ParserResult(language=self.language_name)
        code_bytes = code.encode("utf8")
        tree = self.parser.parse(code_bytes)
        return self._analyze_tree(tree.root_node, code_bytes, code)
`;
  }

  return `# Mock File Content for ${filePath}
# Setup imports
import os

def dummy_placeholder_function():
    \"\"\"This function acts as a fallback mock placeholder.\"\"\"
    data = {"status": "mock", "path": "${filePath}"}
    return data
`;
}
export type { FileMetadata };
