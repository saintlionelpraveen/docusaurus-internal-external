const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');

// Load environment variables from the project root .env
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDatabase, closeDatabase } = require('./config/database');
const { initPassport } = require('./config/passport');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const workspaceRoutes = require('./routes/workspace');
const { globalRateLimit } = require('./middleware/rateLimit');

const app = express();
const PORT = process.env.API_PORT || 3001;

// ------------------------------------------------------------------
// Security Middleware
// ------------------------------------------------------------------
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false, // Disabled for API server
  })
);

app.use(
  cors({
    origin: [
      process.env.DOCUSAURUS_URL || 'http://localhost:3000',
      'http://localhost:3000',
      'http://127.0.0.1:3000'
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '10kb' })); // Limit body size
app.use(globalRateLimit);

// ------------------------------------------------------------------
// Initialize Database & Passport
// ------------------------------------------------------------------
console.log('\n🔧 Initializing Auth Server...');
initDatabase();
initPassport(app);

// ------------------------------------------------------------------
// Routes
// ------------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/workspace', workspaceRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'NotFound',
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'ServerError',
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
  });
});

// ------------------------------------------------------------------
// Start Server
// ------------------------------------------------------------------
const server = app.listen(PORT, () => {
  console.log(`\n🔐 Auth Server running on http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
  console.log(`   Frontend URL: ${process.env.DOCUSAURUS_URL || 'http://localhost:3000'}`);
  console.log('');
});

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`\n📋 Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  // Force close after 5 seconds
  setTimeout(() => {
    console.error('⚠ Forced shutdown after timeout');
    process.exit(1);
  }, 5000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
