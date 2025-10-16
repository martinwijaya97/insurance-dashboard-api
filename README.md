# Insurance Dashboard API

API CRUD untuk Insurance Dashboard menggunakan GraphQL, Sequelize dengan sistem autentikasi yang aman.

## Features

- **🔐 Authentication & Security**:
  - User registration dan login
  - JWT access token & refresh token
  - Secure logout dengan token blacklist
  - Password hashing dengan bcrypt
  - Rate limiting untuk mencegah brute force
  - Helmet.js untuk security headers
  - Token expiration handling

- **Scale CRUD Operations**:
  - Create scale
  - Read scale list (with pagination and search)
  - Read scale detail
  - Update scale
  - Delete scale

## Database Schema

### User Table

- `id` (INTEGER, PRIMARY KEY, AUTO_INCREMENT)
- `username` (STRING, UNIQUE, NOT NULL)
- `email` (STRING, UNIQUE, NOT NULL)
- `phone_number` (STRING, NULLABLE)
- `password` (STRING, NOT NULL) - Hashed dengan bcrypt
- `created_by`, `updated_by`, `created_at`, `updated_at`, `deleted_at`

### Token Blacklist Table

- `id` (INTEGER, PRIMARY KEY, AUTO_INCREMENT)
- `token` (TEXT, UNIQUE, NOT NULL)
- `user_id` (INTEGER, FOREIGN KEY)
- `expires_at` (DATETIME, NOT NULL)
- `created_at` (DATETIME)

### Refresh Token Table

- `id` (INTEGER, PRIMARY KEY, AUTO_INCREMENT)
- `token` (TEXT, UNIQUE, NOT NULL)
- `user_id` (INTEGER, FOREIGN KEY)
- `expires_at` (DATETIME, NOT NULL)
- `is_revoked` (BOOLEAN, DEFAULT false)
- `created_at`, `updated_at`

### Scale Table

- `id` (INTEGER, PRIMARY KEY, AUTO_INCREMENT)
- `name` (STRING, NOT NULL)
- `description` (TEXT, NULLABLE)
- `created_at` (DATETIME)
- `updated_at` (DATETIME)

## Installation

1. Install dependencies:

```bash
npm install
```

2. Setup environment variables:

```bash
cp env.example .env
```

3. Configure environment variables in `.env`:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=3306
DB_NAME=scale_monitor_system
DB_USER=root
DB_PASSWORD=your_password

# Server Configuration
PORT=5000
NODE_ENV=development

# JWT Configuration (IMPORTANT: Generate secure random strings!)
# Generate: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_SECRET=your_super_secret_jwt_key_here
JWT_REFRESH_SECRET=your_super_secret_refresh_token_key_here
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# CORS Configuration
CORS_ORIGIN=http://localhost:3000
```

**⚠️ IMPORTANT**: Pastikan mengganti `JWT_SECRET` dan `JWT_REFRESH_SECRET` dengan string random yang aman!

4. Run the server:

```bash
# Development
npm run dev

# Production
npm start
```

## GraphQL API

Server akan berjalan di `http://localhost:5000/graphql`

### 🔐 Authentication

#### Register User

```graphql
mutation {
  register(
    input: {
      username: "johndoe"
      email: "john@example.com"
      phoneNumber: "+6281234567890"
      password: "SecurePass123"
    }
  ) {
    accessToken
    refreshToken
    user {
      id
      username
      email
      phoneNumber
    }
  }
}
```

**Password Requirements:**
- Minimal 8 karakter
- Harus mengandung huruf besar (A-Z)
- Harus mengandung huruf kecil (a-z)
- Harus mengandung angka (0-9)

#### Login

```graphql
mutation {
  login(input: { email: "john@example.com", password: "SecurePass123" }) {
    accessToken
    refreshToken
    user {
      id
      username
      email
      phoneNumber
    }
  }
}
```

#### Logout (Requires Authentication)

```graphql
mutation {
  logout {
    success
    message
  }
}
```

**Headers:**
```
Authorization: Bearer YOUR_ACCESS_TOKEN
```

#### Refresh Token

```graphql
mutation {
  refreshToken(input: { refreshToken: "YOUR_REFRESH_TOKEN" }) {
    accessToken
    refreshToken
  }
}
```

#### Get Current User (Requires Authentication)

```graphql
query {
  me {
    id
    username
    email
    phoneNumber
  }
}
```

