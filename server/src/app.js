const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const chatRoutes = require('./routes/chatRoutes');
const messageRoutes = require('./routes/messageRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const timeCapsuleRoutes = require('./routes/timeCapsuleRoutes');
const groupRoutes = require('./routes/groupRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const adminRoutes = require('./routes/adminRoutes');
const syncRequestRoutes = require('./routes/syncRequestRoutes');

const app = express();

// Trust the first reverse proxy (Render) so client IPs and secure cookies are handled correctly
app.set('trust proxy', 1);

// Hide Express header fingerprint and add baseline HTTP security headers
app.disable('x-powered-by');
app.use(helmet());

// Support single or comma-separated allowed client origins
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Enable Cross-Origin Resource Sharing for the React frontend
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsError = new Error('Not allowed by CORS policy');
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
  })
);

// Rate limit authentication and general API traffic
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Rate limit exceeded, please slow down.' },
});

// Parse incoming JSON and URL-encoded payloads with bounded size
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Health check endpoint to verify server status
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Synq API server is running smoothly',
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api', apiLimiter);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/time-capsules', timeCapsuleRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/sync-requests', syncRequestRoutes);
// Centralized error handling middlewares
app.use(notFound);
app.use(errorHandler);

module.exports = app;