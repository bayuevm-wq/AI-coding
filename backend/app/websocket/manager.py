import json
from typing import List, Dict, Set
from fastapi import WebSocket
from app.core.logging import logger

class WebSocketManager:
    def __init__(self):
        # Maps channel names (e.g. "indexing", "chat") to sets of active WebSockets
        self._active_connections: Dict[str, Set[WebSocket]] = {
            "indexing": set(),
            "chat": set()
        }

    async def connect(self, websocket: WebSocket, channel: str):
        """Accepts a connection and registers it to a specific channel."""
        await websocket.accept()
        if channel not in self._active_connections:
            self._active_connections[channel] = set()
        self._active_connections[channel].add(websocket)
        logger.info(f"WebSocket client connected to channel: {channel}. Total: {len(self._active_connections[channel])}")

    def disconnect(self, websocket: WebSocket, channel: str):
        """Unregisters a connection from a channel."""
        if channel in self._active_connections and websocket in self._active_connections[channel]:
            self._active_connections[channel].remove(websocket)
            logger.info(f"WebSocket client disconnected from channel: {channel}. Remaining: {len(self._active_connections[channel])}")

    async def send_json_message(self, message: Dict[str, Any], websocket: WebSocket):
        """Sends a JSON message to a specific connection."""
        try:
            await websocket.send_json(message)
        except Exception as e:
            logger.error(f"Failed to send websocket message: {e}")

    async def broadcast_to_channel(self, channel: str, message: Dict[str, Any]):
        """Broadcasts a JSON message to all active listeners on a channel."""
        if channel not in self._active_connections or not self._active_connections[channel]:
            return

        payload = json.dumps(message)
        disconnected = set()
        
        # Broadcast asynchronously to all connections
        for websocket in self._active_connections[channel]:
            try:
                await websocket.send_text(payload)
            except Exception:
                disconnected.add(websocket)

        # Clean up dead sockets
        for dead_ws in disconnected:
            self._active_connections[channel].remove(dead_ws)
            logger.info(f"Cleaned up disconnected websocket from channel: {channel}")

# Singleton connection manager
ws_manager = WebSocketManager()
