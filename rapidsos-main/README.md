# 🚨 Rapid SOS — AI-Powered Emergency Response System

An AI-driven emergency response web application with real-time alerts, live map tracking, and intelligent dispatch.

## 🏗️ Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Frontend  | Angular 19, Tailwind CSS, Leaflet |
| Backend   | Go (Gin Framework)                |
| Database  | MongoDB                           |
| Real-time | Gorilla WebSocket                 |
| AI        | OpenAI GPT-3.5 + Keyword Fallback|
| Maps      | Leaflet.js (OpenStreetMap)        |

## 📂 Project Structure

```
rapidsos/
├── frontend/          # Angular 19 app
│   └── src/app/
│       ├── core/      # Services (API, WebSocket, Auth, Location, Audio)
│       └── pages/
│           ├── landing/    # Landing page (hero, features, role select)
│           ├── user/       # Report emergency + track status
│           ├── responder/  # Nearby emergencies + accept missions
│           └── admin/      # Dashboard, analytics, emergency table
│
├── backend/           # Go/Gin server
│   ├── cmd/server/    # Entry point
│   └── internal/
│       ├── config/    # Environment config
│       ├── database/  # MongoDB connection
│       ├── handlers/  # HTTP handlers (Report, User, Upload)
│       ├── models/    # Data models
│       ├── services/  # Business logic + AI classifier
│       ├── middleware/ # CORS
│       └── websocket/ # Real-time hub
│
└── README.md
```

## 🚀 Setup Instructions

### Prerequisites
- **Node.js** 18+ and npm
- **Go** 1.21+
- **MongoDB** (local or Atlas)

### 1. Configure Environment

Edit `backend/.env`:
```
MONGO_URI=your_mongodb_connection_string
PORT=8080
UPLOAD_DIR=./uploads
OPENAI_API_KEY=your_openai_api_key  # Optional, keyword fallback works without it
```

### 2. Start Backend
```bash
cd backend
go mod tidy
go run cmd/server/main.go
```
Backend runs at http://localhost:8080

### 3. Start Frontend
```bash
cd frontend
npm install
npx ng serve
```
Frontend runs at http://localhost:4200

### 4. Open in Browser
Navigate to http://localhost:4200

## 🎮 How to Use

1. **Landing Page** → Choose a role (User, Responder, Admin)
2. **User Panel** → Report emergency with text/voice/image + GPS → AI classifies it
3. **Responder Panel** → View nearby emergencies → Accept → Navigate → Complete
4. **Admin Dashboard** → View analytics, filter reports, override assignments

## 📡 API Endpoints

| Method | Endpoint                    | Description               |
|--------|-----------------------------|---------------------------|
| POST   | `/api/auth/demo`            | Demo login (name + role)  |
| POST   | `/api/report`               | Create emergency report   |
| GET    | `/api/reports`              | Get all reports (filterable)|
| GET    | `/api/reports/nearby`       | Get nearby emergencies    |
| GET    | `/api/reports/user/:userId` | Get user's reports        |
| POST   | `/api/reports/:id/accept`   | Responder accepts report  |
| PUT    | `/api/reports/:id/status`   | Update report status      |
| PUT    | `/api/reports/:id/assign`   | Override assignment       |
| GET    | `/api/analytics`            | Analytics data            |
| POST   | `/api/upload/image`         | Upload image              |
| POST   | `/api/upload/audio`         | Upload audio              |
| WS     | `/ws`                       | WebSocket connection      |

## 🤖 AI Classification

The system classifies emergencies in two ways:

1. **OpenAI GPT-3.5** (if API key provided) — analyzes description and returns type + priority
2. **Keyword-based fallback** — matches against keyword dictionaries for Fire, Medical, Accident, and priority levels

## ⚡ Real-time Features

- WebSocket-powered notifications using Gorilla WebSocket
- New emergency alerts to responders
- Live status updates to reporters
- Room-based broadcasting (user, responder, admin channels)
