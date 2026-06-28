import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // Create admin user
  const adminPasswordHash = await bcrypt.hash('Admin123!', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@rainbowmatch.com' },
    update: {},
    create: {
      email: 'admin@rainbowmatch.com',
      username: 'admin',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isVerified: true,
      profile: {
        create: {
          displayName: 'Admin',
          birthDate: new Date('1990-01-01'),
          profileCompleteness: 100,
        },
      },
    },
  });

  // Create demo users
  const users = [
    { email: 'alex@demo.com', username: 'alex_demo', name: 'Alex', city: 'Paris', lat: 48.8566, lng: 2.3522 },
    { email: 'thomas@demo.com', username: 'thomas_demo', name: 'Thomas', city: 'Lyon', lat: 45.7640, lng: 4.8357 },
    { email: 'lucas@demo.com', username: 'lucas_demo', name: 'Lucas', city: 'Marseille', lat: 43.2965, lng: 5.3698 },
  ];

  for (const u of users) {
    const hash = await bcrypt.hash('Demo123!', 12);
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        username: u.username,
        passwordHash: hash,
        isVerified: true,
        profile: {
          create: {
            displayName: u.name,
            bio: `Salut ! Je suis ${u.name} et je cherche à rencontrer de nouvelles personnes 🌈`,
            birthDate: new Date('1995-06-15'),
            city: u.city,
            country: 'France',
            latitude: u.lat,
            longitude: u.lng,
            interests: ['musique', 'cinéma', 'voyage', 'cuisine'],
            profileCompleteness: 80,
          },
        },
      },
    });
  }

  console.log('✅ Seed completed!');
  console.log(`Admin: admin@rainbowmatch.com / Admin123!`);
  console.log(`Demo: alex@demo.com / Demo123!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
