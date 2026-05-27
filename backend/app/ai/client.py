import json
import httpx
import asyncio
from typing import List, Dict, Any, AsyncGenerator, Optional
from app.core.config import settings
from app.core.logging import logger

class OllamaClient:
    def __init__(self):
        self.base_url = settings.OLLAMA_BASE_URL.rstrip("/")
        # Increase timeout since local inference on large models can take some time
        self.timeout = httpx.Timeout(60.0, connect=10.0)

    async def check_health(self) -> bool:
        """Verifies if the local Ollama instance is running."""
        async with httpx.AsyncClient(timeout=5.0) as client:
            try:
                response = await client.get(f"{self.base_url}/")
                return response.status_code == 200
            except Exception as e:
                logger.error(f"Ollama healthcheck failed at {self.base_url}: {e}")
                return False

    async def get_embedding(self, text: str, model: Optional[str] = None) -> List[float]:
        """
        Generates a vector embedding for a single text string using local Ollama.
        """
        model = model or settings.OLLAMA_EMBED_MODEL
        url = f"{self.base_url}/api/embeddings"
        payload = {"model": model, "prompt": text}
        
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            # Implement exponential backoff retry for transient network/Ollama errors
            max_retries = 3
            for attempt in range(max_retries):
                try:
                    response = await client.post(url, json=payload)
                    if response.status_code == 200:
                        data = response.json()
                        # Older versions use 'embedding'
                        return data.get("embedding", [])
                    else:
                        raise httpx.HTTPStatusError(
                            f"HTTP {response.status_code}",
                            request=response.request,
                            response=response
                        )
                except (httpx.HTTPError, httpx.HTTPStatusError) as e:
                    if attempt == max_retries - 1:
                        logger.error(f"Failed to generate embedding after {max_retries} attempts: {e}")
                        raise
                    wait_time = 2.0 ** attempt
                    logger.warning(f"Ollama embedding request failed (attempt {attempt + 1}). Retrying in {wait_time}s... Error: {e}")
                    await asyncio.sleep(wait_time)
            return []

    async def get_embeddings_batch(self, texts: List[str], model: Optional[str] = None) -> List[List[float]]:
        """
        Generates vector embeddings for a list of texts in batch.
        Uses Ollama's newer `/api/embed` endpoint if supported,
        otherwise falls back to parallel requests to `/api/embeddings`.
        """
        model = model or settings.OLLAMA_EMBED_MODEL
        
        # Try newer /api/embed batch endpoint first
        embed_url = f"{self.base_url}/api/embed"
        payload = {"model": model, "input": texts}
        
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.post(embed_url, json=payload)
                if response.status_code == 200:
                    data = response.json()
                    # Return list of vectors
                    return data.get("embeddings", [])
            except Exception as e:
                # If /api/embed doesn't exist (404) or fails, fall back to parallel /api/embeddings
                logger.info(f"Ollama batch embed failed or unsupported ({e}). Falling back to parallel requests.")

        # Fallback: process in parallel with bounded concurrency (e.g. 5 concurrent requests)
        semaphore = asyncio.Semaphore(5)
        
        async def embed_with_semaphore(text: str) -> List[float]:
            async with semaphore:
                return await self.get_embedding(text, model)

        tasks = [embed_with_semaphore(t) for t in texts]
        return await asyncio.gather(*tasks)

    async def chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        options: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Sends a chat payload to Ollama and returns the full response content synchronously.
        """
        model = model or settings.OLLAMA_CHAT_MODEL
        url = f"{self.base_url}/api/chat"
        payload = {
            "model": model,
            "messages": messages,
            "stream": False
        }
        if options:
            payload["options"] = options

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.post(url, json=payload)
                if response.status_code == 200:
                    data = response.json()
                    return data["message"]["content"]
                else:
                    logger.error(f"Ollama chat HTTP error {response.status_code}: {response.text}")
                    return f"Error: Local LLM returned code {response.status_code}"
            except Exception as e:
                logger.error(f"Ollama chat exception: {e}")
                return f"Error: Failed to connect to local LLM: {e}"

    async def chat_stream(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        options: Optional[Dict[str, Any]] = None
    ) -> AsyncGenerator[str, None]:
        """
        Sends a chat payload to Ollama and streams tokens as they are generated.
        """
        model = model or settings.OLLAMA_CHAT_MODEL
        url = f"{self.base_url}/api/chat"
        payload = {
            "model": model,
            "messages": messages,
            "stream": True
        }
        if options:
            payload["options"] = options

        # We set an infinite or very large write/read timeout for streaming responses
        timeout = httpx.Timeout(120.0, connect=10.0, read=None)
        
        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                async with client.stream("POST", url, json=payload) as response:
                    if response.status_code != 200:
                        logger.error(f"Ollama streaming returned status code: {response.status_code}")
                        yield f"Error: Local LLM returned code {response.status_code}"
                        return

                    async for line in response.aiter_lines():
                        if not line:
                            continue
                        try:
                            chunk = json.loads(line)
                            content = chunk.get("message", {}).get("content", "")
                            if content:
                                yield content
                        except json.JSONDecodeError:
                            continue
            except Exception as e:
                logger.error(f"Ollama streaming exception: {e}")
                yield f"\n[Stream connection error: {e}]"
