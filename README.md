# HireSight

An AI-powered HR recruitment platform with resume parsing, candidate-to-job matching, interview question generation, and interview scheduling.

## Features

- **Email & Password Auth** — Create an account (Sign Up) and log in with JWT authentication
- **Resume Parsing & Candidate Q&A** — Extract skills, experience, and contact info from PDF/DOCX resumes and ask Q&A questions
- **Job Postings Management** — Create, edit, open/close, and delete job postings (plus public careers/apply pages)
- **Candidate Matching** — Score candidates against job requirements with Groq AI (or keyword overlap fallback)
- **Interview Scheduling & Questions** — Schedule, reschedule, and track interviews with AI-generated questions
- **Dashboard & Analytics** — Pipeline breakdown, top skills, and upcoming interviews

## Tech Stack

- **Frontend:** React + Vite + CSS + Lucide Icons
- **Backend:** Python + FastAPI + Uvicorn + PyMongo + PyJWT + Bcrypt
- **AI / LLM:** Groq API (Llama 3.3)
- **Database:** MongoDB (with empty in-memory fallback if offline)

## Quick Start

```bash
# Backend (Terminal 1)
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (Terminal 2)
cd frontend
npm install
npm run dev
```

Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI`, `JWT_SECRET`, and `GROQ_API_KEY`.
