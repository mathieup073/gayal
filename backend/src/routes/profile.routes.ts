import { Router } from 'express';
import { body, param } from 'express-validator';
import { getProfile, updateProfile, updateLocation, deleteAccount } from '../controllers/profile.controller';
import { authenticate, optionalAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

router.get('/:userId', param('userId').isUUID(), validate, optionalAuth, getProfile);

router.put(
  '/',
  authenticate,
  [
    body('displayName').optional().isLength({ min: 2, max: 50 }).trim(),
    body('bio').optional().isLength({ max: 500 }),
    body('height').optional().isInt({ min: 100, max: 250 }),
    body('interests').optional().isArray().withMessage('Interests must be an array'),
    body('minAgePreference').optional().isInt({ min: 18, max: 99 }),
    body('maxAgePreference').optional().isInt({ min: 18, max: 99 }),
    body('maxDistance').optional().isInt({ min: 1, max: 500 }),
  ],
  validate,
  updateProfile
);

router.put(
  '/location',
  authenticate,
  [
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
    body('city').optional().isLength({ max: 100 }),
    body('country').optional().isLength({ max: 100 }),
  ],
  validate,
  updateLocation
);

router.delete('/account', authenticate, deleteAccount);

export default router;
