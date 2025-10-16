const jwt = require('jsonwebtoken');
const { ApolloError } = require('apollo-server-express');
const models = require('../models');

const JWT_SECRET = process.env.JWT_SECRET;

const authenticate = async ({ req }) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    return { user: null, token: null };
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return { user: null, token: null };
  }

  try {
    // Verify JWT
    const decoded = jwt.verify(token, JWT_SECRET);

    // Check if token is blacklisted
    const blacklistedToken = await models.TokenBlacklist.findOne({
      where: { token },
    });

    if (blacklistedToken) {
      throw new ApolloError('Token has been revoked. Please sign in again.', 'TOKEN_REVOKED');
    }

    return { user: decoded, token };
  } catch (err) {
    console.log('Authentication error:', err.message);
    
    if (err.name === 'TokenExpiredError') {
      throw new ApolloError('Session expired. Please sign in again.', 'SESSION_EXPIRED');
    }

    if (err.extensions?.code === 'TOKEN_REVOKED') {
      throw err;
    }

    throw new ApolloError('Invalid or expired token. Please sign in again.', 'INVALID_TOKEN');
  }
};

module.exports = authenticate;
