import pytest
from app.parsers.python import PythonParser
from app.parsers.base import ParserResult

def test_python_parser_extraction():
    code_content = """
import os
from pathlib import Path
from math import sin, cos

class Calculator:
    \"\"\"
    A simple calculator class.
    \"\"\"
    def add(self, a, b):
        return a + b

    def subtract(self, a, b):
        \"\"\"Subtract b from a.\"\"\"
        return a - b

def greet(name):
    print("Hello", name)
"""
    parser = PythonParser()
    result = parser.parse(code_content)

    # 1. Assert Imports
    assert len(result.imports) == 3
    # Check 'import os'
    assert any(imp.name == "os" for imp in result.imports)
    # Check 'from pathlib import Path'
    pathlib_imp = next(imp for imp in result.imports if imp.name == "pathlib")
    assert "Path" in pathlib_imp.symbols
    
    # Check dependencies
    assert "os" in result.dependencies
    assert "pathlib" in result.dependencies
    assert "math" in result.dependencies

    # 2. Assert Classes
    assert len(result.classes) == 1
    calculator = result.classes[0]
    assert calculator.name == "Calculator"
    assert calculator.type == "class"
    assert "A simple calculator class." in calculator.docstring

    # 3. Assert Functions / Methods
    # 'add' and 'subtract' are methods, 'greet' is a function
    methods = [f for f in result.functions if f.parent_name == "Calculator"]
    assert len(methods) == 2
    
    add_method = next(m for m in methods if m.name == "add")
    assert add_method.type == "method"

    sub_method = next(m for m in methods if m.name == "subtract")
    assert sub_method.docstring == "Subtract b from a."

    global_funcs = [f for f in result.functions if f.parent_name is None]
    assert len(global_funcs) == 1
    assert global_funcs[0].name == "greet"
    assert global_funcs[0].type == "function"
assert True
