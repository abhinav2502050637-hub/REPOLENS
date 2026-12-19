"""AST-aware (tree-sitter) and overlapping line-based code chunkers."""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import PurePosixPath
from tree_sitter import Node, Parser
from tree_sitter_language_pack import get_language


@lru_cache(maxsize=8)
def _get_parser(lang_name: str) -> Parser:
    return Parser(get_language(lang_name))

AST_EXTENSION_MAP: dict[str, str] = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".ts": "typescript",
    ".tsx": "tsx",
}

LINE_CHUNK_SIZE = 80
LINE_CHUNK_OVERLAP = 15
MAX_AST_CHUNK_LINES = 160
CLASS_SPLIT_THRESHOLD = 90


@dataclass(slots=True)
class ChunkData:
    """Single code chunk with exact 1-based inclusive line numbers."""

    file_path: str
    start_line: int
    end_line: int
    symbol_name: str | None
    content: str


def _node_end_line_1based(node: Node) -> int:
    """Convert tree-sitter 0-based end_point to 1-based inclusive line number."""
    end_row, end_col = node.end_point
    start_row, _ = node.start_point
    if end_col == 0 and end_row > start_row:
        return end_row
    return end_row + 1


def _extract_identifier(node: Node, source_bytes: bytes) -> str | None:
    """Extract a human-readable identifier name from an AST declaration node."""
    name_node = node.child_by_field_name("name")
    if name_node is not None:
        return source_bytes[name_node.start_byte : name_node.end_byte].decode(
            "utf-8", errors="replace"
        )
    if node.type in {"lexical_declaration", "variable_declaration"}:
        for child in node.children:
            if child.type == "variable_declarator":
                var_name = child.child_by_field_name("name")
                if var_name is not None:
                    return source_bytes[var_name.start_byte : var_name.end_byte].decode(
                        "utf-8", errors="replace"
                    )
    return None


def _is_js_function_variable(node: Node) -> bool:
    """Return True if a JS/TS variable declaration initializes a function/arrow."""
    for child in node.children:
        if child.type == "variable_declarator":
            value = child.child_by_field_name("value")
            if value is not None and value.type in {
                "arrow_function",
                "function_expression",
                "function",
                "generator_function",
            }:
                return True
    return False


def _slice_lines(lines: list[str], start_line: int, end_line: int) -> str:
    """Slice 1-based inclusive line range from splitlines list."""
    return "\n".join(lines[start_line - 1 : end_line])


def chunk_by_lines(
    file_path: str,
    lines: list[str],
    start_offset: int = 1,
    symbol_name: str | None = None,
    chunk_size: int = LINE_CHUNK_SIZE,
    overlap: int = LINE_CHUNK_OVERLAP,
) -> list[ChunkData]:
    """Split lines into overlapping chunks with exact 1-based line numbers."""
    total = len(lines)
    if total == 0:
        return []

    step = max(1, chunk_size - overlap)
    chunks: list[ChunkData] = []
    idx = 0
    while idx < total:
        end_idx = min(total, idx + chunk_size)
        snippet = "\n".join(lines[idx:end_idx])
        if snippet.strip():
            chunks.append(
                ChunkData(
                    file_path=file_path,
                    start_line=start_offset + idx,
                    end_line=start_offset + end_idx - 1,
                    symbol_name=symbol_name,
                    content=snippet,
                )
            )
        if end_idx >= total:
            break
        idx += step
    return chunks


def _emit_range_or_split(
    file_path: str,
    lines: list[str],
    start_line: int,
    end_line: int,
    symbol_name: str | None,
) -> list[ChunkData]:
    """Emit a single chunk for a symbol or split oversized symbols cleanly."""
    span = end_line - start_line + 1
    if span <= MAX_AST_CHUNK_LINES:
        content = _slice_lines(lines, start_line, end_line)
        if not content.strip():
            return []
        return [
            ChunkData(
                file_path=file_path,
                start_line=start_line,
                end_line=end_line,
                symbol_name=symbol_name,
                content=content,
            )
        ]
    sub_lines = lines[start_line - 1 : end_line]
    return chunk_by_lines(
        file_path=file_path,
        lines=sub_lines,
        start_offset=start_line,
        symbol_name=symbol_name,
    )


def _collect_python_chunks(
    file_path: str,
    root: Node,
    lines: list[str],
    source_bytes: bytes,
) -> list[ChunkData]:
    """Extract Python class and function chunks with decorator boundaries."""
    chunks: list[ChunkData] = []

    def visit(node: Node, class_prefix: str | None = None, outer_start: int | None = None) -> None:
        if node.type == "decorated_definition":
            start = node.start_point[0] + 1
            defn = node.child_by_field_name("definition")
            if defn is not None:
                visit(defn, class_prefix=class_prefix, outer_start=start)
            return

        if node.type in {"function_definition", "async_function_definition"}:
            name = _extract_identifier(node, source_bytes) or "<anonymous>"
            full_name = f"{class_prefix}.{name}" if class_prefix else name
            start = outer_start or (node.start_point[0] + 1)
            end = _node_end_line_1based(node)
            chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
            return

        if node.type == "class_definition":
            name = _extract_identifier(node, source_bytes) or "<class>"
            full_name = f"{class_prefix}.{name}" if class_prefix else name
            start = outer_start or (node.start_point[0] + 1)
            end = _node_end_line_1based(node)
            if (end - start + 1) <= CLASS_SPLIT_THRESHOLD:
                chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
                return

            body = node.child_by_field_name("body")
            method_chunks_before = len(chunks)
            first_member_start: int | None = None
            if body is not None:
                for child in body.children:
                    if child.type in {
                        "decorated_definition",
                        "function_definition",
                        "async_function_definition",
                        "class_definition",
                    }:
                        if first_member_start is None:
                            first_member_start = child.start_point[0] + 1
                        visit(child, class_prefix=full_name)

            if len(chunks) == method_chunks_before:
                chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
            elif first_member_start is not None and first_member_start > start:
                header_end = first_member_start - 1
                header_text = _slice_lines(lines, start, header_end)
                if header_text.strip():
                    chunks.extend(
                        _emit_range_or_split(file_path, lines, start, header_end, full_name)
                    )
            return

        for child in node.children:
            visit(child, class_prefix=class_prefix)

    for child in root.children:
        visit(child)
    return chunks


