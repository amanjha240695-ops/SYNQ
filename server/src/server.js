const dotenv = require('dotenv');

// Load environment variables before importing app and local modules
dotenv.config();

const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const app = require('./app');
const initializeSocket = require('./sockets/socketHandler');
const startMediaCleanupJob = require('./jobs/mediaCleanup');
const startTimeCapsuleJob = require('./jobs/timeCapsuleScheduler');

// Connect to MongoDB
connectDB();

const PORT = process.env.PORT || 5000;

// Parse comma-separated allowed origins consistently for Socket.IO
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Create HTTP server wrapping the Express app
const server = http.createServer(app);

// Initialize Socket.IO with unified CORS settings
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by Socket.IO CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Attach Socket.IO instance to Express app for controller access
app.set('io', io);

// Initialize Socket.IO authentication and event handlers
initializeSocket(io);

// Start scheduled background cron jobs
startMediaCleanupJob();
startTimeCapsuleJob(io);

// Start listening on the configured port
server.listen(PORT, () => {
  console.log(`Synq Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});