import { Request, Response } from 'express';
import { prisma } from '../config/database';

/**
 * GET /api/admin/stats
 */
export async function getDashboardStats(req: Request, res: Response): Promise<void> {
  const [
    totalUsers,
    activeUsers,
    totalMatches,
    totalMessages,
    totalReports,
    pendingReports,
    newUsersToday,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.match.count(),
    prisma.message.count(),
    prisma.report.count(),
    prisma.report.count({ where: { isReviewed: false } }),
    prisma.user.count({
      where: {
        createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      totalUsers,
      activeUsers,
      inactiveUsers: totalUsers - activeUsers,
      totalMatches,
      totalMessages,
      totalReports,
      pendingReports,
      newUsersToday,
    },
  });
}

/**
 * GET /api/admin/users
 */
export async function getUsers(req: Request, res: Response): Promise<void> {
  const { page = '1', limit = '20', search, role, isActive } = req.query;
  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  const where = {
    ...(search && {
      OR: [
        { email: { contains: search as string, mode: 'insensitive' as const } },
        { username: { contains: search as string, mode: 'insensitive' as const } },
      ],
    }),
    ...(role && { role: role as 'USER' | 'ADMIN' }),
    ...(isActive !== undefined && { isActive: isActive === 'true' }),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: {
        profile: { select: { displayName: true, city: true } },
        _count: { select: { sentLikes: true, sentMessages: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit as string),
    }),
    prisma.user.count({ where }),
  ]);

  res.json({
    success: true,
    data: {
      users,
      pagination: { page: parseInt(page as string), limit: parseInt(limit as string), total },
    },
  });
}

/**
 * PUT /api/admin/users/:userId/status
 */
export async function updateUserStatus(req: Request, res: Response): Promise<void> {
  const { userId } = req.params;
  const { isActive } = req.body;

  const user = await prisma.user.update({
    where: { id: userId },
    data: { isActive },
  });

  res.json({
    success: true,
    message: `User ${isActive ? 'activated' : 'suspended'}`,
    data: { id: user.id, isActive: user.isActive },
  });
}

/**
 * GET /api/admin/reports
 */
export async function getReports(req: Request, res: Response): Promise<void> {
  const { page = '1', limit = '20', isReviewed } = req.query;
  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  const where = {
    ...(isReviewed !== undefined && { isReviewed: isReviewed === 'true' }),
  };

  const [reports, total] = await Promise.all([
    prisma.report.findMany({
      where,
      include: {
        reporter: { include: { profile: { select: { displayName: true } } } },
        reported: { include: { profile: { select: { displayName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit as string),
    }),
    prisma.report.count({ where }),
  ]);

  res.json({
    success: true,
    data: {
      reports,
      pagination: { page: parseInt(page as string), limit: parseInt(limit as string), total },
    },
  });
}

/**
 * PUT /api/admin/reports/:reportId/review
 */
export async function reviewReport(req: Request, res: Response): Promise<void> {
  const { reportId } = req.params;

  await prisma.report.update({
    where: { id: reportId },
    data: { isReviewed: true },
  });

  res.json({ success: true, message: 'Report marked as reviewed' });
}
