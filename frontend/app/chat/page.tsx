"use client";

import React, { useState, useEffect, useRef } from "react";
import { MessageSquare, Plus, Send, Zap, BookOpen, AlertTriangle, FileCode, Check, Copy } from "lucide-react";
import { cn } from "../../lib/utils";
import { useProjectStore } from "../../stores/useProjectStore";
import { useSettingsStore } from "../../stores/useSettingsStore";
import { useChatStore } from "../../stores/useChatStore";
import { ChatMessage, ChatSession, ChatSource } from "../../types";

export default function ChatPage() {
  const { currentProject } = useProjectStore();
  const { wsUrl, mockMode, chatModel } = useSettingsStore();
  const { 
    sessions, 
    currentSession, 
    isGenerating, 
    setSessions, 
    setCurrentSession, 
    addSession, 
    updateSessionMessages,
    addMessageToSession,
    setGenerating 
  } = useChatStore();

  const [input, setInput] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  
  const socketRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const promptTemplates = [
    { title: "Explain Auth flow", prompt: "Explain how the authentication flow works in this project." },
    { title: "Find security flaws", prompt: "Are there any path traversal vulnerabilities in the security decorators?" },
    { title: "SOLID violations", prompt: "Check if there are any SOLID principle violations in the project services." },
  ];

  // Create default mock session on mount if empty
  useEffect(() => {
    if (sessions.length === 0 && currentProject) {
      const mockSession: ChatSession = {
        id: "session-1",
        project_id: currentProject.id,
        title: "Introduction to RAG",
        created_at: new Date().toISOString(),
        messages: [
          {
            role: "system",
            content: "You are Antigravity, a software architect helping the developer audit the local project codebase.",
            context_sources: []
          },
          {
            role: "assistant",
            content: `Hello! I have indexed the project database successfully. 
I can help you navigate code structures, explain logic, perform safety audits, or generate tests. What would you like to explore first?`,
            context_sources: []
          }
        ]
      };
      setSessions([mockSession]);
      setCurrentSession(mockSession);
    }
  }, [sessions, currentProject, setSessions, setCurrentSession]);

  // Scroll to bottom
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentSession?.messages]);

  const handleCopy = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleNewSession = () => {
    if (!currentProject) return;
    const newSession: ChatSession = {
      id: `sess-${Date.now()}`,
      project_id: currentProject.id,
      title: "New Conversation",
      created_at: new Date().toISOString(),
      messages: [
        {
          role: "system",
          content: "You are Antigravity, a software architect helping the developer audit the local project codebase.",
          context_sources: []
        }
      ]
    };
    addSession(newSession);
  };

  // WebSocket Chat stream handler
  const handleSend = async (text: string) => {
    if (!text.trim() || !currentProject || !currentSession || isGenerating) return;

    // Append User message to Zustand store
    const userMsg: ChatMessage = {
      role: "user",
      content: text,
      context_sources: []
    };
    addMessageToSession(currentSession.id, userMsg);
    setInput("");
    setGenerating(true);

    if (mockMode) {
      // INTERCEPT AND RUN MOCK STREAM
      await handleMockStream(text);
      return;
    }

    // Connect to WebSocket chat endpoint
    try {
      const socket = new WebSocket(`${wsUrl}/ws/chat`);
      socketRef.current = socket;

      socket.onopen = () => {
        // Send chat payload request
        socket.send(JSON.stringify({
          project_id: currentProject.id,
          session_id: currentSession.id,
          question: text
        }));
        
        // Append initial empty assistant message placeholder
        addMessageToSession(currentSession.id, {
          role: "assistant",
          content: "",
          context_sources: []
        });
      };

      let accumulatedReply = "";
      let activeSources: ChatSource[] = [];

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.event === "SESSION") {
            // Update session details if needed
          } else if (data.event === "TOKEN") {
            accumulatedReply += data.token;
            // Update the last message in current session
            const currentMsgs = [...currentSession.messages, userMsg, {
              role: "assistant" as const,
              content: accumulatedReply,
              context_sources: activeSources
            }];
            updateSessionMessages(currentSession.id, currentMsgs);
          } else if (data.event === "DONE") {
            socket.close();
            setGenerating(false);
          } else if (data.event === "ERROR") {
            accumulatedReply += `\n[Error: ${data.message}]`;
            setGenerating(false);
          }
        } catch (e) {
          console.error("Parse WS chat message error:", e);
        }
      };

      socket.onclose = () => {
        setGenerating(false);
      };

      socket.onerror = (error) => {
        console.error("WS chat error:", error);
        setGenerating(false);
      };

    } catch (err: any) {
      console.error("Failed to connect WS chat:", err);
      setGenerating(false);
      // Fallback mock stream if connection fails
      await handleMockStream(text);
    }
  };

  // Mock streamer simulation
  const handleMockStream = async (queryText: string) => {
    // Determine a simulated RAG context response
    let responseText = `I searched the project files but didn't find specific modules relating to "${queryText}". Can you specify a file?`;
    let mockSources: ChatSource[] = [];

    const q = queryText.toLowerCase();
    if (q.includes("auth") || q.includes("security") || q.includes("jwt")) {
      responseText = `The authentication flow utilizes JWT tokens. Here is how verification works:
1. **Endpoint**: Users POST to \`/api/v1/auth/login\` with form details.
2. **Access Token Generation**: The system creates a JWT token signed with \`settings.SECRET_KEY\` and \`HS256\` algorithm.
3. **Verification**: Routes verify tokens using the security helper in \`app/core/security.py\`.

Here is the token validation function:
\`\`\`python
def verify_token(token: str) -> Union[str, None]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload.get("sub")
    except JWTError:
        return None
\`\`\`
This helper decodes the payload claims and extracts the user subject.`;
      
      mockSources = [
        { file: "app/core/security.py", start_line: 25, end_line: 32, score: 0.945 },
        { file: "app/api/auth.py", start_line: 12, end_line: 18, score: 0.892 }
      ];
    } else if (q.includes("solid") || q.includes("refactor") || q.includes("violation")) {
      responseText = `I analyzed the repository for SOLID violations. 
In \`app/services/project_service.py\`, the \`index_project\` method violates the **Single Responsibility Principle (SRP)**. It is handling both:
1. Directory scanning and file hashing.
2. Generating and loading embeddings to the Vector Database.

**Recommendation**: Move the embedding collection updates and deletions to a separate \`VectorSyncService\` to cleanly isolate relational database steps from vector sync operations.`;
      
      mockSources = [
        { file: "app/services/project_service.py", start_line: 60, end_line: 110, score: 0.912 }
      ];
    }

    // Append empty placeholder
    addMessageToSession(currentSession!.id, {
      role: "assistant",
      content: "",
      context_sources: mockSources
    });

    // Simulate typing
    const tokens = responseText.split(" ");
    let currentText = "";
    for (let i = 0; i < tokens.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 30));
      currentText += (i === 0 ? "" : " ") + tokens[i];
      
      const currentMsgs = [...currentSession!.messages, {
        role: "user" as const,
        content: queryText,
        context_sources: []
      }, {
        role: "assistant" as const,
        content: currentText,
        context_sources: mockSources
      }];
      updateSessionMessages(currentSession!.id, currentMsgs);
    }
    setGenerating(false);
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      
      {/* Sessions Left Sidebar */}
      <div className="w-64 border-r border-border bg-[#0a0a0c] flex flex-col shrink-0 select-none">
        {/* New Session Button */}
        <div className="p-4 border-b border-border">
          <button
            onClick={handleNewSession}
            className="w-full flex items-center justify-center gap-2 bg-[#121214] hover:bg-muted border border-border text-xs font-semibold py-2 px-4 rounded-lg text-white transition"
          >
            <Plus className="h-4 w-4 text-primary" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Sessions List */}
        <div className="flex-grow overflow-y-auto p-3 space-y-1">
          {sessions.map((sess) => (
            <button
              key={sess.id}
              onClick={() => setCurrentSession(sess)}
              className={cn(
                "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-left truncate transition",
                currentSession?.id === sess.id 
                  ? "bg-muted text-white border-l-2 border-primary" 
                  : "text-muted-foreground hover:text-white hover:bg-muted/40"
              )}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">{sess.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Chat Panel */}
      <div className="flex-1 flex flex-col bg-[#09090b] min-w-0">
        
        {/* Messages Stream View */}
        <div className="flex-grow overflow-y-auto p-6 space-y-6">
          {currentSession?.messages
            .filter((m) => m.role !== "system")
            .map((msg, index) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={index}
                  className={cn(
                    "flex flex-col gap-2 max-w-3xl",
                    isUser ? "ml-auto items-end" : "mr-auto items-start"
                  )}
                >
                  {/* Message Bubble */}
                  <div
                    className={cn(
                      "p-4 rounded-xl text-xs leading-relaxed max-w-full relative group",
                      isUser 
                        ? "bg-primary text-white border border-primary/20 shadow-md" 
                        : "bg-card border border-border text-zinc-200"
                    )}
                  >
                    <div className="whitespace-pre-wrap font-sans">
                      {msg.content}
                      {!isUser && isGenerating && index === currentSession.messages.length - 1 && (
                        <span className="cursor-blink" />
                      )}
                    </div>

                    {/* Copy action inside assistant responses */}
                    {!isUser && msg.content && (
                      <button
                        onClick={() => handleCopy(msg.content, index)}
                        className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground hover:text-white transition bg-card border border-border select-none"
                        title="Copy message"
                      >
                        {copiedIndex === index ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>

                  {/* Context Sources Box */}
                  {!isUser && msg.context_sources && msg.context_sources.length > 0 && (
                    <div className="flex flex-col gap-1.5 p-3 rounded-lg border border-border bg-[#0a0a0c] max-w-md select-none">
                      <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                        <BookOpen className="h-3 w-3 text-primary" />
                        <span>Sources Referenced ({msg.context_sources.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {msg.context_sources.map((src, sIdx) => (
                          <span
                            key={sIdx}
                            className="bg-[#18181b] border border-border hover:border-primary cursor-pointer text-[10px] font-mono text-zinc-300 px-2 py-0.5 rounded transition"
                          >
                            {src.file.split("/").pop()}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          <div ref={scrollRef} />
        </div>

        {/* Floating Chat Input Footer */}
        <div className="p-6 border-t border-border bg-[#0e0e11] shrink-0 select-none">
          {/* Quick Action Suggestion Chips */}
          <div className="flex gap-2 mb-3 max-w-3xl overflow-x-auto pb-1">
            {promptTemplates.map((t) => (
              <button
                key={t.title}
                onClick={() => setInput(t.prompt)}
                className="bg-[#18181b] hover:bg-muted border border-border text-[10px] font-bold text-muted-foreground hover:text-white px-3 py-1.5 rounded-full shrink-0 transition"
              >
                {t.title}
              </button>
            ))}
          </div>

          {/* Form wrapper */}
          <div className="flex gap-3 max-w-3xl">
            <div className="flex-1 bg-[#09090b] border border-border rounded-xl px-4 py-3 flex items-center gap-3">
              <input
                type="text"
                placeholder="Ask a question about the project codebase..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSend(input);
                  }
                }}
                disabled={isGenerating || !currentProject}
                className="flex-1 bg-transparent border-none text-xs text-white placeholder-muted-foreground outline-none"
              />
              <button
                onClick={() => handleSend(input)}
                disabled={isGenerating || !input.trim() || !currentProject}
                className="p-1.5 rounded-lg bg-primary hover:bg-primary/95 text-white disabled:opacity-30 disabled:bg-muted transition"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 max-w-3xl flex items-center justify-between">
            <span>Shift + Enter for newlines</span>
            <span>Local Code Assistant context matches scoped to active files</span>
          </div>
        </div>

      </div>
    </div>
  );
}
export type { ChatSource };
