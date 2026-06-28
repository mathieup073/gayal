import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { uploadPhoto, deletePhoto, setAvatar, reorderPhotos } from '../controllers/photo.controller';
import { authenticate } from '../middleware/auth.middleware';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Multer config
const storage = multer.diskStorage({
  destination: '/tmp/uploads/',
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Only JPEG, PNG, and WebP images are allowed', 400));
    }
  },
});

router.use(authenticate);

router.post('/upload', upload.single('photo'), uploadPhoto);
router.delete('/:photoId', deletePhoto);
router.put('/:photoId/avatar', setAvatar);
router.put('/reorder', reorderPhotos);

export default router;
