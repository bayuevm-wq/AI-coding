import re
from typing import List, Optional
import tree_sitter_javascript as tsjs
import tree_sitter_typescript as tsts
from tree_sitter import Node, Language
from app.parsers.base import BaseParser, ParsedDefinition, ParsedImport, ParserResult

class JavascriptParser(BaseParser):
    def __init__(self, is_typescript: bool = False):
        if is_typescript:
            lang = Language(tsts.language())
            super().__init__("typescript", lang)
        else:
            lang = Language(tsjs.language())
            super().__init__("javascript", lang)

    def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
        node_type = node.type

        # Class or Interface
        if node_type in ("class_declaration", "class", "interface_declaration"):
            name_node = node.child_by_field_name("name")
            class_name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownClass"
            
            docstring = self._get_docstring(node, code_bytes)
            
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            result.classes.append(ParsedDefinition(
                name=class_name,
                type="interface" if node_type == "interface_declaration" else "class",
                start_line=start_line,
                end_line=end_line,
                content=content,
                docstring=docstring,
                parent_name=parent.child_by_field_name("name").text.decode("utf8") if (parent and parent.type in ("class_declaration", "interface_declaration")) else None
            ))
            
            for child in node.children:
                self._walk_node(child, code_bytes, code_str, result, node)
            return

        # Function or Method
        elif node_type in ("function_declaration", "method_definition", "generator_function_declaration"):
            name_node = node.child_by_field_name("name")
            func_name = self._get_node_text(name_node, code_bytes) if name_node else "unknown_func"
            
            docstring = self._get_docstring(node, code_bytes)
            
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            content = self._get_node_text(node, code_bytes)
            
            parent_name = None
            if parent and parent.type in ("class_declaration", "class", "interface_declaration"):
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

        # ES6 Import Statements
        elif node_type == "import_statement":
            raw_text = self._get_node_text(node, code_bytes)
            
            # Find the source (from where it is imported)
            source_node = node.child_by_field_name("source")
            module_name = ""
            if source_node:
                module_name = self._get_node_text(source_node, code_bytes).strip("'\"")
            
            # Find imported symbols
            symbols = []
            for child in node.children:
                if child.type == "import_clause":
                    # Look inside naming nodes, e.g., named_imports { A, B } or namespace_import * as A
                    for subchild in child.children:
                        if subchild.type == "named_imports":
                            for specifier in subchild.children:
                                if specifier.type == "import_specifier":
                                    # Extract local name if aliased, otherwise import name
                                    # For simplicity, extract all identifier node texts
                                    for ident in specifier.children:
                                        if ident.type == "identifier":
                                            symbols.append(self._get_node_text(ident, code_bytes))
                        elif subchild.type == "identifier":  # Default import
                            symbols.append(self._get_node_text(subchild, code_bytes))
                        elif subchild.type == "namespace_import":
                            symbols.append(self._get_node_text(subchild, code_bytes))

            if module_name:
                # Deduplicate symbols
                symbols = list(set(symbols))
                result.imports.append(ParsedImport(name=module_name, symbols=symbols, raw_text=raw_text))
                result.dependencies.append(module_name)

        # CommonJS require statement (const x = require('y'))
        elif node_type == "call_expression":
            function_node = node.child_by_field_name("function")
            if function_node and self._get_node_text(function_node, code_bytes) == "require":
                arguments_node = node.child_by_field_name("arguments")
                if arguments_node and len(arguments_node.children) > 1:
                    # Arg is typically the first argument string
                    arg_node = arguments_node.children[1] # children[0] is '('
                    if arg_node.type == "string":
                        module_name = self._get_node_text(arg_node, code_bytes).strip("'\"")
                        raw_text = self._get_node_text(node, code_bytes)
                        result.imports.append(ParsedImport(name=module_name, symbols=[], raw_text=raw_text))
                        result.dependencies.append(module_name)

        for child in node.children:
            self._walk_node(child, code_bytes, code_str, result, parent)

    def _get_docstring(self, node: Node, code_bytes: bytes) -> Optional[str]:
        """
        Extract JSDoc comments located directly above the node.
        Tree-sitter doesn't place comments under the node's body, but rather as sibling nodes prior to it.
        We can check the node's previous sibling.
        """
        prev = node.prev_sibling
        if prev and prev.type == "comment":
            comment_text = self._get_node_text(prev, code_bytes)
            if comment_text.startswith("/**"):
                # Clean up JSDoc stars
                lines = comment_text.splitlines()
                cleaned_lines = []
                for line in lines:
                    line = line.strip()
                    # Strip leading /**, *, or */
                    if line.startswith("/**"):
                        line = line[3:]
                    elif line.endswith("*/"):
                        line = line[:-2]
                    if line.startswith("*"):
                        line = line[1:]
                    cleaned_lines.append(line.strip())
                return "\n".join(filter(None, cleaned_lines)).strip()
            return comment_text.replace("//", "").strip()
        return None
