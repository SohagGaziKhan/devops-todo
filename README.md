# DevOps Roadmap Tracker

A full-stack task tracker for Sohag's DevOps learning roadmap. The React/Vite frontend talks to a Node.js REST API, and task changes are persisted in a local JSON file.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```sh
npm install
npm run dev
```

Open the Vite URL printed in the terminal (usually `http://localhost:5173`). The development command starts both the Vite frontend and the API server; Vite forwards `/api` requests to the backend.

## Production

```sh
npm run build
npm start
```

Open `http://localhost:3001`. The Node server serves the built frontend and API from the same origin. Set `PORT` to change the server port.

## API

- `GET /api/health` — server health
- `GET /api/tasks` — list tasks
- `POST /api/tasks` — create a task with `{ "text": "Learn Docker", "phase": 3 }`
- `PATCH /api/tasks/:id` — update completion with `{ "done": true }`
- `DELETE /api/tasks/:id` — delete a task

Task text must be 1–200 characters and the phase must be between 1 and 10. Invalid requests receive a descriptive JSON error.

Tasks are stored in `server/data/tasks.json`. To store them elsewhere, set `TODO_DATA_FILE` to an absolute file path. Back up this file if you need to preserve task data.

## Checks

```sh
npm run lint
npm run build
```
