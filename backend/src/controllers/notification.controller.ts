import { Request, Response } from 'express';
import { prisma } from '../config/database';

export async function getNotifications(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { page = '1', limit = '20', unreadOnly } = req.query;
  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  const where = {
    userId,
    ...(unreadOnly === 'true' && { isRead: false }),
  };

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit as string),
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  res.json({
    success: true,
    data: { notifications, total, unreadCount },
  });
}

export async function markAsRead(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { notificationId } = req.params;

  await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });

  res.json({ success: true });
}

export async function markAllAsRead(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;

  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  res.json({ success: true, message: 'All notifications marked as read' });
}
