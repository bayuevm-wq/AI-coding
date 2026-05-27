import { create } from "zustand";

interface SettingsState {
  apiUrl: string;
  wsUrl: string;
  chatModel: string;
  embedModel: string;
  vectorDb: string;
  theme: "dark" | "light";
  mockMode: boolean;
  setApiUrl: (url: string) => void;
  setWsUrl: (url: string) => void;
  setChatModel: (model: string) => void;
  setEmbedModel: (model: string) => void;
  setVectorDb: (db: string) => void;
  toggleTheme: () => void;
  setMockMode: (mock: boolean) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  apiUrl: "http://localhost:8000",
  wsUrl: "ws://localhost:8000",
  chatModel: "qwen2.5-coder:7b",
  embedModel: "nomic-embed-text",
  vectorDb: "qdrant",
  theme: "dark",
  mockMode: false, // Default to false, can be turned on for self-contained testing/demo

  setApiUrl: (apiUrl) => set({ apiUrl }),
  setWsUrl: (wsUrl) => set({ wsUrl }),
  setChatModel: (chatModel) => set({ chatModel }),
  setEmbedModel: (embedModel) => set({ embedModel }),
  setVectorDb: (vectorDb) => set({ vectorDb }),
  toggleTheme: () => set((state) => ({ theme: state.theme === "dark" ? "light" : "dark" })),
  setMockMode: (mockMode) => set({ mockMode }),
}));
