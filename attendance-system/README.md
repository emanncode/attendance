# Attendance frontend

React 19 and TypeScript frontend for the Rouvoo Attendance Management System, developed during my Frontend Developer Internship at Rouvoo Akure.

## Requirements and setup

- Node.js 22 or newer.
- A running PHP API and MySQL database for full application workflows.

Copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL` to the backend API base URL. The local fallback is `http://localhost:8000`. Then run:

```bash
npm ci
npm run dev
```

## Checks

```bash
npm test
npm run build
npm run lint
```

The UI uses server-side administrator sessions with HttpOnly cookies. CSRF tokens remain in memory and are not stored in browser storage. See [`../docs/api.md`](../docs/api.md) for the API route map and [`../README.md`](../README.md) for full-stack setup.
