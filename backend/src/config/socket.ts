import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from './env';
import { logger } from '../utils/logger';
import { prisma } from './database';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

// Track online users: userId -> Set of socketIds
const onlineUsers = new Map<string, Set<string>>();

export function initializeSocket(io: Server): void {
  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, config.jwt.secret) as { userId: string };
      socket.userId = decoded.userId;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    logger.info(`User ${userId} connected via socket ${socket.id}`);

    // Track online status
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId)!.add(socket.id);

    // Update last seen
    await prisma.user.update({
      where: { id: userId },
      data: { lastSeenAt: new Date() },
    });

    // Join user's personal room
    socket.join(`user:${userId}`);

    // Broadcast online status to matches
    socket.broadcast.emit('user:online', { userId });

    // Handle joining a match room
    socket.on('match:join', (matchId: string) => {
      socket.join(`match:${matchId}`);
      logger.debug(`User ${userId} joined match room ${matchId}`);
    });

    // Handle leaving a match room
    socket.on('match:leave', (matchId: string) => {
      socket.leave(`match:${matchId}`);
    });

    // Handle typing indicator
    socket.on('typing:start', ({ matchId }: { matchId: string }) => {
      socket.to(`match:${matchId}`).emit('typing:start', { userId, matchId });
    });

    socket.on('typing:stop', ({ matchId }: { matchId: string }) => {
      socket.to(`match:${matchId}`).emit('typing:stop', { userId, matchId });
    });

    // Handle message read receipt
    socket.on('message:read', ({ messageId, matchId }: { messageId: string; matchId: string }) => {
      socket.to(`match:${matchId}`).emit('message:read', { messageId, readBy: userId });
    });

    // Disconnect
    socket.on('disconnect', async () => {
      logger.info(`User ${userId} disconnected from socket ${socket.id}`);
      
      const userSockets = onlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUsers.delete(userId);
          // Update last seen
          await prisma.user.update({
            where: { id: userId },
            data: { lastSeenAt: new Date() },
          });
          socket.broadcast.emit('user:offline', { userId });
        }
      }
    });
  });
}

export function isUserOnline(userId: string): boolean {
  return onlineUsers.has(userId) && (onlineUsers.get(userId)?.size ?? 0) > 0;
}

export function getOnlineUsers(): string[] {
  return Array.from(onlineUsers.keys());
}
