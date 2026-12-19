<<<<<<< HEAD
# RepoLens

AI-powered codebase understanding web app. Paste any public GitHub repository URL, index its AST-chunked code into PostgreSQL + `pgvector`, and ask questions backed by clickable file and line-number citations.

## Tech Stack

- **Backend (`backend/`):** Python 3.11+, FastAPI, SQLAlchemy (async) + `asyncpg`, `pgvector`, `tree-sitter` + `tree-sitter-language-pack`, `google-genai` (`text-embedding-004` + `gemini-2.5-flash` Structured Outputs)
- **Database (`docker-compose.yml`):** PostgreSQL 16 with `pgvector/pgvector:pg16`
- **Frontend (`frontend/`):** React, Vite, Tailwind CSS, Lucide icons, PrismJS syntax-highlighted code viewer

## Setup & Run

1. **Configure environment (`backend/.env`):**
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GITHUB_TOKEN=
   DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/repolens
   ```

2. **Start PostgreSQL + pgvector:**
   ```bash
   docker compose up -d
   ```

3. **Start Backend (`:8000`):**
   ```bash
   cd backend
   .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```

4. **Start Frontend (`:5173`):**
   ```bash
   cd frontend
   npm run dev
   ```

Open `http://localhost:5173`.
=======
# REPOLENS
>>>>>>> a356751f9b9a94b70fde4285c8dff1feb7364272
