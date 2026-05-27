from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession
import json

from app.database.session import AsyncSessionLocal
from app.websocket.manager import ws_manager
from app.services.ai_service import AIService
from app.core.logging import logger

router = APIRouter(prefix="/ws", tags=["websockets"])
ai_service = AIService()

@router.websocket("/indexing")
async def websocket_indexing(websocket: WebSocket):
    """
    WebSocket client connects here to listen for real-time indexing progress
    and file watcher activities.
    """
    await ws_manager.connect(websocket, "indexing")
    try:
        # Keep connection open until client disconnects
        while True:
            # We don't expect messages from client here, but must read to detect close
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, "indexing")
    except Exception as e:
        logger.error(f"WebSocket error in indexing channel: {e}")
        ws_manager.disconnect(websocket, "indexing")

@router.websocket("/chat")
async def websocket_chat(websocket: WebSocket):
    """
    WebSocket client connects here for two-way, full-duplex chat streaming.
    Receives JSON payload:
    {
      "project_id": 1,
      "session_id": "optional-uuid",
      "question": "Developer query here"
    }
    Streams back JSON responses:
    - { "event": "SESSION", "session_id": "uuid" }
    - { "event": "TOKEN", "token": "text" }
    - { "event": "DONE" }
    """
    await ws_manager.connect(websocket, "chat")
    try:
        while True:
            # 1. Wait for incoming JSON queries
            data_str = await websocket.receive_text()
            try:
                data = json.loads(data_str)
                project_id = int(data["project_id"])
                session_id = data.get("session_id")
                question = data["question"]
            except (json.JSONDecodeError, KeyError, ValueError) as je:
                await websocket.send_json({"event": "ERROR", "message": f"Invalid payload format: {je}"})
                continue

            # 2. Open db session and process
            async with AsyncSessionLocal() as db:
                try:
                    # Get/Create chat session
                    session = await ai_service.get_or_create_session(db, project_id, session_id)
                    await websocket.send_json({"event": "SESSION", "session_id": session.id})

                    # Stream tokens from local LLM
                    async for token in ai_service.chat_with_repo(
                        db=db,
                        session_id=session.id,
                        question=question,
                        project_id=project_id
                    ):
                        await websocket.send_json({"event": "TOKEN", "token": token})

                    # Signal completion
                    await websocket.send_json({"event": "DONE"})
                except Exception as inner_ex:
                    logger.error(f"Error handling websocket chat interaction: {inner_ex}", exc_info=True)
                    await websocket.send_json({"event": "ERROR", "message": str(inner_ex)})

    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, "chat")
    except Exception as e:
        logger.error(f"WebSocket error in chat channel: {e}")
        ws_manager.disconnect(websocket, "chat")
