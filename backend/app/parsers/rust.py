from typing import List, Optional
import tree_sitter_rust as tsrust
from tree_sitter import Node, Language
from app.parsers.base import BaseParser, ParsedDefinition, ParsedImport, ParserResult

class RustParser(BaseParser):
    def __init__(self):
        lang = Language(tsrust.language())
        super().__init__("rust", lang)

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
        node_type = node.type

        # Struct, Enum, Trait
        if node_type in ("struct_item", "enum_item", "trait_item"):
            name_node = node.child_by_field_name("name")
            name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownRustType"
            
            docstring = self._get_docstring(node, code_bytes)
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.classes.append(ParsedDefinition(
                name=name,
                type="struct" if node_type == "struct_item" else ("enum" if node_type == "enum_item" else "trait"),
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=None
            ))

        # Impl blocks: impl MyStruct { func ... }
        # We walk inside the impl block, passing the impl type name as parent name context
        elif node_type == "impl_item":
            # The type name being implemented is in the 'type' field
            type_node = node.child_by_field_name("type")
            impl_type = self._get_node_text(type_node, code_bytes) if type_node else None
            
            # Walk the body of the impl block
            body = node.child_by_field_name("body")
            if body:
                for child in body.children:
                    # Treat methods inside impl blocks
                    if child.type == "function_item":
                        self._parse_function(child, code_bytes, result, impl_type)
            return

        # Functions outside impl blocks
        elif node_type == "function_item":
            self._parse_function(node, code_bytes, result, None)
            return

        # Imports: use std::path::Path;
        elif node_type == "use_declaration":
            raw_text = self._get_node_text(node, code_bytes)
            # Find the path child node
            argument = node.child_by_field_name("argument")
            if argument:
                import_path = self._get_node_text(argument, code_bytes)
                result.imports.append(ParsedImport(name=import_path, symbols=[], raw_text=raw_text))
                result.dependencies.append(import_path.split("::")[0])

        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, parent)

    def _parse_function(self, node: Node, code_bytes: bytes, result: ParserResult, parent_struct: Optional[str] = None):
        name_node = node.child_by_field_name("name")
        func_name = self._get_node_text(name_node, code_bytes) if name_node else "unknown_func"
        
        docstring = self._get_docstring(node, code_bytes)
        start_line = node.start_point[0] + 1
        end_line = node.end_point[0] + 1
        content = self._get_node_text(node, code_bytes)
        
        result.functions.append(ParsedDefinition(
            name=func_name,
            type="method" if parent_struct else "function",
            start_line=start_line,
            end_line=end_line,
            content=content,
            docstring=docstring,
            parent_name=parent_struct
        ))

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        # Rust doc comments start with /// or //!
        # They will be represented as comment nodes preceding the declaration
        # Tree-sitter might have multiple sibling comment nodes
        comments = []
        curr = node.prev_sibling
        while curr and curr.type == "line_comment":
            comment_text = self._get_node_text(curr, code_bytes).strip()
            if comment_text.startswith("///") or comment_text.startswith("//!"):
                comments.insert(0, comment_text)
            curr = curr.prev_sibling
            
        if comments:
            cleaned = []
            for comment in comments:
                # remove leading /// or //!
                if comment.startswith("///"):
                    cleaned.append(comment[3:].strip())
                elif comment.startswith("//!"):
                    cleaned.append(comment[3:].strip())
            return "\n".join(cleaned).strip()
        return None
