import { Request, Response } from 'express';
import { LikeStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { io } from '../index';
import { calculateAge } from '../utils/geoUtils';

/**
 * POST /api/matches/like/:targetUserId
 */
export async function likeUser(req: Request, res: Response): Promise<void> {
  const senderId = req.user!.userId;
  const { targetUserId } = req.params;

  if (senderId === targetUserId) {
    throw new AppError('You cannot like yourself', 400);
  }

  // Check if target exists
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId, isActive: true },
    include: { profile: { select: { displayName: true } } },
  });
  if (!targetUser) throw new AppError('User not found', 404);

  // Check for existing like
  const existingLike = await prisma.like.findUnique({
    where: { senderId_receiverId: { senderId, receiverId: targetUserId } },
  });
  if (existingLike) throw new AppError('Already liked this user', 409);

  // Check if the other user already liked us → mutual like = MATCH
  const reverseLike = await prisma.like.findUnique({
    where: { senderId_receiverId: { senderId: targetUserId, receiverId: senderId } },
  });

  let isMatch = false;
  let match = null;

  if (reverseLike) {
    // Create match!
    const like = await prisma.like.create({
      data: { senderId, receiverId: targetUserId, status: LikeStatus.MATCHED },
    });

    // Update reverse like status
    await prisma.like.update({
      where: { id: reverseLike.id },
      data: { status: LikeStatus.MATCHED },
    });

    // Create match record
    match = await prisma.match.create({
      data: {
        likeId: like.id,
        user1Id: senderId,
        user2Id: targetUserId,
      },
    });

    isMatch = true;

    // Notify both users via Socket.IO
    const senderProfile = await prisma.profile.findUnique({ where: { userId: senderId } });
    io.to(`user:${targetUserId}`).emit('match:new', {
      matchId: match.id,
      user: {
        id: senderId,
        displayName: senderProfile?.displayName,
        avatarUrl: senderProfile?.avatarUrl,
      },
    });

    // Create notifications
    await prisma.notification.createMany({
      data: [
        {
          userId: targetUserId,
          type: 'MATCH',
          title: "It's a match! 🎉",
          body: `You and ${senderProfile?.displayName} liked each other`,
          data: { matchId: match.id },
        },
        {
          userId: senderId,
          type: 'MATCH',
          title: "It's a match! 🎉",
          body: `You and ${targetUser.profile?.displayName} liked each other`,
          data: { matchId: match.id },
        },
      ],
    });
  } else {
    // Just a like
    await prisma.like.create({
      data: { senderId, receiverId: targetUserId },
    });

    // Notify the liked user
    io.to(`user:${targetUserId}`).emit('like:new', { fromUserId: senderId });

    await prisma.notification.create({
      data: {
        userId: targetUserId,
        type: 'LIKE',
        title: 'Someone liked you! 💙',
        body: 'Someone is interested in your profile',
        data: { fromUserId: senderId },
      },
    });
  }

  res.json({
    success: true,
    message: isMatch ? "It's a match! 🎉" : 'Like sent',
    data: { isMatch, matchId: match?.id },
  });
}

/**
 * DELETE /api/matches/unlike/:targetUserId
 */
export async function unlikeUser(req: Request, res: Response): Promise<void> {
  const senderId = req.user!.userId;
  const { targetUserId } = req.params;

  await prisma.like.deleteMany({
    where: { senderId, receiverId: targetUserId },
  });

  res.json({ success: true, message: 'Like removed' });
}

/**
 * GET /api/matches
 */
export async function getMatches(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { page = '1', limit = '20' } = req.query;
  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  const matches = await prisma.match.findMany({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
    include: {
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { createdAt: 'desc' },
    skip,
    take: parseInt(limit as string),
  });

  // Fetch the other user's info for each match
  const matchesWithUsers = await Promise.all(
    matches.map(async (match) => {
      const otherUserId = match.user1Id === userId ? match.user2Id : match.user1Id;
      const otherUser = await prisma.user.findUnique({
        where: { id: otherUserId },
        include: {
          profile: { select: { displayName: true, avatarUrl: true, birthDate: true } },
        },
      });

      const unreadCount = await prisma.message.count({
        where: {
          matchId: match.id,
          senderId: { not: userId },
          isRead: false,
        },
      });

      return {
        id: match.id,
        createdAt: match.createdAt,
        lastMessage: match.messages[0] || null,
        unreadCount,
        user: otherUser
          ? {
              id: otherUser.id,
              username: otherUser.username,
              displayName: otherUser.profile?.displayName,
              avatarUrl: otherUser.profile?.avatarUrl,
              age: otherUser.profile?.birthDate
                ? calculateAge(otherUser.profile.birthDate)
                : null,
            }
          : null,
      };
    })
  );

  res.json({
    success: true,
    data: {
      matches: matchesWithUsers,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: await prisma.match.count({
          where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
        }),
      },
    },
  });
}

/**
 * GET /api/matches/likes/received
 */
export async function getReceivedLikes(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;

  const likes = await prisma.like.findMany({
    where: { receiverId: userId, status: 'PENDING' },
    include: {
      sender: {
        include: {
          profile: { select: { displayName: true, avatarUrl: true, birthDate: true, city: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  res.json({
    success: true,
    data: likes.map((like) => ({
      id: like.id,
      createdAt: like.createdAt,
      user: {
        id: like.sender.id,
        username: like.sender.username,
        displayName: like.sender.profile?.displayName,
        avatarUrl: like.sender.profile?.avatarUrl,
        age: like.sender.profile?.birthDate
          ? calculateAge(like.sender.profile.birthDate)
          : null,
        city: like.sender.profile?.city,
      },
    })),
  });
}
