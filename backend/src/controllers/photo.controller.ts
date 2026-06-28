import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary';

const MAX_PHOTOS = 6;

/**
 * POST /api/photos/upload
 */
export async function uploadPhoto(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;

  if (!req.file) throw new AppError('No file provided', 400);

  // Check photo count
  const photoCount = await prisma.photo.count({ where: { userId } });
  if (photoCount >= MAX_PHOTOS) {
    throw new AppError(`Maximum ${MAX_PHOTOS} photos allowed`, 400);
  }

  const { url, publicId } = await uploadToCloudinary(req.file.path, `rainbowmatch/users/${userId}`);

  const isAvatar = photoCount === 0;

  const photo = await prisma.photo.create({
    data: {
      userId,
      url,
      publicId,
      isAvatar,
      order: photoCount,
    },
  });

  // If it's the first photo, set it as avatar
  if (isAvatar) {
    await prisma.profile.update({
      where: { userId },
      data: { avatarUrl: url, avatarPublicId: publicId },
    });
  }

  res.status(201).json({
    success: true,
    message: 'Photo uploaded',
    data: photo,
  });
}

/**
 * DELETE /api/photos/:photoId
 */
export async function deletePhoto(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { photoId } = req.params;

  const photo = await prisma.photo.findUnique({ where: { id: photoId } });
  if (!photo) throw new AppError('Photo not found', 404);
  if (photo.userId !== userId) throw new AppError('Not authorized', 403);

  // Delete from Cloudinary
  await deleteFromCloudinary(photo.publicId);

  await prisma.photo.delete({ where: { id: photoId } });

  // If it was the avatar, set another photo as avatar
  if (photo.isAvatar) {
    const nextPhoto = await prisma.photo.findFirst({
      where: { userId, id: { not: photoId } },
      orderBy: { order: 'asc' },
    });

    if (nextPhoto) {
      await prisma.photo.update({ where: { id: nextPhoto.id }, data: { isAvatar: true } });
      await prisma.profile.update({
        where: { userId },
        data: { avatarUrl: nextPhoto.url, avatarPublicId: nextPhoto.publicId },
      });
    } else {
      await prisma.profile.update({
        where: { userId },
        data: { avatarUrl: null, avatarPublicId: null },
      });
    }
  }

  res.json({ success: true, message: 'Photo deleted' });
}

/**
 * PUT /api/photos/:photoId/avatar
 */
export async function setAvatar(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { photoId } = req.params;

  const photo = await prisma.photo.findUnique({ where: { id: photoId } });
  if (!photo) throw new AppError('Photo not found', 404);
  if (photo.userId !== userId) throw new AppError('Not authorized', 403);

  // Reset all avatars
  await prisma.photo.updateMany({ where: { userId }, data: { isAvatar: false } });
  await prisma.photo.update({ where: { id: photoId }, data: { isAvatar: true } });
  await prisma.profile.update({
    where: { userId },
    data: { avatarUrl: photo.url, avatarPublicId: photo.publicId },
  });

  res.json({ success: true, message: 'Avatar updated' });
}

/**
 * PUT /api/photos/reorder
 */
export async function reorderPhotos(req: Request, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const { photoIds } = req.body as { photoIds: string[] };

  // Verify all photos belong to user
  const photos = await prisma.photo.findMany({ where: { userId } });
  const userPhotoIds = photos.map((p) => p.id);

  if (!photoIds.every((id) => userPhotoIds.includes(id))) {
    throw new AppError('Invalid photo IDs', 400);
  }

  await Promise.all(
    photoIds.map((id, index) =>
      prisma.photo.update({ where: { id }, data: { order: index } })
    )
  );

  res.json({ success: true, message: 'Photos reordered' });
}
