# Security Best Practices

Dokumen ini menjelaskan praktik keamanan yang diimplementasikan dan rekomendasi untuk deployment production.

## 📋 Table of Contents

1. [Authentication & Authorization](#authentication--authorization)
2. [Token Management](#token-management)
3. [Password Security](#password-security)
4. [Rate Limiting](#rate-limiting)
5. [Environment Variables](#environment-variables)
6. [HTTPS & Network Security](#https--network-security)
7. [Database Security](#database-security)
8. [Monitoring & Logging](#monitoring--logging)

## 🔐 Authentication & Authorization

### JWT Implementation

Aplikasi ini menggunakan **dual-token authentication**:

1. **Access Token** (Short-lived: 15 menit)
   - Digunakan untuk autentikasi API requests
   - Expired cepat untuk mengurangi risiko jika token dicuri
   - Disimpan di memory/localStorage client

2. **Refresh Token** (Long-lived: 7 hari)
   - Digunakan untuk mendapatkan access token baru
   - Disimpan di database dengan tracking
   - Bisa di-revoke kapan saja

### Token Flow

```
1. User Login → Server generates Access Token + Refresh Token
2. Client saves both tokens
3. Client uses Access Token for API calls
4. When Access Token expires → Client uses Refresh Token to get new tokens
5. User Logout → Both tokens revoked/blacklisted
```

### Best Practices

✅ **DO:**
- Simpan refresh token di secure HTTP-only cookies
- Implement automatic token refresh di client
- Revoke semua tokens saat user logout
- Check token blacklist di setiap request

❌ **DON'T:**
- Jangan simpan refresh token di localStorage (risiko XSS)
- Jangan share JWT secret key
- Jangan gunakan expired token

## 🎫 Token Management

### Token Blacklist

Saat user logout, access token ditambahkan ke blacklist:

```javascript
// Middleware checks blacklist
const blacklistedToken = await models.TokenBlacklist.findOne({
  where: { token }
});

if (blacklistedToken) {
  throw new ApolloError('Token has been revoked');
}
```

### Token Cleanup

Expired tokens harus dibersihkan secara berkala untuk menghemat space database:

```javascript
// Setup cron job di server.js
const cron = require('node-cron');
const cleanupExpiredTokens = require('./helpers/tokenCleanup');

// Run every day at midnight
cron.schedule('0 0 * * *', () => {
  cleanupExpiredTokens();
});
```

### Refresh Token Rotation

Setiap kali refresh token digunakan, token lama di-revoke dan token baru dibuat:

```javascript
// Revoke old token
await models.RefreshToken.update(
  { isRevoked: true },
  { where: { token: oldRefreshToken } }
);

// Generate new tokens
const newTokens = await generateTokens(user);
```

## 🔒 Password Security

### Password Hashing

Password di-hash menggunakan **bcrypt** dengan **12 salt rounds**:

```javascript
const hashedPassword = await bcrypt.hash(password, 12);
```

### Password Requirements

Minimal requirements yang divalidasi:
- ✅ Minimal 8 karakter
- ✅ Minimal 1 huruf besar (A-Z)
- ✅ Minimal 1 huruf kecil (a-z)
- ✅ Minimal 1 angka (0-9)
- ⚠️ Recommended: Minimal 1 special character

### Password Storage

❌ **NEVER:**
- Return password di GraphQL responses
- Log passwords
- Store plain text passwords
- Use weak hashing algorithms (MD5, SHA1)

## 🚦 Rate Limiting

### Current Implementation

1. **General API**: 100 requests / 15 menit per IP
2. **Auth Endpoints**: 5 login attempts / 15 menit per IP

### Configuration

```javascript
// General rate limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: 'Too many requests',
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth rate limiter (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true, // Only count failed attempts
});
```

### Production Recommendations

Untuk production, pertimbangkan:
- Kurangi max attempts untuk auth endpoints (3-5)
- Gunakan Redis untuk distributed rate limiting
- Implement CAPTCHA setelah beberapa failed attempts
- Block IP yang mencurigakan

## 🔑 Environment Variables

### Required Variables

```env
# JWT Secrets - MUST BE SECURE
JWT_SECRET=<64+ character random string>
JWT_REFRESH_SECRET=<64+ character random string>

# Database credentials
DB_HOST=localhost
DB_USER=<secure_username>
DB_PASSWORD=<strong_password>

# CORS
CORS_ORIGIN=https://yourdomain.com
```

### Generating Secure Secrets

```bash
# Generate JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Or using openssl
openssl rand -hex 64
```

### Security Checklist

✅ Never commit `.env` file to git (add to `.gitignore`)
✅ Use different secrets for development and production
✅ Rotate secrets periodically (every 90 days)
✅ Use secret management tools (AWS Secrets Manager, HashiCorp Vault)
✅ Restrict access to `.env` file (chmod 600)

## 🌐 HTTPS & Network Security

### Helmet.js

Aplikasi menggunakan Helmet.js untuk security headers:

```javascript
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
  crossOriginEmbedderPolicy: false,
}));
```

### Headers yang Di-set

- `X-Frame-Options: DENY` - Mencegah clickjacking
- `X-Content-Type-Options: nosniff` - Mencegah MIME sniffing
- `Strict-Transport-Security` - Force HTTPS
- `X-XSS-Protection: 1; mode=block` - XSS protection

### CORS Configuration

```javascript
server.applyMiddleware({
  app,
  cors: {
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  },
});
```

### Production Setup

1. **Use HTTPS**:
   - Implement SSL/TLS certificates
   - Redirect HTTP to HTTPS
   - Use HSTS header

2. **Firewall**:
   - Only open necessary ports
   - Implement IP whitelisting if possible
   - Use WAF (Web Application Firewall)

## 💾 Database Security

### Connection Security

```javascript
// Use SSL for database connections in production
const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
  host: DB_HOST,
  dialect: 'mysql',
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: true,
    },
  },
});
```

### Best Practices

✅ **DO:**
- Use parameterized queries (Sequelize handles this)
- Implement database backups
- Limit database user privileges
- Enable audit logging
- Encrypt sensitive data at rest

❌ **DON'T:**
- Use root database user in production
- Expose database port to public internet
- Store sensitive data without encryption

### SQL Injection Prevention

Sequelize automatically escapes inputs, tapi tetap:
- Validate all inputs
- Use Joi schema validation
- Never concatenate user input to queries

## 📊 Monitoring & Logging

### What to Log

✅ **Log:**
- Failed authentication attempts
- Token refresh attempts
- API errors and exceptions
- Rate limit hits
- Suspicious activities

❌ **Don't Log:**
- Passwords
- JWT tokens
- Credit card numbers
- Personal sensitive data

### Logging Implementation

```javascript
// Example error logging
plugins: [
  {
    async requestDidStart() {
      return {
        async didEncounterErrors(requestContext) {
          console.error('GraphQL Error:', {
            operation: requestContext.operationName,
            error: requestContext.errors,
            timestamp: new Date().toISOString(),
          });
        },
      };
    },
  },
],
```

### Production Monitoring

Implement:
- **Application Performance Monitoring (APM)**: New Relic, Datadog
- **Log Management**: ELK Stack, Splunk, CloudWatch
- **Error Tracking**: Sentry, Rollbar
- **Uptime Monitoring**: Pingdom, UptimeRobot
- **Security Scanning**: Snyk, OWASP ZAP

## 🔍 Security Audit Checklist

### Pre-Production

- [ ] All environment variables set with strong values
- [ ] JWT secrets are random and secure (64+ chars)
- [ ] Rate limiting configured appropriately
- [ ] HTTPS enabled with valid SSL certificate
- [ ] Database using SSL connection
- [ ] CORS configured to only allow trusted origins
- [ ] Helmet.js security headers enabled
- [ ] Password requirements enforced
- [ ] Token cleanup cron job running
- [ ] Logging and monitoring set up
- [ ] Backup strategy implemented
- [ ] Security headers tested
- [ ] Dependencies updated (npm audit)

### Regular Maintenance

- [ ] Review logs weekly for suspicious activities
- [ ] Update dependencies monthly
- [ ] Rotate JWT secrets every 90 days
- [ ] Review and update rate limits as needed
- [ ] Test backup restoration quarterly
- [ ] Security penetration testing annually
- [ ] Review user permissions quarterly

## 🚨 Incident Response

### If Token Compromised

1. Rotate JWT secrets immediately
2. Revoke all existing tokens
3. Force all users to re-login
4. Investigate how compromise occurred
5. Update security measures

### If Database Compromised

1. Take database offline if actively being attacked
2. Change all database credentials
3. Review audit logs
4. Restore from clean backup if necessary
5. Notify affected users
6. Report to authorities if required

## 📚 Additional Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP API Security](https://owasp.org/www-project-api-security/)
- [JWT Best Practices](https://tools.ietf.org/html/rfc8725)
- [Node.js Security Checklist](https://blog.risingstack.com/node-js-security-checklist/)

## 📧 Security Contact

For security issues, please contact: [your-security-email@domain.com]

**Do not** disclose security vulnerabilities publicly until they are fixed.



