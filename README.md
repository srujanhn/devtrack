# DevTrack

[![CI](https://github.com/srujanhn/devtrack/actions/workflows/ci.yml/badge.svg)](https://github.com/srujanhn/devtrack/actions/workflows/ci.yml)

A task tracker for development teams: Kanban boards, deadlines, timesheets and reports, with live updates.

Built with Next.js 15, TypeScript, PostgreSQL and Socket.io.

**[Open the live app](https://devtrack-app-a0lh.onrender.com)** and click **Try the demo**. No sign-up needed. The first visit after a quiet spell takes up to a minute, because the free server has to wake up.

![A project board in DevTrack](docs/board.jpg)

## What it does

- **Projects and Kanban boards.** Drag tasks between five columns, with the mouse, a finger or the keyboard.
- **Tasks.** Assignee, priority, labels, due date, estimate, comments and a history of changes.
- **Calendar.** Tasks on the day they are due.
- **Timesheets.** A week at a glance, typed as `2`, `45m` or `1h 30m`, with a CSV download.
- **Reports.** Tasks created and completed per week, open work per person, time per project.
- **Teams.** Invite links that work once, and four roles: owner, admin, member and viewer.
- **Live updates.** Changes and notifications show up for everyone without a reload.
- **Sign-in.** Email and password, Google, or GitHub.

## Run it with Docker

This is the easiest way. You need [Docker Desktop](https://www.docker.com/products/docker-desktop/).

1. Copy `.env.example` to a new file called `.env`.
2. Fill in `JWT_SECRET` with at least 32 random characters.
3. Run `docker compose up --build` and open <http://localhost:3000>.

To look around with sample data, run this in a second terminal. It prints an email and password to sign in with.

```sh
docker compose exec app node dist/scripts/seed.js
```

## Run it for development

You need Node.js 22 or newer and a PostgreSQL database.

```sh
npm install
cp .env.example .env   # then fill in JWT_SECRET and DATABASE_URL
npm run dev
npm run db:seed        # optional sample data, in a second terminal
```

The app creates and updates its tables when it starts.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app and reloads on changes |
| `npm run build`, `npm start` | Builds and runs the production version |
| `npm run lint`, `npm run typecheck` | Checks the code |
| `npm test` | Unit and API tests. Needs a database called `devtrack_test`, which it empties |
| `npm run test:e2e` | Browser test. Needs a build, Google Chrome and an empty database called `devtrack_e2e` |
| `npm run db:generate` | Writes a migration after a change to `src/db/schema.ts` |

## Turn on Google and GitHub sign-in

Both are off until their keys are set. In the addresses below, replace `http://localhost:3000` with your own address if the app is online.

**GitHub.** Go to [Settings, Developer settings, OAuth Apps](https://github.com/settings/developers) and create an app.
Set the callback URL to `http://localhost:3000/api/auth/oauth/github/callback`.
Put the client ID and secret in `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

**Google.** In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an OAuth client of type "Web application".
Add the redirect URI `http://localhost:3000/api/auth/oauth/google/callback`.
Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## Put it online

1. Create a free PostgreSQL database, for example on [Neon](https://neon.com), and copy its connection string.
2. In [Render](https://render.com), choose **New, Blueprint** and pick this repository. `render.yaml` describes the app.
3. Paste the connection string as `DATABASE_URL` when Render asks for it.

Set `DEMO=1` to show a **Try the demo** button. Each visitor gets a sample team of their own, which is deleted after a day.

Any other host that runs Docker works too. Set `DATABASE_URL`, `JWT_SECRET` and `APP_URL`.

Live updates and login limits are kept in memory, so run one copy of the app. For more than one, add the
[Socket.io Redis adapter](https://socket.io/docs/v4/redis-adapter/) and move the limits in `src/lib/rate-limit.ts` to a shared store.

## How it fits together

```
server.ts           Starts Next.js and Socket.io in one process, after updating the tables
src/app/            Pages, and the API under src/app/api
src/services/       What the app does: permissions, tasks, teams, time, reports
src/realtime/       Who may open a live connection, and which rooms they hear
src/db/schema.ts    The database tables
src/components/     Board, task panel, charts and other interface parts
tests/              Unit, API and browser tests
```

Every change goes through the API, which checks permissions, saves, and then tells open pages what to load again.
The live connection only sends; it never accepts changes.

Sessions are signed JWTs in a cookie that scripts can't read. Changing a password signs out every other device.
