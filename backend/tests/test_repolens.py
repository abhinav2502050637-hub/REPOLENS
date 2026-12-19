"""Unit and FastAPI route tests for RepoLens backend."""

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.db import get_db
from app.main import app
from app.schemas import RagResponse
from app.services.chunker import chunk_file
from app.services.ingestor import build_ascii_tree, parse_github_url, should_include_path


def test_parse_github_url_variants() -> None:
    assert parse_github_url("https://github.com/fastapi/fastapi") == ("fastapi", "fastapi", None)
    assert parse_github_url("https://github.com/tiangolo/sqlmodel.git") == ("tiangolo", "sqlmodel", None)
    assert parse_github_url("https://github.com/vercel/next.js/tree/canary") == (
        "vercel",
        "next.js",
        "canary",
    )


def test_should_include_path_filters_ignored_and_large_files() -> None:
    assert should_include_path("backend/app/main.py", 1200) is True
    assert should_include_path("node_modules/react/index.js", 500) is False
    assert should_include_path(".git/HEAD", 50) is False
    assert should_include_path("dist/bundle.js", 500) is False
    assert should_include_path("build/output.txt", 500) is False
    assert should_include_path("app/__pycache__/main.cpython-314.pyc", 500) is False
    assert should_include_path("frontend/package-lock.json", 500) is False
    assert should_include_path("yarn.lock", 500) is False
    assert should_include_path("uv.lock", 500) is False
    assert should_include_path("assets/logo.png", 500) is False
    assert should_include_path("docs/big.md", 250 * 1024) is False


def test_build_ascii_tree() -> None:
    tree = build_ascii_tree(["README.md", "src/main.py", "src/utils/helpers.py"])
    assert "src/" in tree
    assert "main.py" in tree
    assert "helpers.py" in tree
    assert "README.md" in tree


def test_python_tree_sitter_ast_chunking_exact_lines() -> None:
    source = (
        "import os\n"
        "\n"
        "@app.get('/health')\n"
        "async def health():\n"
        "    return {'ok': True}\n"
        "\n"
        "class AuthService:\n"
        "    def verify(self, token: str) -> bool:\n"
        "        return bool(token)\n"
    )
    chunks = chunk_file("backend/app/auth.py", source)
    symbols = {c.symbol_name: (c.start_line, c.end_line) for c in chunks if c.symbol_name}
    assert symbols["health"] == (3, 5)
    assert symbols["AuthService"] == (7, 9)
    assert any(c.start_line == 1 and "import os" in c.content for c in chunks)


def test_typescript_tree_sitter_ast_chunking_exact_lines() -> None:
    source = (
        "export interface User {\n"
        "  id: string;\n"
        "}\n"
        "\n"
        "export function getUser(id: string): User {\n"
        "  return { id };\n"
        "}\n"
        "\n"
        "const formatName = (name: string) => name.trim();\n"
    )
    chunks = chunk_file("src/users.ts", source)
    symbols = {c.symbol_name: (c.start_line, c.end_line) for c in chunks if c.symbol_name}
    assert symbols["User"] == (1, 3)
    assert symbols["getUser"] == (5, 7)
    assert symbols["formatName"] == (9, 9)


def test_line_chunking_overlap_for_markdown() -> None:
    lines = [f"Line {i}" for i in range(1, 181)]
    chunks = chunk_file("README.md", "\n".join(lines))
    assert len(chunks) == 3
    assert (chunks[0].start_line, chunks[0].end_line) == (1, 80)
    assert (chunks[1].start_line, chunks[1].end_line) == (66, 145)
    assert (chunks[2].start_line, chunks[2].end_line) == (131, 180)
    assert all(c.symbol_name is None for c in chunks)


def test_rag_response_schema() -> None:
    payload = {
        "answer_markdown": "Authentication is verified in `verify`.",
        "citations": [
            {
                "file_path": "backend/app/auth.py",
                "start_line": 7,
                "end_line": 9,
                "reason": "Defines AuthService.verify",
            }
        ],
    }
    parsed = RagResponse.model_validate(payload)
    assert len(parsed.citations) == 1
    assert parsed.citations[0].start_line == 7


def test_api_routes_with_mock_db(monkeypatch) -> None:
    repo_id = uuid.uuid4()
    fake_repo = SimpleNamespace(
        id=repo_id,
        github_url="https://github.com/octocat/Hello-World",
        owner="octocat",
        repo_name="Hello-World",
        default_branch="main",
        file_tree="└── README.md",
        status="ready",
        error_message=None,
        created_at=datetime.now(timezone.utc),
    )

    class FakeResult:
        def __init__(self, items, scalar=0):
            self._items = items
            self._scalar = scalar

        def scalars(self):
            return SimpleNamespace(all=lambda: self._items)

        def scalar_one(self):
            return self._scalar

    class FakeSession:
        async def get(self, model, pk):
            return fake_repo if pk == repo_id else None

        async def execute(self, stmt):
            sql = str(stmt)
            if "count(" in sql.lower():
                return FakeResult([], scalar=1)
            return FakeResult(["README.md"])

    async def override_get_db():
        yield FakeSession()

    async def noop_init_db():
        return None

    monkeypatch.setattr("app.main.init_db", noop_init_db)
    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestClient(app) as client:
            health = client.get("/api/health")
            assert health.status_code == 200
            assert health.json() == {"status": "ok"}

            repo_res = client.get(f"/api/repos/{repo_id}")
            assert repo_res.status_code == 200
            body = repo_res.json()
            assert body["owner"] == "octocat"
            assert body["files"] == ["README.md"]
            assert body["chunk_count"] == 1

            bad_ingest = client.post(
                "/api/repos/ingest",
                json={"github_url": "https://gitlab.com/foo/bar"},
            )
            assert bad_ingest.status_code == 400
    finally:
        app.dependency_overrides.clear()
