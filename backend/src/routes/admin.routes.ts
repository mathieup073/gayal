import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth.middleware';
import { getDashboardStats, getUsers, updateUserStatus, getReports, reviewReport } from '../controllers/admin.controller';

const router = Router();

router.use(authenticate, requireAdmin);

router.get('/stats', getDashboardStats);
router.get('/users', getUsers);
router.put('/users/:userId/status', updateUserStatus);
router.get('/reports', getReports);
router.put('/reports/:reportId/review', reviewReport);

export default router;
