// Starts the app on $PORT (the Launchpad sets it to 8080). This is the one contract that matters.

import { createApp } from "./app.ts";

const port = Number(process.env.PORT ?? 8080);

createApp().listen(port, () => {
  console.log(`Listening on http://localhost:${port}`);
});
