/**
 * RainbowMatch – Mock API Server (no DB required)
 * Routes fully wired, responds with realistic fake data.
 * Swap for real server once PostgreSQL is configured.
 */
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import jwt from 'jsonwebtoken';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

const PORT = 4000;
const JWT_SECRET = 'dev_jwt_secret_rainbowmatch_2024';

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(helmet());
app.use(compression());
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());
app.use(morgan('dev'));

// ─── Helpers ──────────────────────────────────────────────────────────────────
function sign(payload: object) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function auth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'No authentication token provided' });
    return;
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], JWT_SECRET);
    (req as any).user = decoded;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

// ─── Mock data ────────────────────────────────────────────────────────────────
const MOCK_USERS = [
  {
    id: 'usr-001', email: 'alex@demo.com', username: 'alex_demo',
    role: 'USER', isVerified: true,
    profile: { displayName: 'Alex', bio: 'Passionné de musique 🎵', age: 28, city: 'Paris', avatarUrl: 'https://i.pravatar.cc/300?u=alex', interests: ['musique', 'cinéma', 'voyage'] },
    photos: [{ id: 'p1', url: 'https://i.pravatar.cc/800?u=alex', isAvatar: true }],
  },
  {
    id: 'usr-002', email: 'thomas@demo.com', username: 'thomas_demo',
    role: 'USER', isVerified: true,
    profile: { displayName: 'Thomas', bio: 'Amoureux des voyages 🌍', age: 31, city: 'Lyon', avatarUrl: 'https://i.pravatar.cc/300?u=thomas', interests: ['voyage', 'cuisine', 'sport'] },
    photos: [{ id: 'p2', url: 'https://i.pravatar.cc/800?u=thomas', isAvatar: true }],
  },
  {
    id: 'usr-003', email: 'lucas@demo.com', username: 'lucas_demo',
    role: 'USER', isVerified: true,
    profile: { displayName: 'Lucas', bio: 'Chef cuisinier 🍳', age: 25, city: 'Marseille', avatarUrl: 'https://i.pravatar.cc/300?u=lucas', interests: ['cuisine', 'art', 'musique'] },
    photos: [{ id: 'p3', url: 'https://i.pravatar.cc/800?u=lucas', isAvatar: true }],
  },
  {
    id: 'usr-004', email: 'antoine@demo.com', username: 'antoine_demo',
    role: 'USER', isVerified: true,
    profile: { displayName: 'Antoine', bio: 'Sportif et aventurier 🏔️', age: 29, city: 'Bordeaux', avatarUrl: 'https://i.pravatar.cc/300?u=antoine', interests: ['sport', 'nature', 'voyage'] },
    photos: [{ id: 'p4', url: 'https://i.pravatar.cc/800?u=antoine', isAvatar: true }],
  },
  {
    id: 'usr-005', email: 'admin@rainbowmatch.com', username: 'admin',
    role: 'ADMIN', isVerified: true,
    profile: { displayName: 'Admin', bio: '', age: 35, city: 'Paris', avatarUrl: 'https://i.pravatar.cc/300?u=admin', interests: [] },
    photos: [],
  },
];

const MOCK_MATCHES = [
  {
    id: 'match-001', createdAt: new Date(Date.now() - 86400000).toISOString(),
    user1Id: 'usr-001', user2Id: 'usr-002',
    lastMessage: { content: 'Salut Alex ! Comment tu vas ?', senderId: 'usr-002', createdAt: new Date(Date.now() - 3600000).toISOString() },
    unreadCount: 1,
  },
];

const MOCK_MESSAGES: Record<string, any[]> = {
  'match-001': [
    { id: 'msg-001', matchId: 'match-001', senderId: 'usr-001', content: 'Hey Thomas ! Ravi de matcher avec toi 😊', createdAt: new Date(Date.now() - 7200000).toISOString(), isRead: true },
    { id: 'msg-002', matchId: 'match-001', senderId: 'usr-002', content: 'Salut Alex ! Comment tu vas ?', createdAt: new Date(Date.now() - 3600000).toISOString(), isRead: false },
  ],
};

