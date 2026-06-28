import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import { prisma } from '../config/database';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

// Block a user
router.post(
  '/block/:targetUserId',
  [param('targetUserId').isUUID(), body('reason').optional().isLength({ max: 500 })],
  validate,
  async (req: Request, res: Response) => {
    const blockerId = req.user!.userId;
    const { targetUserId } = req.params;

    if (blockerId === targetUserId) throw new AppError('Cannot block yourself', 400);

    await prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId: targetUserId } },
      update: {},
      create: { blockerId, blockedId: targetUserId, reason: req.body.reason },
    });

    // Remove any likes between users
    await prisma.like.deleteMany({
      where: {
        OR: [
          { senderId: blockerId, receiverId: targetUserId },
          { senderId: targetUserId, receiverId: blockerId },
        ],
      },
    });

    res.json({ success: true, message: 'User blocked' });
  }
);

// Unblock a user
router.delete(
  '/block/:targetUserId',
  [param('targetUserId').isUUID()],
  validate,
  async (req: Request, res: Response) => {
    const blockerId = req.user!.userId;
    const { targetUserId } = req.params;

    await prisma.block.deleteMany({
      where: { blockerId, blockedId: targetUserId },
    });

    res.json({ success: true, message: 'User unblocked' });
  }
);

// Report a user
router.post(
  '/report/:targetUserId',
  [
    param('targetUserId').isUUID(),
    body('reason').isLength({ min: 3, max: 100 }).withMessage('Reason required'),
    body('description').optional().isLength({ max: 1000 }),
  ],
  validate,
  async (req: Request, res: Response) => {
    const reporterId = req.user!.userId;
    const { targetUserId } = req.params;
    const { reason, description } = req.body;

    if (reporterId === targetUserId) throw new AppError('Cannot report yourself', 400);

    await prisma.report.create({
      data: { reporterId, reportedId: targetUserId, reason, description },
    });

    res.status(201).json({ success: true, message: 'Report submitted' });
  }
);

export default router;
