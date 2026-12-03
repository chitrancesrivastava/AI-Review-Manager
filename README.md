# AI Review Manager — AI-Powered Review-to-Action Platform

> *"Don't Just Reply to Reviews. Turn Feedback Into Business Growth."*

## Tech Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Lucide Icons, Recharts
- **Backend API**: Express + TypeScript (`server/`) keeping all API keys & OAuth secrets strictly server-side
- **AI**: Google Gemini API (`@google/genai`) with structured JSON analysis & strict no-hallucination reply guardrails
- **Database & Auth**: Supabase (`supabase/migrations/001_initial_schema.sql`) with Row Level Security + local fallback store for instant Demo Mode
- **Reviews Integration**: Google OAuth 2.0 + Google Business Profile APIs (Account Management, Business Information, and GBP Reviews/Reply)

## Quick Start (Local)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your credentials (optional for Demo Mode):
   - `GEMINI_API_KEY`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
   - `TOKEN_ENCRYPTION_KEY`
3. Run both frontend and backend:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173`.