const MOCK_NOTIFICATIONS = [
  { id: 'notif-001', type: 'MATCH', title: "It's a match! 🎉", body: 'Vous et Thomas avez matché', isRead: false, createdAt: new Date(Date.now() - 86400000).toISOString() },
  { id: 'notif-002', type: 'LIKE', title: 'Quelqu\'un vous a liké 💙', body: 'Un profil est intéressé par vous', isRead: true, createdAt: new Date(Date.now() - 172800000).toISOString() },
];

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mode: 'mock', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// ─── Auth ─────────────────────────────────────────────────────────────────────
app.post('/api/auth/register', (req, res) => {
  const { email, username, password, displayName, birthDate } = req.body;
  if (!email || !username || !password || !displayName || !birthDate) {
    res.status(422).json({ success: false, message: 'Validation failed', errors: ['Missing required fields'] });
    return;
  }
  const user = { id: `usr-${Date.now()}`, email, username, role: 'USER', isVerified: false };
  const accessToken = sign({ userId: user.id, email, role: 'USER' });
  const refreshToken = sign({ userId: user.id, email, role: 'USER' });
  res.status(201).json({ success: true, message: 'Account created successfully', data: { user, accessToken, refreshToken } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = MOCK_USERS.find(u => u.email === email);
  if (!user || !password) {
    res.status(401).json({ success: false, message: 'Invalid email or password' });
    return;
  }
  const accessToken = sign({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = sign({ userId: user.id, email: user.email, role: user.role });
  res.json({ success: true, message: 'Login successful', data: { user, accessToken, refreshToken } });
});

app.post('/api/auth/refresh', (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) { res.status(400).json({ success: false, message: 'Refresh token required' }); return; }
  try {
    const payload = jwt.verify(refreshToken, JWT_SECRET) as any;
    const accessToken = sign({ userId: payload.userId, email: payload.email, role: payload.role });
    res.json({ success: true, data: { accessToken, refreshToken } });
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

app.get('/api/auth/me', auth, (req, res) => {
  const { userId } = (req as any).user;
  const user = MOCK_USERS.find(u => u.id === userId) || MOCK_USERS[0];
  res.json({ success: true, data: user });
});

app.put('/api/auth/change-password', auth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) { res.status(422).json({ success: false, message: 'Missing fields' }); return; }
  res.json({ success: true, message: 'Password changed successfully' });
});

// ─── Profile ──────────────────────────────────────────────────────────────────
app.get('/api/profile/:userId', (req, res) => {
  const user = MOCK_USERS.find(u => u.id === req.params.userId);
  if (!user) { res.status(404).json({ success: false, message: 'Profile not found' }); return; }
  res.json({ success: true, data: user });
});

app.put('/api/profile', auth, (req, res) => {
  res.json({ success: true, message: 'Profile updated', data: { ...req.body, updatedAt: new Date().toISOString() } });
});

app.put('/api/profile/location', auth, (req, res) => {
  const { latitude, longitude, city, country } = req.body;
  if (latitude === undefined || longitude === undefined) { res.status(422).json({ success: false, message: 'Latitude and longitude required' }); return; }
  res.json({ success: true, message: 'Location updated', data: { latitude, longitude, city, country } });
});

app.delete('/api/profile/account', auth, (_req, res) => {
  res.json({ success: true, message: 'Account deleted successfully' });
});

// ─── Search ───────────────────────────────────────────────────────────────────
app.get('/api/search', auth, (req, res) => {
  const { minAge = 18, maxAge = 99, maxDistance = 50, interests, page = 1, limit = 20 } = req.query;
  const { userId } = (req as any).user;
  let users = MOCK_USERS.filter(u => u.id !== userId && u.role !== 'ADMIN');

  // Age filter
  users = users.filter(u => u.profile.age >= Number(minAge) && u.profile.age <= Number(maxAge));

  // Interests filter
  if (interests) {
    const filter = (interests as string).split(',');
    users = users.filter(u => u.profile.interests.some(i => filter.includes(i)));
  }

  const results = users.map(u => ({
    id: u.id, username: u.username,
    distance: Math.floor(Math.random() * Number(maxDistance)),
    profile: u.profile,
    photos: u.photos,
  }));

  res.json({
    success: true,
    data: {
      users: results.slice(0, Number(limit)),
      pagination: { page: Number(page), limit: Number(limit), total: results.length },
    },
  });
});

// ─── Matches ──────────────────────────────────────────────────────────────────
app.get('/api/matches', auth, (req, res) => {
  const { userId } = (req as any).user;
  const matches = MOCK_MATCHES.filter(m => m.user1Id === userId || m.user2Id === userId);
  const result = matches.map(m => {
    const otherId = m.user1Id === userId ? m.user2Id : m.user1Id;
    const other = MOCK_USERS.find(u => u.id === otherId);
    return { ...m, user: other ? { id: other.id, username: other.username, ...other.profile } : null };
  });
  res.json({ success: true, data: { matches: result, pagination: { page: 1, limit: 20, total: result.length } } });
});

app.get('/api/matches/likes/received', auth, (req, res) => {
  const { userId } = (req as any).user;
  const likers = MOCK_USERS.filter(u => u.id !== userId && u.role !== 'ADMIN').slice(0, 2);
  res.json({ success: true, data: likers.map(u => ({ id: `like-${u.id}`, createdAt: new Date().toISOString(), user: { id: u.id, username: u.username, ...u.profile } })) });
});

app.post('/api/matches/like/:targetUserId', auth, (req, res) => {
  const isMatch = Math.random() > 0.5;
  const matchId = isMatch ? `match-${Date.now()}` : undefined;
  res.json({ success: true, message: isMatch ? "It's a match! 🎉" : 'Like sent', data: { isMatch, matchId } });
});

app.delete('/api/matches/unlike/:targetUserId', auth, (_req, res) => {
  res.json({ success: true, message: 'Like removed' });
});

// ─── Messages ─────────────────────────────────────────────────────────────────
app.get('/api/messages/:matchId', auth, (req, res) => {
  const msgs = MOCK_MESSAGES[req.params.matchId] || [];
  res.json({ success: true, data: { messages: msgs, pagination: { page: 1, limit: 50, total: msgs.length } } });
});

app.post('/api/messages/:matchId', auth, (req, res) => {
  const { userId } = (req as any).user;
  const { content } = req.body;
  if (!content?.trim()) { res.status(422).json({ success: false, message: 'Content required' }); return; }
  const msg = { id: `msg-${Date.now()}`, matchId: req.params.matchId, senderId: userId, content, createdAt: new Date().toISOString(), isRead: false };
  if (!MOCK_MESSAGES[req.params.matchId]) MOCK_MESSAGES[req.params.matchId] = [];
  MOCK_MESSAGES[req.params.matchId].push(msg);
  io.to(`match:${req.params.matchId}`).emit('message:new', msg);
  res.status(201).json({ success: true, data: msg });
});

app.delete('/api/messages/:messageId', auth, (_req, res) => {
  res.json({ success: true, message: 'Message deleted' });
});

// ─── Notifications ────────────────────────────────────────────────────────────
app.get('/api/notifications', auth, (_req, res) => {
  res.json({ success: true, data: { notifications: MOCK_NOTIFICATIONS, total: MOCK_NOTIFICATIONS.length, unreadCount: MOCK_NOTIFICATIONS.filter(n => !n.isRead).length } });
});

app.put('/api/notifications/read-all', auth, (_req, res) => {
  MOCK_NOTIFICATIONS.forEach(n => (n.isRead = true));
  res.json({ success: true, message: 'All notifications marked as read' });
});

app.put('/api/notifications/:notificationId/read', auth, (req, res) => {
  const n = MOCK_NOTIFICATIONS.find(n => n.id === req.params.notificationId);
  if (n) n.isRead = true;
  res.json({ success: true });
});

// ─── Photos ───────────────────────────────────────────────────────────────────
app.post('/api/photos/upload', auth, (_req, res) => {
  res.status(201).json({ success: true, message: 'Photo uploaded (mock)', data: { id: `photo-${Date.now()}`, url: `https://i.pravatar.cc/800?u=${Date.now()}`, isAvatar: false, order: 1 } });
});

app.delete('/api/photos/:photoId', auth, (_req, res) => {
  res.json({ success: true, message: 'Photo deleted' });
});

app.put('/api/photos/:photoId/avatar', auth, (_req, res) => {
  res.json({ success: true, message: 'Avatar updated' });
});

app.put('/api/photos/reorder', auth, (_req, res) => {
  res.json({ success: true, message: 'Photos reordered' });
});

// ─── Users (block/report) ─────────────────────────────────────────────────────
app.post('/api/users/block/:targetUserId', auth, (_req, res) => {
  res.json({ success: true, message: 'User blocked' });
});

app.delete('/api/users/block/:targetUserId', auth, (_req, res) => {
  res.json({ success: true, message: 'User unblocked' });
});

app.post('/api/users/report/:targetUserId', auth, (req, res) => {
  const { reason } = req.body;
  if (!reason) { res.status(422).json({ success: false, message: 'Reason required' }); return; }
  res.status(201).json({ success: true, message: 'Report submitted' });
});

// ─── Admin ────────────────────────────────────────────────────────────────────
function adminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  auth(req, res, () => {
    if ((req as any).user?.role !== 'ADMIN') { res.status(403).json({ success: false, message: 'Admin access required' }); return; }
    next();
  });
}

app.get('/api/admin/stats', adminAuth, (_req, res) => {
  res.json({ success: true, data: { totalUsers: 4, activeUsers: 4, inactiveUsers: 0, totalMatches: 1, totalMessages: 2, totalReports: 0, pendingReports: 0, newUsersToday: 1 } });
});

app.get('/api/admin/users', adminAuth, (_req, res) => {
  res.json({ success: true, data: { users: MOCK_USERS, pagination: { page: 1, limit: 20, total: MOCK_USERS.length } } });
});

app.put('/api/admin/users/:userId/status', adminAuth, (req, res) => {
  const { isActive } = req.body;
  res.json({ success: true, message: `User ${isActive ? 'activated' : 'suspended'}`, data: { id: req.params.userId, isActive } });
});

app.get('/api/admin/reports', adminAuth, (_req, res) => {
  res.json({ success: true, data: { reports: [], pagination: { page: 1, limit: 20, total: 0 } } });
});

app.put('/api/admin/reports/:reportId/review', adminAuth, (_req, res) => {
  res.json({ success: true, message: 'Report marked as reviewed' });
});

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Socket.IO ────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);
  socket.on('match:join', (matchId: string) => socket.join(`match:${matchId}`));
  socket.on('match:leave', (matchId: string) => socket.leave(`match:${matchId}`));
  socket.on('typing:start', ({ matchId }: { matchId: string }) => socket.to(`match:${matchId}`).emit('typing:start', { socketId: socket.id, matchId }));
  socket.on('typing:stop', ({ matchId }: { matchId: string }) => socket.to(`match:${matchId}`).emit('typing:stop', { socketId: socket.id, matchId }));
  socket.on('disconnect', () => console.log(`[Socket] Client disconnected: ${socket.id}`));
});

// ─── Start ────────────────────────────────────────────────────────────────────
httpServer.listen(PORT, () => {
  console.log(`
🌈 RainbowMatch Mock API
━━━━━━━━━━━━━━━━━━━━━━━━
🚀  http://localhost:${PORT}
🏥  http://localhost:${PORT}/health
📡  Socket.IO ready
━━━━━━━━━━━━━━━━━━━━━━━━
Mode: MOCK (no PostgreSQL required)

Demo accounts:
  alex@demo.com     (USER)
  thomas@demo.com   (USER)
  admin@rainbowmatch.com  (ADMIN)
  Password: any non-empty string
`);
});
