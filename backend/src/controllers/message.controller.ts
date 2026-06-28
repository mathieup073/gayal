import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { io } from '../index';

/**
 * GET /api/messages/:matchId
 */
export async function getMessages(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { matchId } = req.params;
  const { page = '1', limit = '50' } = req.query;
  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  // Verify user is part of this match
  const match = await prisma.match.findFirst({
    where: {
      id: matchId,
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
  });

  if (!match) throw new AppError('Match not found', 404);

  const messages = await prisma.message.findMany({
    where: { matchId },
    include: {
      sender: {
        include: { profile: { select: { displayName: true, avatarUrl: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
    skip,
    take: parseInt(limit as string),
  });

  // Mark messages as read
  await prisma.message.updateMany({
    where: { matchId, senderId: { not: userId }, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  res.json({
    success: true,
    data: {
      messages: messages.reverse(),
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: await prisma.message.count({ where: { matchId } }),
      },
    },
  });
}

/**
 * POST /api/messages/:matchId
 */
export async function sendMessage(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { matchId } = req.params;
  const { content } = req.body;

  // Verify user is part of this match
  const match = await prisma.match.findFirst({
    where: {
      id: matchId,
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
  });

  if (!match) throw new AppError('Match not found', 404);

  const message = await prisma.message.create({
    data: { matchId, senderId: userId, content },
    include: {
      sender: {
        include: { profile: { select: { displayName: true, avatarUrl: true } } },
      },
    },
  });

  // Emit real-time event
  io.to(`match:${matchId}`).emit('message:new', {
    id: message.id,
    matchId,
    senderId: userId,
    content: message.content,
    createdAt: message.createdAt,
    sender: {
      id: userId,
      displayName: message.sender.profile?.displayName,
      avatarUrl: message.sender.profile?.avatarUrl,
    },
  });

  // Notify the other user
  const recipientId = match.user1Id === userId ? match.user2Id : match.user1Id;
  const senderProfile = await prisma.profile.findUnique({ where: { userId } });

  await prisma.notification.create({
    data: {
      userId: recipientId,
      type: 'MESSAGE',
      title: `Message de ${senderProfile?.displayName}`,
      body: content.length > 50 ? `${content.substring(0, 50)}...` : content,
      data: { matchId, messageId: message.id },
    },
  });

  io.to(`user:${recipientId}`).emit('notification:new', {
    type: 'MESSAGE',
    title: `New message`,
    matchId,
  });

  res.status(201).json({
    success: true,
    data: message,
  });
}

/**
 * DELETE /api/messages/:messageId
 */
export async function deleteMessage(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { messageId } = req.params;

  const message = await prisma.message.findUnique({ where: { id: messageId } });
  if (!message) throw new AppError('Message not found', 404);
  if (message.senderId !== userId) throw new AppError('Not authorized', 403);

  await prisma.message.delete({ where: { id: messageId } });

  io.to(`match:${message.matchId}`).emit('message:deleted', { messageId });

  res.json({ success: true, message: 'Message deleted' });
}
