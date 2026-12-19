"""GitHub repository ingestion, filtering, ASCII tree building, and batch embedding."""

import asyncio
import logging
import re
from collections import OrderedDict
from pathlib import PurePosixPath
from urllib.parse import urlparse
from uuid import UUID

import httpx
from google import genai 
from google.genai import types
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import async_session_factory
from app.models import CodeChunk, Repository
from app.services.chunker import ChunkData, chunk_file

logger = logging.getLogger(__name__)

IGNORED_DIRS = {
    ".git",
    "node_modules",
    "dist",
    "build",
    "__pycache__",
    ".venv",
    "venv",
    ".next",
    ".nuxt",
    ".cache",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
}

IGNORED_FILENAMES = {
    "package-lock.json",
    "yarn.lock",
    "uv.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "cargo.lock",
    "composer.lock",
    "gemfile.lock",
    ".ds_store",
    "thumbs.db",
}

IGNORED_EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".ico",
    ".bmp",
    ".tiff",
    ".avif",
    ".pdf",
    ".zip",
    ".tar",
    ".gz",
    ".bz2",
    ".xz",
    ".7z",
    ".rar",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".mp3",
    ".mp4",
    ".wav",
    ".ogg",
    ".webm",
    ".avi",
    ".mov",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
    ".bin",
    ".dat",
    ".pyc",
    ".pyo",
    ".class",
    ".jar",
    ".wasm",
    ".sqlite",
    ".db",
    ".lock",
}

MAX_CACHED_FILES = 1500
_file_cache: OrderedDict[tuple[str, str], str] = OrderedDict()


def _cache_put(repo_id: UUID, path: str, content: str) -> None:
    key = (str(repo_id), path)
    if key in _file_cache:
        _file_cache.move_to_end(key)
    _file_cache[key] = content
    while len(_file_cache) > MAX_CACHED_FILES:
        _file_cache.popitem(last=False)


def _cache_get(repo_id: UUID, path: str) -> str | None:
    key = (str(repo_id), path)
    value = _file_cache.get(key)
    if value is not None:
        _file_cache.move_to_end(key)
    return value


def parse_github_url(github_url: str) -> tuple[str, str, str | None]:
    """Parse owner, repo name, and optional branch from a public GitHub URL."""
    raw = github_url.strip()
    if not raw.startswith(("http://", "https://")):
        raw = f"https://{raw}"
    parsed = urlparse(raw)
    if parsed.netloc.lower() not in {"github.com", "www.github.com"}:
        raise ValueError("URL must point to github.com")

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2:
        raise ValueError("GitHub URL must include owner and repository name")

    owner = parts[0]
    repo_name = re.sub(r"\.git$", "", parts[1])
    if not owner or not repo_name:
        raise ValueError("Invalid GitHub owner or repository name")

    branch: str | None = None
    if len(parts) >= 4 and parts[2] == "tree":
        branch = "/".join(parts[3:])

    return owner, repo_name, branch


def should_include_path(path: str, size_bytes: int | None = None) -> bool:
    """Return True if a repository blob path passes ignore and size filters."""
    if size_bytes is not None and size_bytes > settings.MAX_FILE_SIZE_BYTES:
        return False

    posix = PurePosixPath(path)
    parts_lower = [part.lower() for part in posix.parts]
    if any(part in IGNORED_DIRS for part in parts_lower[:-1]):
        return False

    filename_lower = posix.name.lower()
    if filename_lower in IGNORED_FILENAMES:
        return False

    if posix.suffix.lower() in IGNORED_EXTENSIONS:
        return False

    return True


