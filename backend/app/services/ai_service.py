import json
from typing import List, Dict, Any, AsyncGenerator, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.ai.client import OllamaClient
from app.services.search_service import SearchService
from app.models.session import AIChatSession, ChatMessage
from app.rag import prompts

class AIService:
    def __init__(self):
        self.ai_client = OllamaClient()
        self.search_service = SearchService()

    async def get_or_create_session(self, db: AsyncSession, project_id: int, session_id: Optional[str] = None) -> AIChatSession:
        """Retrieves an existing chat session or creates a new one."""
        if session_id:
            stmt = select(AIChatSession).where(AIChatSession.id == session_id)
            res = await db.execute(stmt)
            session = res.scalar_one_or_none()
            if session:
                return session

        # Create new session
        session = AIChatSession(project_id=project_id, title="New Chat Session")
        db.add(session)
        await db.flush()
        return session

    async def _get_chat_history(self, db: AsyncSession, session_id: str, limit: int = 6) -> List[ChatMessage]:
        """Gets the recent message history for memory."""
        stmt = (
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at.desc())
            .limit(limit)
        )
        res = await db.execute(stmt)
        # Reverse to get chronological order
        return list(reversed(res.scalars().all()))

    def _format_context(self, search_results: List[Dict[str, Any]]) -> Tuple[str, List[Dict[str, Any]]]:
        """Formats the retrieved search chunks into a single context string and a sources list."""
        context_parts = []
        sources = []
        
        for idx, item in enumerate(search_results):
            file_path = item["file"]
            start_line = item["start_line"]
            end_line = item["end_line"]
            code = item["code_snippet"]
            score = item["score"]
            func = item["function"]
            
            context_parts.append(
                f"Source [{idx+1}]: {file_path} (Lines {start_line}-{end_line})\n"
                f"```\n{code}\n```\n"
            )
            
            sources.append({
                "file": file_path,
                "start_line": start_line,
                "end_line": end_line,
                "function": func,
                "score": score
            })

        return "\n".join(context_parts), sources

    async def chat_with_repo(
        self,
        db: AsyncSession,
        session_id: str,
        question: str,
        project_id: int
    ) -> AsyncGenerator[str, None]:
        """
        RAG workflow: search -> fetch context -> build prompt -> infer & stream.
        Saves messages to database.
        """
        # 1. Fetch history
        history = await self._get_chat_history(db, session_id, limit=6)
        history_str = ""
        for h in history:
            role_name = "Developer" if h.role == "user" else "Assistant"
            history_str += f"{role_name}: {h.content}\n"

        # 2. Search for relevant context (Hybrid Search)
        search_results = await self.search_service.hybrid_search(db, project_id, question, top_k=5)
        context_str, sources = self._format_context(search_results)

        # 3. Build prompts
        system_prompt = prompts.RAG_SYSTEM_PROMPT
        user_content = prompts.RAG_USER_TEMPLATE.format(
            context_str=context_str,
            history_str=history_str or "No history yet.",
            question=question
        )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content}
        ]

        # 4. Save User Message to DB
        user_message = ChatMessage(
            session_id=session_id,
            role="user",
            content=question,
            context_sources=[]
        )
        db.add(user_message)
        await db.flush()

        # 5. Stream LLM Inference and yield tokens
        assistant_content = []
        async for token in self.ai_client.chat_stream(messages):
            assistant_content.append(token)
            yield token

        # 6. Save Assistant Response to DB
        full_response = "".join(assistant_content)
        
        # Simple title generation if it's the first turn
        if len(history) == 0:
            session_stmt = select(AIChatSession).where(AIChatSession.id == session_id)
            session_res = await db.execute(session_stmt)
            sess = session_res.scalar_one()
            sess.title = question[:40] + ("..." if len(question) > 40 else "")

        assistant_message = ChatMessage(
            session_id=session_id,
            role="assistant",
            content=full_response,
            context_sources=sources
        )
        db.add(assistant_message)
        await db.commit()

    async def explain_code(self, code_snippet: str) -> AsyncGenerator[str, None]:
        """Streams an explanation for a block of code."""
        messages = [
            {"role": "system", "content": prompts.EXPLAIN_SYSTEM_PROMPT},
            {"role": "user", "content": f"Please explain this code:\n\n```\n{code_snippet}\n```"}
        ]
        async for token in self.ai_client.chat_stream(messages):
            yield token

    async def refactor_recommendation(self, code_snippet: str) -> str:
        """Returns JSON-formatted refactoring recommendation."""
        messages = [
            {"role": "system", "content": prompts.REFACTOR_SYSTEM_PROMPT},
            {"role": "user", "content": f"Please review this code and provide refactoring suggestions in JSON format:\n\n```\n{code_snippet}\n```"}
        ]
        # JSON parsing doesn't stream well, so we get the full text.
        res = await self.ai_client.chat(messages)
        return res

    async def generate_docs(self, code_snippet: str, format_type: str = "markdown") -> str:
        """Generates inline comments, API docs, or README summaries for code."""
        messages = [
            {"role": "system", "content": prompts.DOCUMENTATION_SYSTEM_PROMPT},
            {"role": "user", "content": f"Generate {format_type} documentation for the following code:\n\n```\n{code_snippet}\n```"}
        ]
        res = await self.ai_client.chat(messages)
        return res

    async def generate_tests(self, code_snippet: str) -> str:
        """Generates pytest unit tests for code."""
        messages = [
            {"role": "system", "content": prompts.TEST_GENERATION_SYSTEM_PROMPT},
            {"role": "user", "content": f"Generate robust unit tests for the following code:\n\n```\n{code_snippet}\n```"}
        ]
        res = await self.ai_client.chat(messages)
        return res
