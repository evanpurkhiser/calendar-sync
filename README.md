# calendar-sync

A Google Apps Script that copies events from one Google Calendar into another.

Synced events are created as `Synced: <original title>`, marked private, stripped of
reminders, and tagged with a configurable event color so they can be grouped under a
Google Calendar label (e.g. "Synced"). Each run reconciles: events whose source has
been deleted or moved are removed and re-created in place.

## Configuration

Edit `configuration` at the top of `Code.ts`:

- `calendarFrom` / `calendarTo` — source and destination calendar names.
- `searchDays` — sync window starting from now.
- `patterns` — regexes that the source event title must match to be synced.
- `syncedColor` — `CalendarApp.EventColor` value applied to created events.

## Deploy

1. `pnpm install`
2. `pnpm build` — compiles `Code.ts` to `dist/Code.js`.
3. Paste the contents of `dist/Code.js` into a new Apps Script project at
   https://script.google.com.
4. Add a time-driven trigger that runs `syncEvents` on the cadence you want.

## Dev

- `pnpm build` — tsc.
- `pnpm format` / `pnpm format:check` — oxfmt.
- `pnpm lint` — oxlint.
