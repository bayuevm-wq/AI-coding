import pytest
from app.indexing.chunker import SemanticChunker
from app.parsers.python import PythonParser

def test_semantic_chunker_segmentation():
    code_content = """# Module comment
import sys

class ModelA:
    def __init__(self):
        self.val = 1
        
    def do_action(self):
        print("action")

class ModelB:
    def execute(self):
        return 42
"""
    parser = PythonParser()
    parse_result = parser.parse(code_content)
    
    # Instantiate chunker with small size to trigger multiple chunks
    chunker = SemanticChunker(target_chunk_size=100, chunk_overlap=10)
    chunks = chunker.chunk_file("test_model.py", code_content, parse_result)
    
    assert len(chunks) >= 2
    
    # Verify we extracted class/function context in chunks
    model_a_chunks = [c for c in chunks if c.class_name == "ModelA"]
    assert len(model_a_chunks) > 0
    
    model_b_chunks = [c for c in chunks if c.class_name == "ModelB"]
    assert len(model_b_chunks) > 0
    
    # Assert line ranges are positive and logical
    for chunk in chunks:
        assert chunk.start_line > 0
        assert chunk.end_line >= chunk.start_line
        assert chunk.content != ""