def build_ascii_tree(paths: list[str]) -> str:
    """Build a deterministic ASCII directory tree string from sorted file paths."""
    if not paths:
        return ""

    root: dict = {}
    for path in sorted(paths):
        node = root
        for part in path.split("/"):
            node = node.setdefault(part, {})

    lines: list[str] = []

    def render(subtree: dict, prefix: str = "") -> None:
        items = sorted(subtree.items(), key=lambda kv: (len(kv[1]) == 0, kv[0].lower()))
        total = len(items)
        for idx, (name, children) in enumerate(items):
            is_last = idx == total - 1
            connector = "└── " if is_last else "├── "
            suffix = "/" if children else ""
            lines.append(f"{prefix}{connector}{name}{suffix}")
            if children:
                extension = "    " if is_last else "│   "
                render(children, prefix + extension)

    render(root)
    return "\n".join(lines)


def _github_headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "RepoLens/1.0",
    }
    if settings.GITHUB_TOKEN.strip():
        headers["Authorization"] = f"Bearer {settings.GITHUB_TOKEN.strip()}"
    return headers


def _raw_headers() -> dict[str, str]:
    headers = {"User-Agent": "RepoLens/1.0"}
    if settings.GITHUB_TOKEN.strip():
        headers["Authorization"] = f"Bearer {settings.GITHUB_TOKEN.strip()}"
    return headers


def _embed_batch_sync(texts: list[str]) -> list[list[float]]:
    """Generate fixed-dimension document embeddings for a batch of code chunks."""
    if not settings.GEMINI_API_KEY.strip():
        raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env")

    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
    response = client.models.embed_content(
        model=settings.EMBEDDING_MODEL,
        contents=texts,
        config=types.EmbedContentConfig(
            output_dimensionality=settings.EMBEDDING_DIMENSIONS,
            task_type="RETRIEVAL_DOCUMENT",
        ),
    )

    embeddings = [list(item.values) for item in response.embeddings]
    for vector in embeddings:
        if len(vector) != settings.EMBEDDING_DIMENSIONS:
            raise RuntimeError(
                f"Expected {settings.EMBEDDING_DIMENSIONS} dimensions, "
                f"received {len(vector)}"
            )
    return embeddings


async def _embed_chunks(chunks: list[ChunkData]) -> list[list[float]]:
    """Batch-embed all code chunks with the configured Gemini embedding model."""
    embeddings: list[list[float]] = []
    batch_size = settings.EMBED_BATCH_SIZE
    for idx in range(0, len(chunks), batch_size):
        batch = chunks[idx : idx + batch_size]
        texts = [
            f"# File: {c.file_path} (lines {c.start_line}-{c.end_line}"
            + (f", symbol: {c.symbol_name}" if c.symbol_name else "")
            + f")\n{c.content}"
            for c in batch
        ]
        batch_vectors = await asyncio.to_thread(_embed_batch_sync, texts)
        embeddings.extend(batch_vectors)
    return embeddings


async def fetch_repository_file(repo: Repository, path: str) -> str:
    """Return raw file contents from cache or GitHub raw URL."""
    clean_path = path.lstrip("/")
    if not clean_path or ".." in PurePosixPath(clean_path).parts:
        raise ValueError("Invalid file path")

    cached = _cache_get(repo.id, clean_path)
    if cached is not None:
        return cached

    raw_url = (
        f"https://raw.githubusercontent.com/{repo.owner}/{repo.repo_name}/"
        f"{repo.default_branch}/{clean_path}"
    )
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        resp = await client.get(raw_url, headers=_raw_headers())
        if resp.status_code == 404:
            raise FileNotFoundError(f"File not found: {clean_path}")
        resp.raise_for_status()
        content = resp.content.decode("utf-8", errors="replace")

    _cache_put(repo.id, clean_path, content)
    return content


