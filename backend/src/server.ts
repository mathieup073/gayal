/**
 * RainbowMatch – Production Server
 * ─────────────────────────────────
 * Node.js + Express + Socket.IO + Prisma + JWT
 * Author: RainbowMatch Team
 * Version: 1.0.0
 */

import 'dotenv/config';
import express, { Application, Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

// ─── Prisma ───────────────────────────────────────────────────────────────────
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
});

// ─── App & HTTP server ────────────────────────────────────────────────────────
const app: Application = express();
const httpServer = createServer(app);

// ─── Socket.IO ────────────────────────────────────────────────────────────────
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// ─── Env ──────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '4000', 10);
const JWT_SECRET = process.env.JWT_SECRET!;
const NODE_ENV = process.env.NODE_ENV || 'development';

if (!JWT_SECRET) {
  console.error('❌ JWT_SECRET is not defined. Exiting.');
  process.exit(1);
}

// ─── Global rate limiter ──────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: parseInt(process.env.RATE_LIMIT_MAX || '200', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many auth attempts. Please try again in 15 minutes.' },
});

// ─── Core middleware ──────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(compression());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan(NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(globalLimiter);

// ─── Auth middleware ──────────────────────────────────────────────────────────
function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'No authentication token provided' });
    return;
  }
  try {
    const payload = jwt.verify(header.split(' ')[1], JWT_SECRET) as any;
    (req as any).user = payload;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if ((req as any).user?.role !== 'ADMIN') {
    res.status(403).json({ success: false, message: 'Admin access required' });
    return;
  }
  next();
}

// ─── Routes ──────────────────────────────────────────────────────────────────
// Lazy import to avoid circular deps with io export
import authRoutes from './routes/auth.routes';
import profileRoutes from './routes/profile.routes';
import matchRoutes from './routes/match.routes';
import messageRoutes from './routes/message.routes';
import photoRoutes from './routes/photo.routes';
import notificationRoutes from './routes/notification.routes';
import searchRoutes from './routes/search.routes';
import userRoutes from './routes/user.routes';
import adminRoutes from './routes/admin.routes';

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/photos', photoRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  let dbStatus = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'error';
  }
  res.json({
    status: dbStatus === 'ok' ? 'ok' : 'degraded',
    mode: 'production',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    services: {
      database: dbStatus,
      socketio: 'ok',
    },
  });
});

// ─── API docs overview ────────────────────────────────────────────────────────
app.get('/api', (_req, res) => {
  res.json({
    name: 'RainbowMatch API',
    version: '1.0.0',
    endpoints: {
      auth:          ['POST /api/auth/register', 'POST /api/auth/login', 'POST /api/auth/refresh', 'POST /api/auth/logout', 'GET /api/auth/me', 'PUT /api/auth/change-password'],
      profile:       ['GET /api/profile/:userId', 'PUT /api/profile', 'PUT /api/profile/location', 'DELETE /api/profile/account'],
      search:        ['GET /api/search'],
      matches:       ['GET /api/matches', 'GET /api/matches/likes/received', 'POST /api/matches/like/:id', 'DELETE /api/matches/unlike/:id'],
      messages:      ['GET /api/messages/:matchId', 'POST /api/messages/:matchId', 'DELETE /api/messages/:messageId'],
      photos:        ['POST /api/photos/upload', 'DELETE /api/photos/:id', 'PUT /api/photos/:id/avatar', 'PUT /api/photos/reorder'],
      notifications: ['GET /api/notifications', 'PUT /api/notifications/read-all', 'PUT /api/notifications/:id/read'],
      users:         ['POST /api/users/block/:id', 'DELETE /api/users/block/:id', 'POST /api/users/report/:id'],
      admin:         ['GET /api/admin/stats', 'GET /api/admin/users', 'PUT /api/admin/users/:id/status', 'GET /api/admin/reports', 'PUT /api/admin/reports/:id/review'],
    },
  });
});

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.statusCode || err.status || 500;
  const message = err.message || 'Internal server error';

  if (NODE_ENV !== 'production') {
    console.error('[Error]', err);
  }

  res.status(status).json({
    success: false,
    message,
    ...(NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ─── Socket.IO logic ──────────────────────────────────────────────────────────
const onlineUsers = new Map<string, string>(); // userId → socketId

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) return next(new Error('Authentication required'));
  try {
    const payload = jwt.verify(token as string, JWT_SECRET) as any;
    (socket as any).userId = payload.userId;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const userId = (socket as any).userId as string;
  onlineUsers.set(userId, socket.id);
  socket.join(`user:${userId}`);

  console.log(`[Socket] 🟢 Connected: ${userId} (${socket.id})`);

  // Broadcast online status
  socket.broadcast.emit('user:online', { userId });

  // Join a match conversation room
  socket.on('match:join', (matchId: string) => {
    socket.join(`match:${matchId}`);
    console.log(`[Socket] ${userId} joined match:${matchId}`);
  });

  socket.on('match:leave', (matchId: string) => {
    socket.leave(`match:${matchId}`);
  });

  // Typing indicators
  socket.on('typing:start', ({ matchId }: { matchId: string }) => {
    socket.to(`match:${matchId}`).emit('typing:start', { userId, matchId });
  });

  socket.on('typing:stop', ({ matchId }: { matchId: string }) => {
    socket.to(`match:${matchId}`).emit('typing:stop', { userId, matchId });
  });

  // Update last seen on disconnect
  socket.on('disconnect', async () => {
    onlineUsers.delete(userId);
    socket.broadcast.emit('user:offline', { userId });
    console.log(`[Socket] 🔴 Disconnected: ${userId}`);

    try {
      await prisma.user.update({
        where: { id: userId },
        data: { lastSeenAt: new Date() },
      });
    } catch {
      // Non-fatal
    }
  });
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────
async function shutdown(signal: string) {
  console.log(`\n[Server] ${signal} received. Shutting down gracefully...`);
  await prisma.$disconnect();
  httpServer.close(() => {
    console.log('[Server] HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught Exception:', err);
  process.exit(1);
});

// ─── Start ────────────────────────────────────────────────────────────────────
async function start() {
  try {
    await prisma.$connect();
    console.log('[DB] ✅ PostgreSQL connected via Prisma');
  } catch (err) {
    console.error('[DB] ❌ Could not connect to PostgreSQL:', err);
    process.exit(1);
  }

  httpServer.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════╗
║       🌈  RainbowMatch API  🌈        ║
╠═══════════════════════════════════════╣
║  Mode    : ${NODE_ENV.padEnd(27)}║
║  Port    : ${String(PORT).padEnd(27)}║
║  URL     : http://localhost:${String(PORT).padEnd(9)}║
║  Health  : http://localhost:${PORT}/health ║
║  Docs    : http://localhost:${PORT}/api    ║
╚═══════════════════════════════════════╝
    `);
  });
}

start();
