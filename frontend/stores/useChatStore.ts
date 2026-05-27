import { create } from "zustand";
import { ChatSession, ChatMessage } from "../types";

interface ChatState {
  sessions: ChatSession[];
  currentSession: ChatSession | null;
  isGenerating: boolean;
  setSessions: (sessions: ChatSession[]) => void;
  setCurrentSession: (session: ChatSession | null) => void;
  addSession: (session: ChatSession) => void;
  updateSessionMessages: (sessionId: string, messages: ChatMessage[]) => void;
  addMessageToSession: (sessionId: string, message: ChatMessage) => void;
  setGenerating: (isGenerating: boolean) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  sessions: [],
  currentSession: null,
  isGenerating: false,

  setSessions: (sessions) => set({ sessions }),
  setCurrentSession: (currentSession) => set({ currentSession }),
  
  addSession: (session) => set((state) => {
    const exists = state.sessions.some((s) => s.id === session.id);
    if (exists) return state;
    return { 
      sessions: [session, ...state.sessions],
      currentSession: session
    };
  }),

  updateSessionMessages: (sessionId, messages) => set((state) => {
    const updatedSessions = state.sessions.map((s) => 
      s.id === sessionId ? { ...s, messages } : s
    );
    
    // Also update current session if active
    const currentSession = state.currentSession?.id === sessionId 
      ? { ...state.currentSession, messages } 
      : state.currentSession;
      
    return { sessions: updatedSessions, currentSession };
  }),

  addMessageToSession: (sessionId, message) => set((state) => {
    const updatedSessions = state.sessions.map((s) => {
      if (s.id === sessionId) {
        // Filter out duplicate system messages if needed, or simply append
        return { ...s, messages: [...s.messages, message] };
      }
      return s;
    });

    const currentSession = state.currentSession?.id === sessionId
      ? { ...state.currentSession, messages: [...state.currentSession.messages, message] }
      : state.currentSession;

    return { sessions: updatedSessions, currentSession };
  }),

  setGenerating: (isGenerating) => set({ isGenerating }),
}));
