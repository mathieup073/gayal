import { Router } from 'express';
import { query } from 'express-validator';
import { searchUsers } from '../controllers/search.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

router.get(
  '/',
  authenticate,
  [
    query('minAge').optional().isInt({ min: 18, max: 99 }),
    query('maxAge').optional().isInt({ min: 18, max: 99 }),
    query('maxDistance').optional().isInt({ min: 1, max: 500 }),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  validate,
  searchUsers
);

export default router;
