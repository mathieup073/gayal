# 🌈 RainbowMatch

> Application de rencontre entre hommes — Node.js + Next.js + PostgreSQL

---

## Stack technique

| Couche         | Technologie                        |
|----------------|------------------------------------|
| Frontend       | Next.js 14 (React + TypeScript)    |
| Backend        | Node.js + Express + TypeScript     |
| Base de données| PostgreSQL 16                      |
| ORM            | Prisma                             |
| Auth           | JWT + bcrypt                       |
| Temps réel     | Socket.IO                          |
| Images         | Cloudinary                         |
| Style          | Tailwind CSS                       |
| Cache          | Redis                              |
| Conteneurs     | Docker + docker-compose            |
| Tests          | Jest + Supertest                   |

---

## Démarrage rapide

### Prérequis

- Node.js >= 18
- Docker + Docker Compose
- Compte Cloudinary (gratuit)

### 1. Cloner et configurer

```bash
git clone https://github.com/yourorg/rainbowmatch.git
cd rainbowmatch
cp backend/.env.example backend/.env
# Remplir les variables dans backend/.env
```

### 2. Lancer avec Docker (recommandé)

```bash
docker-compose up -d
```

L'API sera disponible sur `http://localhost:4000`.

### 3. Lancer en développement sans Docker

```bash
# Backend (mode mock — pas de PostgreSQL requis)
cd backend
npm install
npm run dev

# Backend (mode réel — PostgreSQL requis)
npm run dev:real

# Frontend
cd ../frontend
npm install
npm run dev
```

---

## Variables d'environnement

Copier `backend/.env.example` → `backend/.env` et remplir :

```env
# Serveur
NODE_ENV=development
PORT=4000

# Base de données
DATABASE_URL="postgresql://user:password@localhost:5432/rainbowmatch?schema=public"

# JWT
JWT_SECRET=your_very_secure_secret_min_32_chars
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_very_secure_refresh_secret
JWT_REFRESH_EXPIRES_IN=30d

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Frontend
FRONTEND_URL=http://localhost:3000
```

---

## Scripts disponibles

```bash
# Développement
npm run dev           # Serveur mock (sans PostgreSQL)
npm run dev:real      # Serveur réel (PostgreSQL requis)

# Production
npm run build         # Compile TypeScript → dist/
npm start             # Lance dist/server.js

# Base de données
npm run prisma:migrate   # Migrations dev
npm run prisma:seed      # Données de test
npm run prisma:studio    # Interface Prisma Studio

# Tests
npm test              # Lance tous les tests
npm run test:coverage # Avec rapport de couverture

# Docker
npm run docker:up     # docker-compose up -d
npm run docker:down   # docker-compose down
npm run docker:logs   # Logs en temps réel
```

---

## Architecture

```
rainbowmatch/
├── backend/
│   ├── src/
│   │   ├── config/          # DB, Cloudinary, Socket, env
│   │   ├── controllers/     # Auth, Profile, Match, Message…
│   │   ├── middleware/       # Auth JWT, erreurs, rate limit, validation
│   │   ├── routes/          # Express routes
│   │   ├── utils/           # JWT helpers, géolocalisation
│   │   ├── __tests__/       # Tests unitaires Jest
│   │   ├── server.ts        # Serveur production (avec Prisma)
│   │   └── server-mock.ts   # Serveur mock (sans PostgreSQL)
│   ├── prisma/
│   │   ├── schema.prisma    # Modèles de données
│   │   └── seed.ts          # Données de test
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/             # Pages Next.js (App Router)
│   │   ├── components/      # Composants React
│   │   ├── hooks/           # Custom hooks (useAuth, useSocket…)
│   │   ├── lib/             # API client, utils
│   │   └── types/           # Types TypeScript
│   └── package.json
├── docker-compose.yml
└── README.md
```

---

## API Endpoints

### Auth
| Méthode | Route                       | Description          |
|---------|-----------------------------|----------------------|
| POST    | /api/auth/register          | Inscription          |
| POST    | /api/auth/login             | Connexion            |
| POST    | /api/auth/refresh           | Rafraîchir le token  |
| POST    | /api/auth/logout            | Déconnexion          |
| GET     | /api/auth/me                | Profil connecté      |
| PUT     | /api/auth/change-password   | Changer mot de passe |

### Profil
| Méthode | Route                     | Description           |
|---------|---------------------------|-----------------------|
| GET     | /api/profile/:userId      | Voir un profil        |
| PUT     | /api/profile              | Modifier son profil   |
| PUT     | /api/profile/location     | Mettre à jour position|
| DELETE  | /api/profile/account      | Supprimer le compte   |

### Matchs & Likes
| Méthode | Route                          | Description         |
|---------|--------------------------------|---------------------|
| GET     | /api/matches                   | Mes matchs          |
| GET     | /api/matches/likes/received    | Likes reçus         |
| POST    | /api/matches/like/:id          | Liker un profil     |
| DELETE  | /api/matches/unlike/:id        | Retirer un like     |

### Messages
| Méthode | Route                    | Description          |
|---------|--------------------------|----------------------|
| GET     | /api/messages/:matchId   | Historique messages  |
| POST    | /api/messages/:matchId   | Envoyer un message   |
| DELETE  | /api/messages/:messageId | Supprimer un message |

### Photos
| Méthode | Route                      | Description          |
|---------|----------------------------|----------------------|
| POST    | /api/photos/upload         | Uploader une photo   |
| DELETE  | /api/photos/:id            | Supprimer une photo  |
| PUT     | /api/photos/:id/avatar     | Définir comme avatar |
| PUT     | /api/photos/reorder        | Réordonner les photos|

### Admin (rôle ADMIN requis)
| Méthode | Route                           | Description         |
|---------|---------------------------------|---------------------|
| GET     | /api/admin/stats                | Statistiques        |
| GET     | /api/admin/users                | Liste des users     |
| PUT     | /api/admin/users/:id/status     | Activer/suspendre   |
| GET     | /api/admin/reports              | Signalements        |

---

## Socket.IO Events

### Client → Serveur
```
match:join     { matchId }  — Rejoindre une conversation
match:leave    { matchId }  — Quitter une conversation
typing:start   { matchId }  — Indicateur de frappe
typing:stop    { matchId }  — Arrêt de frappe
```

### Serveur → Client
```
message:new    { id, content, senderId, createdAt }
message:deleted { messageId }
match:new      { matchId, user }
like:new       { fromUserId }
typing:start   { userId, matchId }
typing:stop    { userId, matchId }
user:online    { userId }
user:offline   { userId }
notification:new { type, title, matchId }
```

---

## Comptes de test (mode mock)

| Email                       | Mot de passe | Rôle  |
|-----------------------------|--------------|-------|
| alex@demo.com               | n'importe    | USER  |
| thomas@demo.com             | n'importe    | USER  |
| admin@rainbowmatch.com      | n'importe    | ADMIN |

---

## Sécurité

- JWT avec rotation de refresh token
- Mots de passe hashés avec bcrypt (cost factor 10)
- Rate limiting global (200 req/15 min) et auth (20 req/15 min)
- Validation de toutes les entrées (express-validator)
- Helmet.js pour les headers HTTP
- CORS restreint au frontend
- Blocage/signalement utilisateurs
- Séparation admin / user par rôle JWT

---

## Licence

MIT © 2024 RainbowMatch
# gayal
# gayal
