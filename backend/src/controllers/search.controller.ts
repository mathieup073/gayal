import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { getBoundingBox, calculateDistance, calculateAge } from '../utils/geoUtils';

/**
 * GET /api/search
 * Filter users by age, distance, interests
 */
export async function searchUsers(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const {
    minAge = '18',
    maxAge = '99',
    maxDistance = '50',
    interests,
    page = '1',
    limit = '20',
  } = req.query;

  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

  // Get current user's location
  const currentUserProfile = await prisma.profile.findUnique({ where: { userId } });

  // Get users this person already liked
  const likedUserIds = await prisma.like.findMany({
    where: { senderId: userId },
    select: { receiverId: true },
  });

  // Get blocked users
  const blockedIds = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });

  const excludeIds = [
    userId,
    ...likedUserIds.map((l) => l.receiverId),
    ...blockedIds.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)),
  ];

  // Calculate date range for age filter
  const now = new Date();
  const maxBirthDate = new Date(now.getFullYear() - parseInt(minAge as string), now.getMonth(), now.getDate());
  const minBirthDate = new Date(now.getFullYear() - parseInt(maxAge as string), now.getMonth(), now.getDate());

  // Build where clause
  const interestFilter =
    interests && (interests as string).length > 0
      ? { hasSome: (interests as string).split(',') }
      : undefined;

  // Bounding box for geo filter
  let geoFilter = {};
  if (currentUserProfile?.latitude && currentUserProfile?.longitude) {
    const box = getBoundingBox(
      currentUserProfile.latitude,
      currentUserProfile.longitude,
      parseInt(maxDistance as string)
    );
    geoFilter = {
      latitude: { gte: box.minLat, lte: box.maxLat },
      longitude: { gte: box.minLon, lte: box.maxLon },
    };
  }

  const users = await prisma.user.findMany({
    where: {
      id: { notIn: excludeIds },
      isActive: true,
      profile: {
        birthDate: { gte: minBirthDate, lte: maxBirthDate },
        ...(interestFilter && { interests: interestFilter }),
        ...geoFilter,
      },
    },
    include: {
      profile: {
        select: {
          displayName: true,
          bio: true,
          birthDate: true,
          city: true,
          country: true,
          interests: true,
          avatarUrl: true,
          latitude: true,
          longitude: true,
        },
      },
      photos: { orderBy: { order: 'asc' }, take: 3 },
    },
    skip,
    take: parseInt(limit as string),
    orderBy: { createdAt: 'desc' },
  });

  const results = users.map((user) => {
    let distance: number | null = null;
    if (
      currentUserProfile?.latitude &&
      currentUserProfile?.longitude &&
      user.profile?.latitude &&
      user.profile?.longitude
    ) {
      distance = calculateDistance(
        currentUserProfile.latitude,
        currentUserProfile.longitude,
        user.profile.latitude,
        user.profile.longitude
      );
    }

    return {
      id: user.id,
      username: user.username,
      lastSeenAt: user.lastSeenAt,
      distance,
      profile: user.profile
        ? {
            displayName: user.profile.displayName,
            bio: user.profile.bio,
            age: calculateAge(user.profile.birthDate),
            city: user.profile.city,
            country: user.profile.country,
            interests: user.profile.interests,
            avatarUrl: user.profile.avatarUrl,
          }
        : null,
      photos: user.photos,
    };
  });

  res.json({
    success: true,
    data: {
      users: results,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
      },
    },
  });
}
