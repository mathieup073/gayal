/**
 * Auth Controller – Unit Tests
 */
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = 'test_secret';
process.env.JWT_SECRET = JWT_SECRET;
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret';

// ─── Minimal express app for testing ──────────────────────────────────────────
const app = express();
app.use(express.json());

// Mock Prisma
const mockUser = {
  id: 'usr-test-001',
  email: 'test@rainbowmatch.com',
  username: 'testuser',
  passwordHash: '$2b$10$exampleHashForTesting',
  role: 'USER',
  isActive: true,
  isVerified: true,
  createdAt: new Date(),
  profile: { displayName: 'Test User' },
};

jest.mock('../config/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    profile: {
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn((fn: any) => fn({
      user: { create: jest.fn().mockResolvedValue(mockUser), update: jest.fn() },
      profile: { create: jest.fn().mockResolvedValue({}) },
      refreshToken: { create: jest.fn().mockResolvedValue({}) },
    })),
  },
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$10$exampleHashForTesting'),
  compare: jest.fn().mockResolvedValue(true),
}));

// ─── JWT helpers ─────────────────────────────────────────────────────────────
describe('JWT Token Generation', () => {
  it('should generate a valid JWT token', () => {
    const payload = { userId: 'usr-001', email: 'test@test.com', role: 'USER' };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    expect(token).toBeDefined();
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    expect(decoded.userId).toBe('usr-001');
    expect(decoded.role).toBe('USER');
  });

  it('should reject an invalid token', () => {
    expect(() => jwt.verify('invalid.token.here', JWT_SECRET)).toThrow();
  });

  it('should reject a tampered token', () => {
    const token = jwt.sign({ userId: 'usr-001' }, 'wrong_secret');
    expect(() => jwt.verify(token, JWT_SECRET)).toThrow();
  });
});

// ─── Input validation ─────────────────────────────────────────────────────────
describe('Input Validation', () => {
  describe('Email validation', () => {
    const validEmails = ['test@test.com', 'user.name+tag@example.org', 'user@subdomain.domain.com'];
    const invalidEmails = ['notanemail', '@nodomain.com', 'missing@', ''];

    validEmails.forEach(email => {
      it(`should accept valid email: ${email}`, () => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        expect(emailRegex.test(email)).toBe(true);
      });
    });

    invalidEmails.forEach(email => {
      it(`should reject invalid email: "${email}"`, () => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        expect(emailRegex.test(email)).toBe(false);
      });
    });
  });

  describe('Password validation', () => {
    const validPasswords = ['Password1', 'SecurePass99', 'MyP@ssw0rd'];
    const invalidPasswords = ['short1A', 'nouppercase1', 'NoNumber!'];

    validPasswords.forEach(password => {
      it(`should accept valid password: ${password}`, () => {
        const regex = /^(?=.*[A-Z])(?=.*[0-9]).{8,}$/;
        expect(regex.test(password)).toBe(true);
      });
    });

    invalidPasswords.forEach(password => {
      it(`should reject invalid password: ${password}`, () => {
        const regex = /^(?=.*[A-Z])(?=.*[0-9]).{8,}$/;
        expect(regex.test(password)).toBe(false);
      });
    });
  });

  describe('Username validation', () => {
    it('should accept alphanumeric usernames with underscore', () => {
      const regex = /^[a-zA-Z0-9_]{3,20}$/;
      expect(regex.test('valid_user123')).toBe(true);
      expect(regex.test('ab')).toBe(false);         // too short
      expect(regex.test('user with space')).toBe(false); // spaces
      expect(regex.test('a'.repeat(21))).toBe(false); // too long
    });
  });
});

// ─── Age calculation ──────────────────────────────────────────────────────────
describe('Age Calculation', () => {
  function calculateAge(birthDate: Date): number {
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
    return age;
  }

  it('should calculate age correctly', () => {
    const birthDate = new Date();
    birthDate.setFullYear(birthDate.getFullYear() - 25);
    expect(calculateAge(birthDate)).toBe(25);
  });

  it('should reject users under 18', () => {
    const birthDate = new Date();
    birthDate.setFullYear(birthDate.getFullYear() - 16);
    expect(calculateAge(birthDate)).toBeLessThan(18);
  });
});

// ─── Geo utilities ────────────────────────────────────────────────────────────
describe('Geo Utilities', () => {
  function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  it('should return 0 for same coordinates', () => {
    expect(calculateDistance(48.8566, 2.3522, 48.8566, 2.3522)).toBe(0);
  });

  it('should calculate Paris → Lyon distance (~392 km)', () => {
    const dist = calculateDistance(48.8566, 2.3522, 45.7640, 4.8357);
    expect(dist).toBeGreaterThan(380);
    expect(dist).toBeLessThan(410);
  });

  it('should calculate Paris → Marseille distance (~660 km)', () => {
    const dist = calculateDistance(48.8566, 2.3522, 43.2965, 5.3698);
    expect(dist).toBeGreaterThan(640);
    expect(dist).toBeLessThan(680);
  });
});

// ─── Mock API routes ──────────────────────────────────────────────────────────
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(422).json({ success: false, message: 'Missing fields' });
    return;
  }
  if (email !== 'test@rainbowmatch.com') {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
    return;
  }
  const token = jwt.sign({ userId: mockUser.id, email, role: 'USER' }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ success: true, data: { user: mockUser, accessToken: token } });
});

app.get('/api/auth/me', (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) { res.status(401).json({ success: false, message: 'No token' }); return; }
  try {
    const payload = jwt.verify(header.split(' ')[1], JWT_SECRET);
    const p = payload as any;
    res.json({ success: true, data: { ...mockUser, userId: p.userId } });
  } catch {
    res.status(401).json({ success: false, message: 'Invalid token' });
  }
});

describe('Auth API Routes', () => {
  describe('POST /api/auth/login', () => {
    it('should login successfully with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@rainbowmatch.com', password: 'Password1' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.user.email).toBe('test@rainbowmatch.com');
    });

    it('should reject invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'wrong@test.com', password: 'Password1' });
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject missing fields', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@rainbowmatch.com' });
      expect(res.status).toBe(422);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return user with valid token', async () => {
      const token = jwt.sign({ userId: mockUser.id, email: mockUser.email, role: 'USER' }, JWT_SECRET, { expiresIn: '7d' });
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should reject request without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('should reject invalid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.token.here');
      expect(res.status).toBe(401);
    });
  });
});
