# Peer Classroom Collaboration and Doubt-Solving Platform

A production-ready full-stack starter for a student-only peer learning community with:

- JWT authentication
- Study groups and invite codes
- Doubt posting/answering with votes and threaded replies
- Reputation, badges, and group leaderboard
- Real-time group chat and notifications (Socket.IO)
- Resource sharing and rating
- Task collaboration inside groups
- Search and discovery APIs

## Tech Stack

- **Frontend:** React + Vite + TypeScript + Tailwind + React Query + React Router
- **Backend:** Node.js + Express + TypeScript-style modular JS + Socket.IO
- **Database:** MongoDB + Mongoose
- **Auth:** JWT (access token)

## Project Structure

- `backend/` - APIs, socket server, MongoDB models, sample seed
- `frontend/` - responsive UI and feature pages

## Quick Start

### 1) Backend

```bash
cd backend
npm install
# PowerShell (optional): Copy-Item .env.example .env
npm run seed
npm run dev
```

### 2) Frontend

```bash
cd frontend
npm install
# PowerShell (optional): Copy-Item .env.example .env
npm run dev
```

If local MongoDB is not running, backend now automatically falls back to an in-memory MongoDB in development mode.

## Environment Variables

Backend (`backend/.env`):

- `PORT=4000`
- `MONGODB_URI=mongodb://127.0.0.1:27017/peerclassroom`
- `JWT_SECRET=replace_with_strong_secret`
- `CLIENT_ORIGIN=http://localhost:5173`

Frontend (`frontend/.env`):

- `VITE_API_URL=http://localhost:4000/api`
- `VITE_SOCKET_URL=http://localhost:4000`

## Core API Domains

- `/api/auth` - signup/login/me
- `/api/groups` - create/join/list/group detail
- `/api/questions` - ask/list/detail/answer/vote/reply
- `/api/resources` - upload metadata, list, rate
- `/api/tasks` - task assignment and updates
- `/api/notifications` - list/read
- `/api/search` - global search
- `/api/leaderboard` - per-group ranking

## Notes on Scalability

- Domain-based route modules
- Socket rooms scoped by group
- DB indexes for tags, full-text-like search patterns, and activity
- Shared middleware for auth + validation entry points
- Ready to evolve into microservices if required

## Optional Advanced Feature Hooks

- Similar-question suggestion endpoint stub in `questions` domain
- Personalized feed based on profile interests
- Unanswered-doubts prioritization query