def _collect_js_ts_chunks(
    file_path: str,
    root: Node,
    lines: list[str],
    source_bytes: bytes,
) -> list[ChunkData]:
    """Extract JS/TS/JSX/TSX functions, classes, methods, and exported components."""
    chunks: list[ChunkData] = []

    def visit(node: Node, class_prefix: str | None = None, outer_start: int | None = None) -> None:
        if node.type == "export_statement":
            start = node.start_point[0] + 1
            decl = node.child_by_field_name("declaration")
            if decl is not None:
                visit(decl, class_prefix=class_prefix, outer_start=start)
                return

        if node.type in {
            "function_declaration",
            "generator_function_declaration",
            "method_definition",
            "interface_declaration",
            "type_alias_declaration",
        }:
            name = _extract_identifier(node, source_bytes) or "<anonymous>"
            full_name = f"{class_prefix}.{name}" if class_prefix else name
            start = outer_start or (node.start_point[0] + 1)
            end = _node_end_line_1based(node)
            chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
            return

        if node.type in {"lexical_declaration", "variable_declaration"} and _is_js_function_variable(node):
            name = _extract_identifier(node, source_bytes) or "<anonymous>"
            full_name = f"{class_prefix}.{name}" if class_prefix else name
            start = outer_start or (node.start_point[0] + 1)
            end = _node_end_line_1based(node)
            chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
            return

        if node.type == "class_declaration":
            name = _extract_identifier(node, source_bytes) or "<class>"
            full_name = f"{class_prefix}.{name}" if class_prefix else name
            start = outer_start or (node.start_point[0] + 1)
            end = _node_end_line_1based(node)
            if (end - start + 1) <= CLASS_SPLIT_THRESHOLD:
                chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
                return

            body = node.child_by_field_name("body")
            before_count = len(chunks)
            first_member_start: int | None = None
            if body is not None:
                for child in body.children:
                    if child.type == "method_definition":
                        if first_member_start is None:
                            first_member_start = child.start_point[0] + 1
                        visit(child, class_prefix=full_name)

            if len(chunks) == before_count:
                chunks.extend(_emit_range_or_split(file_path, lines, start, end, full_name))
            elif first_member_start is not None and first_member_start > start:
                header_end = first_member_start - 1
                if _slice_lines(lines, start, header_end).strip():
                    chunks.extend(
                        _emit_range_or_split(file_path, lines, start, header_end, full_name)
                    )
            return

        for child in node.children:
            visit(child, class_prefix=class_prefix)

    for child in root.children:
        visit(child)
    return chunks


def _fill_uncovered_gaps(
    file_path: str,
    lines: list[str],
    ast_chunks: list[ChunkData],
) -> list[ChunkData]:
    """Capture module-level code outside extracted AST symbols (imports, routes, config)."""
    total_lines = len(lines)
    covered = [False] * (total_lines + 1)
    for chunk in ast_chunks:
        for ln in range(max(1, chunk.start_line), min(total_lines, chunk.end_line) + 1):
            covered[ln] = True

    gap_chunks: list[ChunkData] = []
    idx = 1
    while idx <= total_lines:
        if covered[idx]:
            idx += 1
            continue
        gap_start = idx
        while idx <= total_lines and not covered[idx]:
            idx += 1
        gap_end = idx - 1
        gap_lines = lines[gap_start - 1 : gap_end]
        if any(line.strip() for line in gap_lines):
            gap_chunks.extend(
                chunk_by_lines(
                    file_path=file_path,
                    lines=gap_lines,
                    start_offset=gap_start,
                    symbol_name=None,
                )
            )

    combined = ast_chunks + gap_chunks
    combined.sort(key=lambda c: (c.start_line, c.end_line))
    return combined


def chunk_file(file_path: str, content: str) -> list[ChunkData]:
    """Chunk a source file using tree-sitter for Python/JS/TS or overlapping line windows."""
    if not content.strip():
        return []

    lines = content.splitlines()
    ext = PurePosixPath(file_path).suffix.lower()
    lang_name = AST_EXTENSION_MAP.get(ext)

    if lang_name is None:
        return chunk_by_lines(file_path=file_path, lines=lines)

    try:
        parser = _get_parser(lang_name)
        source_bytes = content.encode("utf-8")
        tree = parser.parse(source_bytes)
        if lang_name == "python":
            ast_chunks = _collect_python_chunks(file_path, tree.root_node, lines, source_bytes)
        else:
            ast_chunks = _collect_js_ts_chunks(file_path, tree.root_node, lines, source_bytes)

        if not ast_chunks:
            return chunk_by_lines(file_path=file_path, lines=lines)
        return _fill_uncovered_gaps(file_path, lines, ast_chunks)
    except Exception:
        return chunk_by_lines(file_path=file_path, lines=lines)
