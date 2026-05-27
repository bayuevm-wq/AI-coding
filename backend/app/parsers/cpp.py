from typing import List, Optional
import tree_sitter_cpp as tscpp
from tree_sitter import Node, Language
from app.parsers.base import BaseParser, ParsedDefinition, ParsedImport, ParserResult

class CppParser(BaseParser):
    def __init__(self):
        lang = Language(tscpp.language())
        super().__init__("cpp", lang)

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
        node_type = node.type

        # Class/Struct
        if node_type in ("class_specifier", "struct_specifier"):
            name_node = node.child_by_field_name("name")
            class_name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownClass"
            
            docstring = self._get_docstring(node, code_bytes)
            
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.classes.append(ParsedDefinition(
                name=class_name,
                type="class" if node_type == "class_specifier" else "struct",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=parent.child_by_field_name("name").text.decode("utf8") if (parent and parent.type in ("class_specifier", "struct_specifier")) else None
            ))
            
            for child in node.children:
                self._walk_node(child, code_bytes, code_str, result, node)
            return

        # Function definition
        elif node_type == "function_definition":
            # For functions in C++, the name is nested inside the declarator.
            # Declarator is typically a function_declarator, and its declarator can be an identifier.
            declarator = node.child_by_field_name("declarator")
            func_name = "unknown_func"
            if declarator:
                # Resolve nested declarator to get name
                name_node = declarator
                while name_node and name_node.type not in ("identifier", "field_identifier", "destructor_name"):
                    # Check nested children
                    nested = name_node.child_by_field_name("declarator")
                    if nested:
                        name_node = nested
                    else:
                        # Fallback, search for identifier
                        found = False
                        for c in name_node.children:
                            if c.type in ("identifier", "field_identifier"):
                                name_node = c
                                found = True
                                break
                        if not found:
                            break
                if name_node:
                    func_name = self._get_node_text(name_node, code_bytes)

            docstring = self._get_docstring(node, code_bytes)
            
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            parent_name = None
            if parent and parent.type in ("class_specifier", "struct_specifier"):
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
            return

        # Preprocessor Includes (#include <vector> or #include "my_header.h")
        elif node_type == "preproc_include":
            raw_text = self._get_node_text(node, code_bytes)
            path_node = node.child_by_field_name("path")
            if path_node:
                include_path = self._get_node_text(path_node, code_bytes).strip('<>"')
                result.imports.append(ParsedImport(name=include_path, symbols=[], raw_text=raw_text))
                result.dependencies.append(include_path)

        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, parent)

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        """
        Check for comment block directly preceding the node.
        """
        prev = node.prev_sibling
        if prev and prev.type == "comment":
            comment_text = self._get_node_text(prev, code_bytes)
            # Remove comment slashes or block comment stars
            lines = comment_text.splitlines()
            cleaned = []
            for line in lines:
                line = line.strip()
                if line.startswith("//"):
                    line = line[2:]
                elif line.startswith("/*"):
                    line = line[2:]
                elif line.endswith("*/"):
                    line = line[:-2]
                if line.startswith("*"):
                    line = line[1:]
                cleaned.append(line.strip())
            return "\n".join(filter(None, cleaned)).strip()
        return None
