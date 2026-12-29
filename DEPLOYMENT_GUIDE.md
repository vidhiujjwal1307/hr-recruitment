# HireSight Deployment Guide

Deploy the backend on **Render** (Python FastAPI) and the frontend on **Vercel** (React + Vite).

## 1. Backend Deployment (Render)

1. Connect your GitHub repository to [Render](https://render.com).
2. Create a **Web Service** (or use `render.yaml`):
   - **Environment**: `Python 3`
   - **Build Command**: `pip install -r backend/requirements.txt`
   - **Start Command**: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Set these **Environment Variables**:

| Variable | Recommended Value | Description |
|---|---|---|
| `PORT` | `8000` | Server port |
| `MONGO_URI` | `mongodb+srv://...` | MongoDB connection string |
| `JWT_SECRET` | Random secret string | Signing key for JWT tokens |
| `GROQ_API_KEY` | `gsk_...` | Groq API key for AI parsing, matching, Q&A & questions |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Optional Groq model override |

## 2. Frontend Deployment (Vercel)

1. Connect your GitHub repository to [Vercel](https://vercel.com).
2. Set project settings:
   - **Framework Preset**: Vite
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Set:

| Variable | Value | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `https://<your-backend>.onrender.com/api` | Deployed FastAPI backend URL |

## 3. Verification

- Open your frontend URL.
- Create a new account via **Sign Up**.
- Log in with those credentials and test jobs, resume upload, matching, and interview scheduling.
