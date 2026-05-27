# Production-ready Dockerfile for Local AI Code Assistant Backend
FROM python:3.12-slim

# Prevent Python from writing pyc files to disc
ENV PYTHONDONTWRITEBYTECODE=1
# Prevent Python from buffering stdout/stderr
ENV PYTHONUNBUFFERED=1
# Set pythonpath
ENV PYTHONPATH=/workspace/backend

WORKDIR /workspace

# Install system dependencies (tree-sitter compiling may need basic build tools)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements
COPY backend/requirements.txt /workspace/requirements.txt

# Install python dependencies
RUN pip install --no-cache-dir -r /workspace/requirements.txt

# Copy source code
COPY backend/app /workspace/backend/app

# Create folder mappings for logs and local SQLite database
RUN mkdir -p /workspace/backend/data /workspace/backend/logs

EXPOSE 8000

# Run uvicorn server
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
