require('dotenv').config();
const app = require('./app');
const { testConnection } = require('./config/db');
const { initializeDatabase } = require('./config/initDb');
const { startEmiReminderCron } = require('./cron/emiReminder.cron');
const { startWaiverExpiryCron } = require('./cron/waiverExpiry.cron');

const PORT = process.env.PORT || 5000;

// Prevent unexpected process terminations
process.on('uncaughtException', (err) => {
  console.error('💥 [Server Notice] Uncaught Exception:', err.message || err);
  if (err.stack) console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.warn('⚠️ [Server Notice] Unhandled Rejection:', reason?.message || reason);
});

async function startServer() {
  console.log('🚀 Starting Friendly Salary CRM Backend Server...');

  // Test DB connection and run table checks
  try {
    const isDbConnected = await testConnection();
    if (isDbConnected) {
      await initializeDatabase().catch((e) => console.warn('⚠️ DB Init notice:', e.message));
      // Start background automated EMI reminder cron job
      try { startEmiReminderCron(); } catch (e) { console.warn('⚠️ EMI Cron notice:', e.message); }
      // Start background 1-hour waiver expiry cron job
      try { startWaiverExpiryCron(); } catch (e) { console.warn('⚠️ Waiver Cron notice:', e.message); }
    } else {
      console.log('ℹ️ Running in resilient mode with built-in auth store while MySQL connects.');
    }
  } catch (dbErr) {
    console.warn('⚠️ DB Connection warning on startup:', dbErr.message);
  }

  const server = app.listen(PORT, () => {
    console.log(`✨ Server running on http://localhost:${PORT}`);
    console.log(`📡 API Endpoints available at http://localhost:${PORT}/api`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`💥 Port ${PORT} is already in use by another running Node process.`);
      console.log(`💡 Tip: Close any existing terminal/nodemon holding port ${PORT} or kill node processes.`);
    } else {
      console.error('💥 HTTP Server startup error:', err.message);
    }
  });

  const gracefulShutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}. Closing server gracefully...`);
    server.close(() => {
      console.log('🔒 HTTP server closed cleanly.');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGUSR2', () => {
    server.close(() => {
      process.kill(process.pid, 'SIGUSR2');
    });
  });
}

startServer();
