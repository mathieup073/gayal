import { Router } from 'express';
import { body, param } from 'express-validator';
import { getMessages, sendMessage, deleteMessage } from '../controllers/message.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

router.use(authenticate);

router.get('/:matchId', [param('matchId').isUUID()], validate, getMessages);

router.post(
  '/:matchId',
  [
    param('matchId').isUUID(),
    body('content').isLength({ min: 1, max: 2000 }).trim().withMessage('Message must be 1-2000 chars'),
  ],
  validate,
  sendMessage
);

router.delete('/:messageId', [param('messageId').isUUID()], validate, deleteMessage);

export default router;
