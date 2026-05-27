from pathlib import Path
from typing import Optional, Dict
from app.parsers.base import BaseParser
from app.parsers.python import PythonParser
from app.parsers.javascript import JavascriptParser
from app.parsers.cpp import CppParser
from app.parsers.go import GoParser
from app.parsers.rust import RustParser
from app.core.logging import logger

_parser_cache: Dict[str, BaseParser] = {}

def get_parser_for_file(file_path: str) -> Optional[BaseParser]:
    """
    Returns the appropriate Tree-sitter parser instance based on the file extension.
    Caches parser instances to avoid redundant initialization.
    """
    ext = Path(file_path).suffix.lower()
    
    if ext == ".py":
        if "python" not in _parser_cache:
            _parser_cache["python"] = PythonParser()
        return _parser_cache["python"]
        
    elif ext in (".js", ".jsx"):
        if "javascript" not in _parser_cache:
            _parser_cache["javascript"] = JavascriptParser(is_typescript=False)
        return _parser_cache["javascript"]
        
    elif ext in (".ts", ".tsx"):
        if "typescript" not in _parser_cache:
            _parser_cache["typescript"] = JavascriptParser(is_typescript=True)
        return _parser_cache["typescript"]
        
    elif ext in (".cpp", ".hpp", ".c", ".h", ".cc"):
        if "cpp" not in _parser_cache:
            _parser_cache["cpp"] = CppParser()
        return _parser_cache["cpp"]
        
    elif ext == ".go":
        if "go" not in _parser_cache:
            _parser_cache["go"] = GoParser()
        return _parser_cache["go"]
        
    elif ext == ".rs":
        if "rust" not in _parser_cache:
            _parser_cache["rust"] = RustParser()
        return _parser_cache["rust"]
        
    return None
