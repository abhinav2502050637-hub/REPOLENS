"""FastAPI entrypoint and API routes for RepoLens."""

import asyncio
from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db, init_db
from app.models import CodeChunk, Repository
from app.schemas import (
    ChatRequest,
    FileContentResponse,
    IngestRequest,
    RagResponse,
    RepositoryResponse,
)
from app.services.ingestor import (
    create_or_restart_repository,
    fetch_repository_file,
    ingest_repository_task,
)
from app.services.rag import answer_question

_background_tasks: set[asyncio.Task[None]] = set()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure pgvector extension, tables, and HNSW index exist at startup."""
    await init_db()
    yield


app = FastAPI(title="RepoLens API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _build_repo_response(
    session: AsyncSession, repo: Repository
) -> RepositoryResponse:
    files_stmt = (
        select(CodeChunk.file_path)
        .where(CodeChunk.repo_id == repo.id)
        .distinct()
        .order_by(CodeChunk.file_path)
    )
    files_res = await session.execute(files_stmt)
    files = list(files_res.scalars().all())

    count_stmt = select(func.count(CodeChunk.id)).where(CodeChunk.repo_id == repo.id)
    chunk_count = (await session.execute(count_stmt)).scalar_one()

    return RepositoryResponse(
        id=repo.id,
        github_url=repo.github_url,
        owner=repo.owner,
        repo_name=repo.repo_name,
        default_branch=repo.default_branch,
        file_tree=repo.file_tree,
        files=files,
        chunk_count=chunk_count,
        status=repo.status,  # type: ignore[arg-type]
        error_message=repo.error_message,
        created_at=repo.created_at,
    )


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    """Simple liveness probe."""
    return {"status": "ok"}


@app.post("/api/repos/ingest", response_model=RepositoryResponse)
async def ingest_repo(
    payload: IngestRequest,
    db: AsyncSession = Depends(get_db),
) -> RepositoryResponse:
    """Create a repository record and trigger asynchronous GitHub ingestion."""
    try:
        repo = await create_or_restart_repository(db, payload.github_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    task = asyncio.create_task(ingest_repository_task(repo.id))
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)

    return await _build_repo_response(db, repo)


@app.get("/api/repos/{repo_id}", response_model=RepositoryResponse)
async def get_repo(
    repo_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> RepositoryResponse:
    """Return repository metadata, indexing status, ASCII file tree, and file list."""
    repo = await db.get(Repository, repo_id)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    return await _build_repo_response(db, repo)


@app.get("/api/repos/{repo_id}/file", response_model=FileContentResponse)
async def get_repo_file(
    repo_id: UUID,
    path: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
) -> FileContentResponse:
    """Fetch source file content for the right-pane code viewer."""
    repo = await db.get(Repository, repo_id)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found")

    try:
        content = await fetch_repository_file(repo, path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch file from GitHub: {exc}") from exc

    return FileContentResponse(
        repo_id=repo.id,
        path=path.lstrip("/"),
        content=content,
        line_count=len(content.splitlines()),
    )


@app.post("/api/repos/{repo_id}/chat", response_model=RagResponse)
async def chat_with_repo(
    repo_id: UUID,
    payload: ChatRequest,
    db: AsyncSession = Depends(get_db),
) -> RagResponse:
    """Run pgvector semantic retrieval and Gemini 2.5 Flash grounded citation chat."""
    repo = await db.get(Repository, repo_id)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    if repo.status != "ready":
        raise HTTPException(
            status_code=409,
            detail=f"Repository is currently '{repo.status}' and not ready for chat.",
        )

    try:
        return await answer_question(db, repo, payload.question, payload.history)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"RAG chat failed: {exc}") from exc
