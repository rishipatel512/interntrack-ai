# InternTrack frontend

See the [project setup](../README.md) for the backend and optional model. Use Node.js 24, then run `npm ci` and `npm run dev` here. Vite forwards /api to FastAPI at 127.0.0.1 port 8000. Run `npm run lint` and `npm run build` before submitting changes.

The [routing layer](src/App.tsx) provides the dashboard and application table. [Matcher.tsx](src/Matcher.tsx) handles imports and score reports. [Tools.tsx](src/Tools.tsx) renders rankings, interview practice, reminders and analytics.