async def ingest_repository_task(repo_id: UUID) -> None:
    """Background task to fetch tree/files, AST-chunk, embed, and store in Postgres."""
    async with async_session_factory() as session:
        repo = await session.get(Repository, repo_id)
        if repo is None:
            return

        try:
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as http:
                gh_headers = _github_headers()
                meta_url = f"https://api.github.com/repos/{repo.owner}/{repo.repo_name}"
                meta_resp = await http.get(meta_url, headers=gh_headers)
                if meta_resp.status_code == 404:
                    raise RuntimeError("Repository not found or is private")
                meta_resp.raise_for_status()
                meta_json = meta_resp.json()

                if not repo.default_branch:
                    repo.default_branch = meta_json.get("default_branch", "main")

                tree_url = (
                    f"https://api.github.com/repos/{repo.owner}/{repo.repo_name}"
                    f"/git/trees/{repo.default_branch}?recursive=1"
                )
                tree_resp = await http.get(tree_url, headers=gh_headers)
                tree_resp.raise_for_status()
                tree_items = tree_resp.json().get("tree", [])

                candidate_paths = [
                    item["path"]
                    for item in tree_items
                    if item.get("type") == "blob"
                    and should_include_path(item["path"], item.get("size"))
                ]

                semaphore = asyncio.Semaphore(12)
                raw_hdrs = _raw_headers()

                async def download_file(file_path: str) -> tuple[str, str] | None:
                    raw_url = (
                        f"https://raw.githubusercontent.com/{repo.owner}/{repo.repo_name}/"
                        f"{repo.default_branch}/{file_path}"
                    )
                    async with semaphore:
                        try:
                            resp = await http.get(raw_url, headers=raw_hdrs)
                            if resp.status_code != 200:
                                return None
                            raw_bytes = resp.content
                            if len(raw_bytes) > settings.MAX_FILE_SIZE_BYTES:
                                return None
                            if b"\x00" in raw_bytes:
                                return None
                            text_content = raw_bytes.decode("utf-8")
                            return file_path, text_content
                        except (UnicodeDecodeError, httpx.HTTPError):
                            return None

                downloaded = await asyncio.gather(
                    *(download_file(path) for path in candidate_paths)
                )

            valid_files = [item for item in downloaded if item is not None]
            if not valid_files:
                raise RuntimeError("No indexable text source files found in repository")

            all_chunks: list[ChunkData] = []
            included_paths: list[str] = []
            for file_path, text_content in valid_files:
                _cache_put(repo.id, file_path, text_content)
                included_paths.append(file_path)
                all_chunks.extend(chunk_file(file_path, text_content))

            if not all_chunks:
                raise RuntimeError("Repository contains no non-empty code chunks")

            embeddings = await _embed_chunks(all_chunks)

            await session.execute(delete(CodeChunk).where(CodeChunk.repo_id == repo.id))
            chunk_rows = [
                CodeChunk(
                    repo_id=repo.id,
                    file_path=chunk.file_path,
                    start_line=chunk.start_line,
                    end_line=chunk.end_line,
                    symbol_name=chunk.symbol_name,
                    content=chunk.content,
                    embedding=vector,
                )
                for chunk, vector in zip(all_chunks, embeddings, strict=True)
            ]
            session.add_all(chunk_rows)

            repo.file_tree = build_ascii_tree(included_paths)
            repo.status = "ready"
            repo.error_message = None
            await session.commit()

        except Exception as exc:
            logger.exception("Failed indexing repo %s", repo_id)
            await session.rollback()
            repo = await session.get(Repository, repo_id)
            if repo is not None:
                repo.status = "failed"
                repo.error_message = str(exc)
                await session.commit()


async def create_or_restart_repository(
    session: AsyncSession, github_url: str
) -> Repository:
    """Create a Repository record in 'indexing' status for ingestion."""
    owner, repo_name, branch = parse_github_url(github_url)
    normalized_url = f"https://github.com/{owner}/{repo_name}"

    repo = Repository(
        github_url=normalized_url,
        owner=owner,
        repo_name=repo_name,
        default_branch=branch or "",
        file_tree="",
        status="indexing",
    )
    session.add(repo)
    await session.commit()
    await session.refresh(repo)
    return repo