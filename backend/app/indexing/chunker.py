import hashlib
from typing import List, Optional
from pydantic import BaseModel
from app.parsers.base import ParserResult, ParsedDefinition

class CodeChunk(BaseModel):
    chunk_id: str
    content: str
    start_line: int
    end_line: int
    class_name: Optional[str] = None
    function_name: Optional[str] = None
    token_count: int = 0

class SemanticChunker:
    def __init__(self, target_chunk_size: int = 1500, chunk_overlap: int = 200):
        self.target_chunk_size = target_chunk_size
        self.chunk_overlap = chunk_overlap

    def chunk_file(self, file_path: str, code: str, parse_result: Optional[ParserResult]) -> List[CodeChunk]:
        """
        Chunks a file. Uses Tree-sitter AST nodes (classes and functions) to create
        clean code boundaries. Falls back to line-based chunking if no AST nodes are found.
        """
        if not code.strip():
            return []

        chunks: List[CodeChunk] = []
        lines = code.splitlines()
        
        # Track which lines have already been chunked
        chunked_lines = [False] * len(lines)

        if parse_result:
            # 1. Process Class Definitions first
            for cls in parse_result.classes:
                # If class fits in target chunk size, chunk it whole
                if len(cls.content) <= self.target_chunk_size:
                    self._add_ast_chunk(chunks, file_path, cls, lines, chunked_lines)
                else:
                    # If it's too big, let its functions/methods be chunked individually,
                    # or it will fall through to line-level chunking for unchunked parts.
                    pass

            # 2. Process Function/Method Definitions
            for func in parse_result.functions:
                start_idx = func.start_line - 1
                end_idx = func.end_line - 1
                
                # Check if any part of the function is already covered in a class chunk
                # We allow function-level chunking even if it was in a large class,
                # as long as that specific block hasn't been added as a whole chunk yet.
                is_overlap = any(chunked_lines[start_idx:end_idx + 1])
                
                if not is_overlap:
                    if len(func.content) <= self.target_chunk_size:
                        self._add_ast_chunk(chunks, file_path, func, lines, chunked_lines)
                    else:
                        # Large function: chunk it recursively by lines
                        self._chunk_large_definition(chunks, file_path, func, lines, chunked_lines)

        # 3. Process remaining unchunked lines (or entire file if no AST result)
        chunks.extend(self._chunk_remaining_lines(file_path, lines, chunked_lines))

        # Filter out empty or whitespace-only chunks and calculate rough token counts
        filtered_chunks = []
        for chunk in chunks:
            if chunk.content.strip():
                chunk.token_count = max(1, len(chunk.content) // 4)
                filtered_chunks.append(chunk)

        return filtered_chunks

    def _add_ast_chunk(self, chunks: List[CodeChunk], file_path: str, definition: ParsedDefinition, lines: List[str], chunked_lines: List[bool]):
        start_idx = definition.start_line - 1
        end_idx = definition.end_line - 1
        
        # Mark lines as chunked
        for i in range(start_idx, min(end_idx + 1, len(chunked_lines))):
            chunked_lines[i] = True

        content = definition.content
        chunk_id = self._generate_chunk_id(file_path, content, definition.start_line, definition.end_line)
        
        class_name = definition.parent_name if definition.type == "method" else (definition.name if definition.type == "class" else None)
        func_name = definition.name if definition.type in ("function", "method") else None

        chunks.append(CodeChunk(
            chunk_id=chunk_id,
            content=content,
            start_line=definition.start_line,
            end_line=definition.end_line,
            class_name=class_name,
            function_name=func_name
        ))

    def _chunk_large_definition(self, chunks: List[CodeChunk], file_path: str, definition: ParsedDefinition, lines: List[str], chunked_lines: List[bool]):
        """
        Splits a very large function or class into smaller line-based chunks.
        """
        start_idx = definition.start_line - 1
        end_idx = definition.end_line - 1
        def_lines = lines[start_idx:end_idx + 1]
        
        class_name = definition.parent_name if definition.type == "method" else (definition.name if definition.type == "class" else None)
        func_name = definition.name if definition.type in ("function", "method") else None
        
        # Perform line-based split on this segment
        current_chunk_lines = []
        current_length = 0
        chunk_start = definition.start_line

        for i, line in enumerate(def_lines):
            line_num = start_idx + i + 1
            chunked_lines[line_num - 1] = True
            
            current_chunk_lines.append(line)
            current_length += len(line) + 1
            
            if current_length >= self.target_chunk_size:
                content = "\n".join(current_chunk_lines)
                chunk_end = line_num
                chunk_id = self._generate_chunk_id(file_path, content, chunk_start, chunk_end)
                
                chunks.append(CodeChunk(
                    chunk_id=chunk_id,
                    content=content,
                    start_line=chunk_start,
                    end_line=chunk_end,
                    class_name=class_name,
                    function_name=func_name
                ))
                
                # Overlap logic (simple: keep last few lines)
                overlap_lines = current_chunk_lines[-4:] if len(current_chunk_lines) > 4 else []
                current_chunk_lines = list(overlap_lines)
                current_length = sum(len(l) + 1 for l in current_chunk_lines)
                chunk_start = max(chunk_start, chunk_end - len(overlap_lines) + 1)

        # Handle remaining lines in large definition
        if current_chunk_lines:
            content = "\n".join(current_chunk_lines)
            chunk_end = definition.end_line
            chunk_id = self._generate_chunk_id(file_path, content, chunk_start, chunk_end)
            chunks.append(CodeChunk(
                chunk_id=chunk_id,
                content=content,
                start_line=chunk_start,
                end_line=chunk_end,
                class_name=class_name,
                function_name=func_name
            ))

    def _chunk_remaining_lines(self, file_path: str, lines: List[str], chunked_lines: List[bool]) -> List[CodeChunk]:
        """
        Chunks contiguous unchunked lines together using sliding window.
        """
        chunks: List[CodeChunk] = []
        n = len(lines)
        i = 0
        
        while i < n:
            if chunked_lines[i]:
                i += 1
                continue
                
            # Find contiguous block of unchunked lines
            block_lines = []
            block_start = i + 1
            block_length = 0
            
            while i < n and not chunked_lines[i]:
                line = lines[i]
                chunked_lines[i] = True
                block_lines.append(line)
                block_length += len(line) + 1
                
                if block_length >= self.target_chunk_size:
                    # Commit this block
                    content = "\n".join(block_lines)
                    block_end = i + 1
                    chunk_id = self._generate_chunk_id(file_path, content, block_start, block_end)
                    chunks.append(CodeChunk(
                        chunk_id=chunk_id,
                        content=content,
                        start_line=block_start,
                        end_line=block_end
                    ))
                    
                    # Backtrack for overlap
                    overlap_size = 4
                    overlap_lines = block_lines[-overlap_size:] if len(block_lines) > overlap_size else []
                    
                    # Unmark overlap lines for the next chunk to include them
                    for j in range(max(0, i - len(overlap_lines) + 1), i + 1):
                        chunked_lines[j] = False
                        
                    break
                i += 1
            else:
                # End of file reached, flush remaining block
                if block_lines:
                    content = "\n".join(block_lines)
                    block_end = i
                    chunk_id = self._generate_chunk_id(file_path, content, block_start, block_end)
                    chunks.append(CodeChunk(
                        chunk_id=chunk_id,
                        content=content,
                        start_line=block_start,
                        end_line=block_end
                    ))
            i += 1
            
        return chunks

    def _generate_chunk_id(self, file_path: str, content: str, start_line: int, end_line: int) -> str:
        """
        Generates a unique deterministic hash for the chunk.
        """
        hasher = hashlib.sha256()
        hasher.update(file_path.encode("utf8"))
        hasher.update(content.encode("utf8"))
        hasher.update(f"{start_line}:{end_line}".encode("utf8"))
        return hasher.hexdigest()
