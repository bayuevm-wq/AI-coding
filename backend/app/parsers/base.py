import os
from typing import List, Optional
from pydantic import BaseModel, Field
from tree_sitter import Node, Parser, Language
from app.core.logging import logger

class ParsedDefinition(BaseModel):
    name: str
    type: str  # "class", "function", "method", "interface", "struct"
    start_line: int
    end_line: int
    content: str
    docstring: Optional[str] = None
    parent_name: Optional[str] = None

class ParsedImport(BaseModel):
    name: str
    symbols: List[str] = Field(default_factory=list)
    raw_text: str

class ParserResult(BaseModel):
    language: str
    imports: List[ParsedImport] = Field(default_factory=list)
    classes: List[ParsedDefinition] = Field(default_factory=list)
    functions: List[ParsedDefinition] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)

class BaseParser:
    def __init__(self, language_name: str, language: Optional[Language] = None):
        self.language_name = language_name
        self.parser = None
        if language:
            try:
                self.parser = Parser(language)
            except Exception as e:
                logger.error(f"Failed to initialize tree-sitter parser for {language_name}: {e}")

    def parse(self, code: str) -> ParserResult:
        """
        Parses code string and returns code definitions, imports and dependencies.
        Can be overridden by language specific subclasses.
        """
        if not self.parser:
            return ParserResult(language=self.language_name)

        try:
            code_bytes = code.encode("utf8")
            tree = self.parser.parse(code_bytes)
            return self._analyze_tree(tree.root_node, code_bytes, code)
        except Exception as e:
            logger.error(f"Error parsing code in {self.language_name}: {e}")
            return ParserResult(language=self.language_name)

    def _analyze_tree(self, root_node: Node, code_bytes: bytes, code_str: str) -> ParserResult:
        """
        Default AST traversal. Should be overridden by language specific subclasses
        for precision parsing, but provides a fallback.
        """
        result = ParserResult(language=self.language_name)
        self._walk_node(root_node, code_bytes, code_str, result, None)
        return result

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node]):
        """
        Walks tree recursively. Subclasses will override or implement custom queries.
        """
        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, node)

    def _get_node_text(self, node: Node, code_bytes: bytes) -> str:
        """
        Extracts code text corresponding to a specific node.
        """
        return code_bytes[node.start_byte:node.end_byte].decode("utf8", errors="replace")

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        """
        Base docstring extractor.
        """
        return None
