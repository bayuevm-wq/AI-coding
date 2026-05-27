import asyncio
from typing import Dict, Callable, Any, Optional
from app.core.logging import logger

class BackgroundTaskManager:
    def __init__(self):
        # Maps job_id string to the running asyncio.Task object
        self._active_tasks: Dict[str, asyncio.Task] = {}

    def start_task(self, job_id: str, coro_func: Callable[[], Any]) -> asyncio.Task:
        """
        Starts a coroutine in the background, tracks it by job_id.
        """
        if job_id in self._active_tasks and not self._active_tasks[job_id].done():
            logger.warning(f"Task {job_id} is already running. Cancelling existing task.")
            self.cancel_task(job_id)

        # Schedule the coroutine
        task = asyncio.create_task(coro_func())
        self._active_tasks[job_id] = task
        
        # Add callback to remove task from active list when finished
        task.add_done_callback(lambda t: self._active_tasks.pop(job_id, None))
        
        logger.info(f"Background task started for job: {job_id}")
        return task

    def cancel_task(self, job_id: str) -> bool:
        """
        Cancels a running background task by its job_id.
        """
        task = self._active_tasks.get(job_id)
        if task and not task.done():
            task.cancel()
            logger.info(f"Background task cancelled: {job_id}")
            return True
        return False

    def is_running(self, job_id: str) -> bool:
        """Checks if a job is currently executing."""
        task = self._active_tasks.get(job_id)
        return task is not None and not task.done()

# Singleton task manager
background_task_manager = BackgroundTaskManager()
