from typing import List, Optional
import tree_sitter_python as tspython
from tree_sitter import Node, Language
from app.parsers.base import BaseParser, ParsedDefinition, ParsedImport, ParserResult

class PythonParser(BaseParser):
    def __init__(self):
        lang = Language(tspython.language())
        super().__init__("python", lang)

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
        node_type = node.type

        if node_type == "class_definition":
            # Extract class name
            name_node = node.child_by_field_name("name")
            class_name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownClass"
            
            # Extract docstring
            docstring = self._get_docstring(node, code_bytes)
            
            # Create definition
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.classes.append(ParsedDefinition(
                name=class_name,
                type="class",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=parent.child_by_field_name("name").text.decode("utf8") if (parent and parent.type == "class_definition") else None
            ))
            
            # Continue traversal to find methods, passing this class as context
            for child in node.children:
                self._walk_node(child, code_bytes, code_str, result, node)
            return

        elif node_type == "function_definition":
            # Extract function name
            name_node = node.child_by_field_name("name")
            func_name = self._get_node_text(name_node, code_bytes) if name_node else "unknown_func"
            
            docstring = self._get_docstring(node, code_bytes)
            
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            parent_name = None
            if parent and parent.type == "class_definition":
                p_name_node = parent.child_by_field_name("name")
                if p_name_node:
                    parent_name = self._get_node_text(p_name_node, code_bytes)
            
            result.functions.append(ParsedDefinition(
                name=func_name,
                type="method" if parent_name else "function",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=parent_name
            ))
            
            # Functions can have inner functions, but usually we don't recurse deep inside function bodies for indexing
            return

        elif node_type == "import_statement":
            # e.g., import os, sys
            raw_text = self._get_node_text(node, code_bytes)
            # Find identifiers in children
            names = []
            for child in node.children:
                if child.type == "dotted_name":
                    names.append(self._get_node_text(child, code_bytes))
            for name in names:
                result.imports.append(ParsedImport(name=name, symbols=[], raw_text=raw_text))
                result.dependencies.append(name.split(".")[0])

        elif node_type == "import_from_statement":
            # e.g., from os import path
            raw_text = self._get_node_text(node, code_bytes)
            module_name = ""
            dotted_node = node.child_by_field_name("module_name")
            if dotted_node:
                module_name = self._get_node_text(dotted_node, code_bytes)
            
            symbols = []
            # Look for imported names or identifiers in the import list
            for child in node.children:
                if child.type == "import_list":
                    for subchild in child.children:
                        if subchild.type in ("dotted_name", "aliased_import", "identifier"):
                            symbols.append(self._get_node_text(subchild, code_bytes))
                elif child.type == "dotted_name" and child != dotted_node:
                    symbols.append(self._get_node_text(child, code_bytes))
                elif child.type == "identifier" and child != dotted_node:
                    symbols.append(self._get_node_text(child, code_bytes))

            if module_name:
                result.imports.append(ParsedImport(name=module_name, symbols=symbols, raw_text=raw_text))
                result.dependencies.append(module_name.split(".")[0])

        # Traverse children
        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, parent)

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        """
        Helper to find python docstring under a function or class.
        In tree-sitter, the body is a `block` node, and the first child of block is typically an `expression_statement` with a `string`.
        """
        body_node = node.child_by_field_name("body")
        if not body_node or len(body_node.children) == 0:
            return None
        
        first_stmt = body_node.children[0]
        if first_stmt.type == "expression_statement":
            str_node = first_stmt.children[0]
            if str_node.type == "string":
                doc = self._get_node_text(str_node, code_bytes)
                # Strip quotes (triple or single)
                for quote in ('"""', "'''", '"', "'"):
                    if doc.startswith(quote) and doc.endswith(quote):
                        return doc[len(quote):-len(quote)].strip()
                return doc.strip()
        return None
