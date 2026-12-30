# Smart Incident & Support Ticket Portal

A responsive support-ticket dashboard built with Node.js, Express, and vanilla HTML/CSS/JavaScript. Tickets are stored locally in `tickets.json`; the file is created with three sample records on first startup.

## Requirements

- Node.js 18 or newer
- npm

## Run locally

```bash
npm install
npm start
```

Open <http://localhost:3000>. The server creates `tickets.json` in the project root on first startup.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Health check; returns `{ "status": "ok" }` |
| GET | `/api/tickets` | List tickets; supports `?status=Open` and `?search=keyword` |
| POST | `/api/tickets` | Create a ticket; requires a non-empty `title` |
| PATCH | `/api/tickets/:id` | Update `title`, `category`, `priority`, and/or `status` |
| DELETE | `/api/tickets/:id` | Delete a ticket |

### Example create request

```bash
curl -X POST http://localhost:3000/api/tickets \
  -H "Content-Type: application/json" \
  -d '{"title":"Unable to access shared drive","category":"IT Support","priority":"High"}'
```

Valid statuses: `Open`, `In Progress`, `Resolved`.

Valid priorities: `Low`, `Medium`, `High`, `Critical`.

## Render deployment

1. Push this project to a Git repository.
2. In Render, create a **Web Service** and connect the repository.
3. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
4. Render supplies `PORT`; the app reads it automatically.
5. For persistent ticket storage, attach a Render persistent disk and set its mount path to a writable directory, then set the `DATA_DIR` environment variable to that mount path.

**Important:** The default `tickets.json` store is local filesystem storage. On hosting platforms with ephemeral filesystems, changes may be lost during redeploys or restarts. A persistent disk is required for durable storage. A single app instance is recommended because this simple JSON store is not a multi-instance database.
