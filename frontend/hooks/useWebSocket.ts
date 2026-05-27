import { useEffect, useRef, useCallback } from "react";
import { useSettingsStore } from "../stores/useSettingsStore";
import { useProjectStore } from "../stores/useProjectStore";
import { IndexingStatus } from "../types";

export function useWebSocket() {
  const { wsUrl, mockMode } = useSettingsStore();
  const { setIndexingJob, currentProject } = useProjectStore();
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (mockMode) return; // Do not connect in mock mode
    if (socketRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const socket = new WebSocket(`${wsUrl}/ws/indexing`);
      socketRef.current = socket;

      socket.onopen = () => {
        console.log("WebSocket indexing observer connected.");
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          // Verify event matches active project
          if (currentProject && data.project_id === currentProject.id) {
            if (data.event === "PROGRESS") {
              setIndexingJob({
                id: "active-job",
                project_id: data.project_id,
                status: "running" as IndexingStatus,
                progress: data.progress,
                processed_files: data.processed,
                total_files: data.total,
                started_at: new Date().toISOString()
              });
            } else if (data.event === "REINDEX_COMPLETED") {
              setIndexingJob({
                id: "active-job",
                project_id: data.project_id,
                status: "completed" as IndexingStatus,
                progress: 100.0,
                processed_files: data.processed,
                total_files: data.total,
                started_at: new Date().toISOString(),
                completed_at: new Date().toISOString()
              });
              
              // Clear progress after 4 seconds
              setTimeout(() => {
                setIndexingJob(null);
              }, 4000);
            } else if (data.event === "REINDEX_FAILED") {
              setIndexingJob({
                id: "active-job",
                project_id: data.project_id,
                status: "failed" as IndexingStatus,
                progress: 0,
                processed_files: 0,
                total_files: 0,
                error_message: data.error,
                started_at: new Date().toISOString()
              });
            } else if (data.event === "REINDEX_STOPPED") {
              setIndexingJob({
                id: "active-job",
                project_id: data.project_id,
                status: "stopped" as IndexingStatus,
                progress: 0,
                processed_files: 0,
                total_files: 0,
                started_at: new Date().toISOString()
              });
              setTimeout(() => setIndexingJob(null), 3000);
            }
          }
        } catch (err) {
          console.error("Failed to parse WebSocket message:", err);
        }
      };

      socket.onclose = () => {
        console.log("WebSocket indexing observer disconnected. Retrying in 5s...");
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 5000);
      };

      socket.onerror = (error) => {
        console.error("WebSocket indexing observer error:", error);
        socket.close();
      };
    } catch (e) {
      console.error("Failed to initialize WebSocket client:", e);
    }
  }, [wsUrl, mockMode, currentProject, setIndexingJob]);

  useEffect(() => {
    connect();

    return () => {
      if (socketRef.current) {
        // Remove close listener to prevent auto-reconnection on manual unmount
        socketRef.current.onclose = null;
        socketRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  return {
    socket: socketRef.current,
    isConnected: socketRef.current?.readyState === WebSocket.OPEN
  };
}
export default useWebSocket;
