"""Pydantic schemas for API requests, responses, and Gemini Structured Outputs."""

from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


class IngestRequest(BaseModel):
    """Request payload to ingest a public GitHub repository."""

    github_url: str = Field(..., min_length=1, description="Public GitHub repository URL")


class RepositoryResponse(BaseModel):
    """Repository status, metadata, ASCII file tree, and indexed file paths."""

    id: UUID
    github_url: str
    owner: str
    repo_name: str
    default_branch: str
    file_tree: str
    files: list[str] = Field(default_factory=list)
    chunk_count: int = 0
    status: Literal["indexing", "ready", "failed"]
    error_message: str | None = None
    created_at: datetime


class FileContentResponse(BaseModel):
    """Raw source file content for the right-pane code viewer."""

    repo_id: UUID
    path: str
    content: str
    line_count: int


class ChatMessage(BaseModel):
    """Single message in conversation history."""

    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    """Chat request containing the user question and prior turn history."""

    question: str = Field(..., min_length=1)
    history: list[ChatMessage] = Field(default_factory=list)


class Citation(BaseModel):
    """Clickable file and line-range citation returned by Gemini."""

    file_path: str = Field(..., description="Repository-relative POSIX file path")
    start_line: int = Field(..., ge=1, description="1-based start line number")
    end_line: int = Field(..., ge=1, description="1-based inclusive end line number")
    reason: str = Field(..., description="Brief explanation of why this snippet supports the answer")


class RagResponse(BaseModel):
    """Structured output schema enforced on gemini-2.5-flash."""

    answer_markdown: str = Field(..., description="Markdown answer grounded strictly in retrieved code")
    citations: list[Citation] = Field(
        default_factory=list,
        description="Exact file and line-range citations referencing retrieved snippets",
    )
