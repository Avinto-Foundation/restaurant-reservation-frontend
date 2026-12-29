# Sweetable Frontend

The website of the Restaurant Table Reservation Platform, a capstone project.
Guests find a restaurant and pick their exact table in a small 3D room. Managers
set up their restaurant.

> Built so far: design system, 3D room, home page, register, login,
> restaurant setup and the layout editor. Guests can choose a table,
> book it, pay a deposit, and change or cancel their booking. Staff and
> managers run the evening on the staff screen.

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
| `npm run demo` | Build the site and serve it for a demo link |

`VITE_API_URL` in `.env` is the address of the API. Never commit `.env`.

## Show it with one link

You need [ngrok](https://ngrok.com/download), signed in to a free account.

1. Start the backend at http://127.0.0.1:8000.
2. Run `npm run demo` and check http://localhost:4173.
3. In a second terminal, run `ngrok http 4173` and share the `https://` link.
4. Press Ctrl+C in both terminals when the demo is over.

Visitors first see a warning page from ngrok and click **Visit Site**. Anyone with
the link can use the site and the API until you stop ngrok. `/admin` is not shared.

Live updates also go through the link, but only to their two addresses. The backend
checks which website is asking, so its `CORS_ALLOWED_ORIGINS` needs the ngrok
address. Without it the site still works, but asks every 10 to 15 seconds.

## Folders

| Folder | What is inside |
| --- | --- |
| `design/` | The original designs, for reference only |
| `src/api/` | API types, the API client and one file per topic |
| `src/auth/` | Who is logged in, and pages for one role only |
| `src/booking/` | Holds, table states, the table map and list, payments |
| `src/components/` | Design system: Button, Chip, Field, Card, Gingham, PixelSticker |
| `src/editor/` | The layout editor. The rules are plain TypeScript, separate from React |
| `src/live/` | The connection for live updates, and the rule for "is it free?" |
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

## How the layout editor works

- A floor is a list of areas, tables and items, measured in metres. An edit never
  changes the old list, it makes a new one. So **undo** is just a list of old
  layouts (`history.ts`), and "unsaved" means "not the same list as the saved one".
- There are two canvases. The bottom one shows the room, the top one only what
  moves. So dragging does not paint the whole room again.
- Plan and 3D are the same room. The plan is the 3D camera looking straight down.
- Every save sends the version number we started from. If somebody saved a newer
  version, the server answers 409 and the editor asks what to do.
- `geometry.ts` uses the same rules as the server for "inside the floor" and for
  the area of a table. The server always has the last word.

## How booking works

- Choosing a table holds it for 3 minutes, and once for 3 more. The hold is kept
  in `sessionStorage` (`holdStore.ts`), so a refresh keeps it. Leaving the seat
  and details pages releases it (`HoldKeeper.tsx`).
- On phones a tap on a table only opens its card. "Sit here" makes the hold.
- `holdTable` asks for one hold at a time. When the guest has left before the
  answer arrives, the table is given back. After 15 seconds without an answer
  there is a message. So a guest sees a hold or a message, never nothing.
- After checkout it is a booking, not a hold, and it is never released from here.
  `/bookings/:reference` always asks the server, also after the payment page.
- `useTableStates.ts` is the only place that loads the table states. After an
  error it shows no table as free.
- Times are shown on the restaurant's clock.

## How changing a booking works

- `ManagedBooking.tsx` loads one booking for its pages, from the account
  (`/bookings/:reference`) or through the secure link from an email
  (`/bookings/link/:token`). After a change it shows the server's answer at once.
- A change has three steps, and all of them are in the address: the time, the
  table, and the preview. Nothing is held. Only the last button saves.
- The page sends back the `version` and the refund that the guest has seen. After
  a 409 it shows the latest state and waits for a new click. It never sends
  anything again by itself.
- The API calls a guest's own table "booked", like any other. The live updates leave
  the guest's own booking out, so the map can offer it as "Your table". The server
  decides in the preview.
- `/payments/offer/:token` is for a guest who paid too late: a similar table, or
  the money back.

## How the staff screen works

- `/staff` is for staff and managers. Staff land there after a login. It is made
  for a 1024 px tablet, and on phones the map comes first, then the bookings.
- `GET manage/team/` gives the restaurant of the login. Its `slug` loads the
  published floor plan. Without a published plan the page says so.
- `useStaffFloor.ts` is the only place that loads the tables, bookings and blocks.
  After an error the old state stays, but the map turns grey and says how old it is.
  When the server cannot see the holds, free tables show "not sure".
- Alerts come from comparing two refreshes. So they cover today and the other day
  that is open, and nothing from before the page was opened.
- `rules.ts` decides which buttons to show, with the same times as the server. The
  server always has the last word.
- Every action sends the `version` that the team has seen. After a 409 the page
  shows the latest state and waits for a new click.
- A walk-in gets the usual time. If the server answers that a booking comes sooner,
  the page offers the time that is left, minus the time to clean the table.

## How live updates work

- `src/live/connection.ts` keeps one WebSocket open while the page is visible. It
  sends the login as the first message, connects again after a growing, partly
  random wait, and stops when the server says that trying again cannot help.
- **Guests:** the API gives the start times and which tables fit. Then the live busy
  lists say what is taken. `busy.ts` has the same rule as the server: a table is
  taken when `from` is before `blocked_until` and `until` is after `starts_at`. An
  older server does not send `blocked_until`. Then the API decides the unclear cases.
- **Staff:** a message only says that something has changed. Then the page loads the
  details once, also when several changes come together. It also loads them when the
  clock changes a table, for example to "arriving soon".
- Without live updates, both pages ask the API every 10 to 15 seconds. They never do
  both at once.
- While the server cannot see the holds ("paused"), no table is shown as free.
- The server sends nothing when only the name or the number of guests of a booking
  changes. The staff screen shows that after the next reload.

## How login works

The API gives an access token (30 minutes) and a refresh token (7 days). The
client sends the access token. After a 401 it asks once for a new one and repeats
the request. If that fails too, the user has to log in again.
