
"""pgvector RAG retrieval and Gemini grounded citation generation."""

import asyncio

from google import genai
from google.genai import types
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import CodeChunk, Repository
from app.schemas import ChatMessage, RagResponse


def _embed_query_sync(question: str) -> list[float]:
    """Generate a 768-dimensional embedding for a user query."""

    if not settings.GEMINI_API_KEY.strip():
        raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env")

    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())

    response = client.models.embed_content(
        model=settings.EMBEDDING_MODEL,
        contents=question,
        config=types.EmbedContentConfig(
            output_dimensionality=settings.EMBEDDING_DIMENSIONS,
            task_type="RETRIEVAL_QUERY",
        ),
    )

    if not response.embeddings:
        raise RuntimeError("Gemini returned no query embeddings")

    vector = list(response.embeddings[0].values)

    if len(vector) != settings.EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Expected {settings.EMBEDDING_DIMENSIONS} dimensions, "
            f"received {len(vector)}"
        )

    return vector


def _generate_rag_answer_sync(
    system_instruction: str,
    contents: list[types.Content],
) -> RagResponse:
    """Generate a grounded answer using Gemini."""

    if not settings.GEMINI_API_KEY.strip():
        raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env")

    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())

    response = client.models.generate_content(
        model=settings.CHAT_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            response_schema=RagResponse,
            temperature=0.2,
        ),
    )

    if getattr(response, "parsed", None) is not None:
        return RagResponse.model_validate(response.parsed)

    return RagResponse.model_validate_json(response.text)


def _format_retrieved_context(chunks: list[CodeChunk]) -> str:
    """Format retrieved code chunks with exact source line numbers."""

    blocks: list[str] = []

    for idx, chunk in enumerate(chunks, start=1):
        symbol_info = (
            f" | symbol: {chunk.symbol_name}"
            if chunk.symbol_name
            else ""
        )

        numbered_lines = "\n".join(
            f"{line_no}: {line_text}"
            for line_no, line_text in enumerate(
                chunk.content.splitlines(),
                start=chunk.start_line,
            )
        )

        blocks.append(
            f"### Snippet {idx}: `{chunk.file_path}` "
            f"(lines {chunk.start_line}-{chunk.end_line}{symbol_info})\n"
            f"```\n{numbered_lines}\n```"
        )

    return "\n\n".join(blocks)


async def answer_question(
    session: AsyncSession,
    repo: Repository,
    question: str,
    history: list[ChatMessage],
) -> RagResponse:
    """Retrieve relevant code using pgvector and generate a Gemini answer."""

    # Step 1: Generate query embedding
    query_vector = await asyncio.to_thread(
        _embed_query_sync,
        question,
    )

    # Step 2: Retrieve the most relevant code chunks
    stmt = (
        select(CodeChunk)
        .where(CodeChunk.repo_id == repo.id)
        .order_by(
            CodeChunk.embedding.cosine_distance(query_vector)
        )
        .limit(settings.TOP_K_CHUNKS)
    )

    result = await session.execute(stmt)
    chunks = list(result.scalars().all())

    if not chunks:
        return RagResponse(
            answer_markdown=(
                "No indexed code chunks were found for this repository. "
                "Try re-indexing the repository first."
            ),
            citations=[],
        )

    # Step 3: Prepare Gemini system instructions
    system_instruction = (
        f"You are RepoLens, an expert software architecture assistant "
        f"analyzing the GitHub repository "
        f"`{repo.owner}/{repo.repo_name}` "
        f"(branch `{repo.default_branch}`).\n\n"
        f"Repository File Tree:\n"
        f"```\n{repo.file_tree}\n```\n\n"
        "STRICT GROUNDING RULES:\n"
        "1. Answer strictly using the retrieved code snippets provided "
        "in the user prompt and the repository file tree above.\n"
        "2. Do not invent file paths, symbol names, or behavior not "
        "visible in the retrieved snippets. If information is missing "
        "from the retrieved snippets, explicitly state what is not shown.\n"
        "3. Every citation in `citations` MUST use an exact `file_path`, "
        "`start_line`, and `end_line` directly supported by the retrieved "
        "snippets, with `start_line <= end_line`.\n"
        "4. Write a clear, concise `answer_markdown` using "
        "GitHub-flavored markdown."
    )

    # Step 4: Add conversation history
    contents: list[types.Content] = []

    for msg in history[-8:]:
        gemini_role = "model" if msg.role == "assistant" else "user"

        contents.append(
            types.Content(
                role=gemini_role,
                parts=[
                    types.Part.from_text(text=msg.content)
                ],
            )
        )

    # Step 5: Add retrieved code context
    retrieved_context = _format_retrieved_context(chunks)

    user_prompt = (
        f"Question: {question}\n\n"
        f"Retrieved Code Snippets "
        f"(with exact 1-based line numbers):\n\n"
        f"{retrieved_context}"
    )

    contents.append(
        types.Content(
            role="user",
            parts=[
                types.Part.from_text(text=user_prompt)
            ],
        )
    )

    # Step 6: Generate final grounded answer
    return await asyncio.to_thread(
        _generate_rag_answer_sync,
        system_instruction,
        contents,
    )
