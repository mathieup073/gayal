import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { calculateAge } from '../utils/geoUtils';

/**
 * GET /api/profile/:userId
 */
export async function getProfile(req: Request, res: Response): Promise<void> {
  const { userId } = req.params;

  const user = await prisma.user.findUnique({
    where: { id: userId, isActive: true },
    include: {
      profile: true,
      photos: { orderBy: { order: 'asc' } },
    },
  });

  if (!user || !user.profile) {
    throw new AppError('Profile not found', 404);
  }

  // Check if blocked
  if (req.user) {
    const blocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: req.user.userId, blockedId: userId },
          { blockerId: userId, blockedId: req.user.userId },
        ],
      },
    });
    if (blocked) throw new AppError('Profile not available', 404);
  }

  res.json({
    success: true,
    data: {
      id: user.id,
      username: user.username,
      lastSeenAt: user.lastSeenAt,
      profile: {
        ...user.profile,
        age: calculateAge(user.profile.birthDate),
        // Hide exact location for privacy — show city only
        latitude: undefined,
        longitude: undefined,
      },
      photos: user.photos,
    },
  });
}

/**
 * PUT /api/profile
 */
export async function updateProfile(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const {
    displayName,
    bio,
    birthDate,
    height,
    bodyType,
    lookingFor,
    relationshipType,
    interests,
    minAgePreference,
    maxAgePreference,
    maxDistance,
  } = req.body;

  // Calculate completeness
  const fields = [displayName, bio, birthDate, height, bodyType, lookingFor, interests?.length > 0];
  const completed = fields.filter(Boolean).length;
  const profileCompleteness = Math.round((completed / fields.length) * 100);

  const profile = await prisma.profile.upsert({
    where: { userId },
    update: {
      displayName,
      bio,
      birthDate: birthDate ? new Date(birthDate) : undefined,
      height,
      bodyType,
      lookingFor,
      relationshipType,
      interests: interests || [],
      minAgePreference,
      maxAgePreference,
      maxDistance,
      profileCompleteness,
    },
    create: {
      userId,
      displayName,
      bio,
      birthDate: new Date(birthDate),
      height,
      bodyType,
      lookingFor,
      relationshipType,
      interests: interests || [],
      minAgePreference,
      maxAgePreference,
      maxDistance,
      profileCompleteness,
    },
  });

  res.json({
    success: true,
    message: 'Profile updated',
    data: profile,
  });
}

/**
 * PUT /api/profile/location
 */
export async function updateLocation(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { latitude, longitude, city, country } = req.body;

  const profile = await prisma.profile.update({
    where: { userId },
    data: { latitude, longitude, city, country },
  });

  res.json({
    success: true,
    message: 'Location updated',
    data: { city: profile.city, country: profile.country },
  });
}

/**
 * DELETE /api/profile/account
 */
export async function deleteAccount(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;

  await prisma.user.update({
    where: { id: userId },
    data: { isActive: false, email: `deleted_${Date.now()}@deleted.com` },
  });

  // Invalidate all tokens
  await prisma.refreshToken.deleteMany({ where: { userId } });

  res.json({ success: true, message: 'Account deleted successfully' });
}
