# Sweetable Frontend

The website of the Restaurant Table Reservation Platform, a capstone project.
Guests find a restaurant and pick their exact table in a small 3D room. Managers
set up their restaurant.

> Built so far: design system, 3D room, home page, register, login and
> restaurant setup. The layout editor and booking pages are not built yet.

**Stack:** React, TypeScript, Vite, React Router, plain Canvas 2D

## Setup

You need Node.js 22 or newer and the
[backend](https://github.com/Avinto-Foundation/restaurant-reservation-backend)
running at http://127.0.0.1:8000.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173. Use `localhost`, not `127.0.0.1`: the backend only
answers the addresses in its `CORS_ALLOWED_ORIGINS`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the site for development |
| `npm run lint` | Check the code style |
| `npm run build` | Check the types and build the site into `dist/` |

`VITE_API_URL` in `.env` is the address of the API. Never commit `.env`.

## Folders

| Folder | What is inside |
| --- | --- |
| `design/` | The original designs, for reference only |
| `src/api/` | API types, the API client and one file per topic |
| `src/auth/` | Who is logged in, and pages for one role only |
| `src/components/` | Design system: Button, Chip, Field, Card, Gingham, PixelSticker |
| `src/pages/` | One file per page |
| `src/room/` | The 3D room |
| `src/styles/` | Colours, fonts and basic styles |

## How the 3D room works

1. `scene.ts` turns a floor from the API into flat coloured shapes, in metres.
2. `camera.ts` works out where each point lands on the screen: far things get
   smaller.
3. `draw.ts` paints the shapes from far to near, so near things cover far ones.

`<RoomCanvas floor={...} />` does all three, and draws again when its size
changes. The API gives the top-left corner of each object before rotation, and
objects turn around their centre.

## How login works

The API gives an access token (30 minutes) and a refresh token (7 days). The
client sends the access token. After a 401 it asks once for a new one and repeats
the request. If that fails too, the user has to log in again.
