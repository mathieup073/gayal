import { Router } from 'express';
import { param } from 'express-validator';
import { likeUser, unlikeUser, getMatches, getReceivedLikes } from '../controllers/match.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { likeRateLimiter } from '../middleware/rateLimiter';

const router = Router();

router.use(authenticate);

router.get('/', getMatches);
router.get('/likes/received', getReceivedLikes);

router.post(
  '/like/:targetUserId',
  likeRateLimiter,
  [param('targetUserId').isUUID()],
  validate,
  likeUser
);

router.delete(
  '/unlike/:targetUserId',
  [param('targetUserId').isUUID()],
  validate,
  unlikeUser
);

export default router;
