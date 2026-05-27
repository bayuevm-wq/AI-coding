from typing import List, Optional
import tree_sitter_go as tsgo
from tree_sitter import Node, Language
from app.parsers.base import BaseParser, ParsedDefinition, ParsedImport, ParserResult

class GoParser(BaseParser):
    def __init__(self):
        lang = Language(tsgo.language())
        super().__init__("go", lang)

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
        node_type = node.type

        # Struct/Interface Type declarations in Go
        # type MyStruct struct { ... }
        if node_type == "type_spec":
            name_node = node.child_by_field_name("name")
            struct_name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownType"
            
            # Check if it's a struct or interface
            type_node = node.child_by_field_name("type")
            is_struct_or_interface = type_node and type_node.type in ("struct_type", "interface_type")
            
            if is_struct_or_interface:
                docstring = self._get_docstring(node, code_bytes)
                start_line = node.start_point[0] + 1
                end_line = node.end_point[0] + 1
                content = self._get_node_text(node, code_bytes)
                
                result.classes.append(ParsedDefinition(
                    name=struct_name,
                    type="struct" if type_node.type == "struct_type" else "interface",
                    start_line=start_line,
                    end_line=end_line,
                    content=content,
                    docstring=docstring,
                    parent_name=None
                ))

        # Function Declarations
        elif node_type == "function_declaration":
            name_node = node.child_by_field_name("name")
            func_name = self._get_node_text(name_node, code_bytes) if name_node else "unknown_func"
            
            docstring = self._get_docstring(node, code_bytes)
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.functions.append(ParsedDefinition(
                name=func_name,
                type="function",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=None
            ))

        # Method Declarations: func (r *Receiver) MyMethod() { ... }
        elif node_type == "method_declaration":
            name_node = node.child_by_field_name("name")
            func_name = self._get_node_text(name_node, code_bytes) if name_node else "unknown_func"
            
            # Extract receiver name (parent struct)
            receiver_node = node.child_by_field_name("receiver")
            receiver_type = None
            if receiver_node:
                # receiver is (r *Receiver) or (r Receiver)
                # Find type identifier inside parameter list
                for child in receiver_node.children:
                    if child.type == "parameter_declaration":
                        type_node = child.child_by_field_name("type")
                        if type_node:
                            # Might be pointer type (*Receiver) or identifier (Receiver)
                            type_text = self._get_node_text(type_node, code_bytes)
                            receiver_type = type_text.replace("*", "").strip()

            docstring = self._get_docstring(node, code_bytes)
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.functions.append(ParsedDefinition(
                name=func_name,
                type="method",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=receiver_type
            ))

        # Imports
        elif node_type == "import_spec":
            raw_text = self._get_node_text(node, code_bytes)
            path_node = node.child_by_field_name("path")
            if path_node:
                import_path = self._get_node_text(path_node, code_bytes).strip('"')
                result.imports.append(ParsedImport(name=import_path, symbols=[], raw_text=raw_text))
                result.dependencies.append(import_path)

        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, parent)

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        # In Go, docstrings are comment blocks right before the declaration.
        # Often the parent node (e.g. type_declaration, type_spec) holds the comments,
        # or we check the previous sibling.
        prev = node.prev_sibling
        if not prev and node.parent:
            prev = node.parent.prev_sibling
            
        if prev and prev.type in ("comment", "comment_list"):
            comment_text = self._get_node_text(prev, code_bytes)
            lines = comment_text.splitlines()
            cleaned = []
            for line in lines:
                line = line.strip()
                if line.startswith("//"):
                    line = line[2:]
                cleaned.append(line.strip())
            return "\n".join(filter(None, cleaned)).strip()
        return None
