const { env } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { seedIfEmpty } = require('./scripts/seed');

async function start() {
  try {
    await connectDB(env.MONGODB_URI);
    console.log('[DB] Connected to MongoDB');

    await seedIfEmpty();

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[API] ASHA Awaaz server listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('[Startup Error]', err.message);
    process.exit(1);
  }
}

start();