**Headers:**
```
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Queries

#### Get Scale List

```graphql
query {
  scaleList(page: 0, pageSize: 10, search: "scale") {
    scales {
      id
      name
      description
      createdAt
      updatedAt
    }
    meta {
      totalItems
      pageSize
      currentPage
      totalPages
    }
  }
}
```

#### Get Scale Count

```graphql
query {
  scaleCount(search: "scale") {
    count
  }
}
```

#### Get Scale Detail

```graphql
query {
  scaleDetail(id: "1") {
    id
    name
    description
    createdAt
    updatedAt
  }
}
```

### Mutations

#### Create Scale

```graphql
mutation {
  scaleCreate(
    input: { name: "Scale 1", description: "Description for scale 1" }
  ) {
    id
    name
    description
    createdAt
    updatedAt
  }
}
```

#### Update Scale

```graphql
mutation {
  scaleUpdate(
    id: "1"
    input: { name: "Updated Scale 1", description: "Updated description" }
  ) {
    id
    name
    description
    createdAt
    updatedAt
  }
}
```

#### Delete Scale

```graphql
mutation {
  scaleDelete(id: "1") {
    id
    name
    description
    createdAt
    updatedAt
  }
}
```

## Project Structure

```
├── config/
├── constants/
│   └── apolloErrorCodes.js
├── helpers/
│   ├── authHelper.js          # Password hashing & validation
│   ├── tokenCleanup.js        # Token cleanup utility
│   ├── definedSearch.js
│   ├── errorHelper.js
│   └── setFilterDate.js
├── middlewares/
│   ├── authenticate.js        # JWT authentication middleware
│   ├── isAuthenticated.js    # GraphQL authentication guard
│   ├── hasPermission.js
│   ├── ldap.js
│   └── sendNotification.js
├── models/
│   ├── user.js               # User model
│   ├── tokenBlacklist.js     # Token blacklist model
│   ├── refreshToken.js       # Refresh token model
│   ├── company.js
│   ├── plant.js
│   └── index.js
├── modules/
│   ├── auth/
│   │   ├── authSchema.js     # Auth GraphQL schema
│   │   └── authResolver.js   # Auth GraphQL resolvers
│   ├── company/
│   ├── plant/
│   ├── scale/
│   └── shared/
├── db.js                     # Database connection
├── server.js                 # Main server with Express + Apollo
├── resolvers.js              # Combined resolvers
├── schemas.js                # Combined schemas
├── package.json
├── env.example
└── README.md
```

## 🔒 Security Features

### 1. JWT Authentication
- **Access Token**: Short-lived (15 minutes) untuk authentikasi
- **Refresh Token**: Long-lived (7 days) untuk mendapatkan access token baru
- Token disimpan di database untuk tracking dan revocation

### 2. Token Blacklist
- Saat user logout, token masuk ke blacklist
- Middleware memeriksa blacklist sebelum mengizinkan akses
- Token expired otomatis dibersihkan

### 3. Password Security
- Password di-hash menggunakan bcrypt dengan salt rounds 12
- Validasi password strength (minimal 8 karakter, uppercase, lowercase, number)
- Password tidak pernah dikirim dalam response

### 4. Rate Limiting
- **General API**: 100 requests per 15 menit per IP
- **Auth Endpoints**: 5 login attempts per 15 menit per IP
- Mencegah brute force attacks

### 5. Helmet.js
- Content Security Policy
- X-Frame-Options
- X-Content-Type-Options
- Strict-Transport-Security
- Dan security headers lainnya

### 6. CORS Protection
- Konfigurasi CORS origin melalui environment variable
- Credentials support untuk cookies/auth

## 🛠️ Maintenance

### Token Cleanup

Untuk membersihkan expired tokens secara manual:

```javascript
const cleanupExpiredTokens = require('./helpers/tokenCleanup');

// Run cleanup
cleanupExpiredTokens();
```

Atau setup cron job di `server.js` (recommended):

```javascript
const cron = require('node-cron');
const cleanupExpiredTokens = require('./helpers/tokenCleanup');

// Run cleanup every day at midnight
cron.schedule('0 0 * * *', () => {
  console.log('Running token cleanup...');
  cleanupExpiredTokens();
});
```

## 🚀 Deployment Tips

1. **Environment Variables**: Pastikan semua environment variables sudah di-set dengan benar di production
2. **JWT Secrets**: Gunakan string random yang panjang dan aman (minimal 64 karakter)
3. **Database**: Gunakan connection pooling untuk performa optimal
4. **HTTPS**: Selalu gunakan HTTPS di production
5. **Rate Limiting**: Sesuaikan rate limit sesuai kebutuhan aplikasi
6. **Monitoring**: Setup logging dan monitoring untuk error tracking
7. **Token Cleanup**: Setup cron job untuk cleanup expired tokens

## 📝 API Testing dengan cURL

### Register
```bash
curl -X POST http://localhost:5000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"mutation { register(input: { username: \"john\", email: \"john@example.com\", password: \"SecurePass123\" }) { accessToken refreshToken user { id username email } } }"}'
```

### Login
```bash
curl -X POST http://localhost:5000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"mutation { login(input: { email: \"john@example.com\", password: \"SecurePass123\" }) { accessToken refreshToken user { id username email } } }"}'
```

### Logout
```bash
curl -X POST http://localhost:5000/graphql \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{"query":"mutation { logout { success message } }"}'
```

## ⚠️ Common Issues

### 1. Token Expired
- Gunakan refresh token untuk mendapatkan access token baru
- Implement automatic token refresh di frontend

### 2. CORS Error
- Periksa `CORS_ORIGIN` di `.env`
- Pastikan origin frontend sudah di-allow

### 3. Database Connection Failed
- Periksa credentials database di `.env`
- Pastikan database server sudah running

### 4. Rate Limit Reached
- Tunggu beberapa saat (15 menit)
- Atau sesuaikan rate limit di `server.js`

## 📚 Additional Resources

- [Apollo Server Documentation](https://www.apollographql.com/docs/apollo-server/)
- [Sequelize Documentation](https://sequelize.org/)
- [JWT Best Practices](https://jwt.io/introduction)
- [OWASP Security Guidelines](https://owasp.org/)

## 📄 License

ISC
```
