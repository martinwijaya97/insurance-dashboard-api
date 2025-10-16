const { ApolloError } = require('apollo-server-express');
const { combineResolvers } = require('graphql-resolvers');
const Joi = require('joi');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const apolloErrorCodes = require('../../constants/apolloErrorCodes');
const { joiErrorCallback } = require('../../helpers/errorHelper');
const {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
} = require('../../helpers/authHelper');
const { authenticateLDAP } = require('../../middlewares/ldap');
const isAuthenticated = require('../../middlewares/isAuthenticated');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

const validationSchemas = {
  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required(),
  }),
  register: Joi.object({
    username: Joi.string().min(3).max(50).required(),
    email: Joi.string().email().required(),
    phoneNumber: Joi.string().allow('').allow(null),
    password: Joi.string().min(8).required(),
  }),
  refreshToken: Joi.object({
    refreshToken: Joi.string().required(),
  }),
};

const validateInput = (schema, data) => {
  const { error } = schema.validate(data, {
    convert: true,
    abortEarly: false,
    allowUnknown: true,
  });
  if (error) joiErrorCallback(error);
};

/**
 * Generate JWT access token
 */
const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
};

/**
 * Generate refresh token
 */
const generateRefreshToken = () => {
  return crypto.randomBytes(64).toString('hex');
};

/**
 * Calculate token expiration time
 */
const calculateExpirationTime = (duration) => {
  const now = new Date();
  const match = duration.match(/(\d+)([smhd])/);
  if (!match) return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // default 7 days

  const value = parseInt(match[1]);
  const unit = match[2];

  switch (unit) {
    case 's':
      return new Date(now.getTime() + value * 1000);
    case 'm':
      return new Date(now.getTime() + value * 60 * 1000);
    case 'h':
      return new Date(now.getTime() + value * 60 * 60 * 1000);
    case 'd':
      return new Date(now.getTime() + value * 24 * 60 * 60 * 1000);
    default:
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
};

module.exports = {
  Query: {
    me: combineResolvers(isAuthenticated, async (_, __, { user, models }) => {
      try {
        const currentUser = await models.User.findByPk(user.id, {
          attributes: ['id', 'username', 'email', 'phoneNumber'],
        });

        if (!currentUser) {
          throw new ApolloError('User not found', apolloErrorCodes.NOT_FOUND);
        }

        return currentUser;
      } catch (err) {
        if (err instanceof ApolloError) throw err;
        throw new ApolloError(
          'Failed to get user information',
          apolloErrorCodes.INTERNAL_ERROR
        );
      }
    }),
  },

  Mutation: {
    register: async (_, { input }, { models }) => {
      validateInput(validationSchemas.register, input);

      // Validate password strength
      const passwordValidation = validatePasswordStrength(input.password);
      if (!passwordValidation.isValid) {
        throw new ApolloError(
          passwordValidation.errors.join(', '),
          apolloErrorCodes.BAD_DATA_VALIDATION
        );
      }

      const transaction = await models.sequelize.transaction();

      try {
        // Check if user already exists
        const existingUser = await models.User.findOne({
          where: {
            [models.Sequelize.Op.or]: [
              { email: input.email },
              { username: input.username },
            ],
          },
          transaction,
        });

        if (existingUser) {
          if (existingUser.email === input.email) {
            throw new ApolloError(
              'Email already registered',
              apolloErrorCodes.BAD_DATA_VALIDATION
            );
          }
          if (existingUser.username === input.username) {
            throw new ApolloError(
              'Username already taken',
              apolloErrorCodes.BAD_DATA_VALIDATION
            );
          }
        }

        // Hash password
        const hashedPassword = await hashPassword(input.password);

        // Create user
        const newUser = await models.User.create(
          {
            username: input.username,
            email: input.email,
            phoneNumber: input.phoneNumber,
            password: hashedPassword,
          },
          { transaction }
        );

        // Generate tokens
        const accessToken = generateAccessToken(newUser);
        const refreshTokenValue = generateRefreshToken();

        // Save refresh token
        await models.RefreshToken.create(
          {
            token: refreshTokenValue,
            userId: newUser.id,
            expiresAt: calculateExpirationTime(JWT_REFRESH_EXPIRES_IN),
          },
          { transaction }
        );

        await transaction.commit();

        return {
          accessToken,
          refreshToken: refreshTokenValue,
          user: {
            id: newUser.id,
            username: newUser.username,
            email: newUser.email,
            phoneNumber: newUser.phoneNumber,
          },
        };
      } catch (err) {
        await transaction.rollback();
        if (err instanceof ApolloError) throw err;
        throw new ApolloError(
          'Failed to register user',
          apolloErrorCodes.INTERNAL_ERROR
        );
      }
    },

    login: async (_, { input }, { models }) => {
      validateInput(validationSchemas.login, input);

      try {
        // Find user by email
        const user = await models.User.findOne({
          where: { email: input.email },
        });

        if (!user) {
          throw new ApolloError(
            'Invalid email or password',
            apolloErrorCodes.AUTHENTICATION_FAILED
          );
        }

        // Try LDAP authentication first if configured
        if (process.env.LDAP_URL && process.env.LDAP_BASE_DN) {
          const ldapResult = await authenticateLDAP(
            input.email,
            input.password
          );
          if (ldapResult && ldapResult.success) {
            console.log('LDAP authentication successful for:', input.email);
          } else {
            // Fallback to local password verification
            const isValidPassword = await verifyPassword(
              input.password,
              user.password
            );
            if (!isValidPassword) {
              throw new ApolloError(
                'Invalid email or password',
                apolloErrorCodes.AUTHENTICATION_FAILED
              );
            }
          }
        } else {
          // Local password verification
          const isValidPassword = await verifyPassword(
            input.password,
            user.password
          );
          if (!isValidPassword) {
            throw new ApolloError(
              'Invalid email or password',
              apolloErrorCodes.AUTHENTICATION_FAILED
            );
          }
        }

        const transaction = await models.sequelize.transaction();

        try {
          // Revoke all existing refresh tokens for this user
          await models.RefreshToken.update(
            { isRevoked: true },
            {
              where: { userId: user.id, isRevoked: false },
              transaction,
            }
          );

          // Generate new tokens
          const accessToken = generateAccessToken(user);
          const refreshTokenValue = generateRefreshToken();

          // Save new refresh token
          await models.RefreshToken.create(
            {
              token: refreshTokenValue,
              userId: user.id,
              expiresAt: calculateExpirationTime(JWT_REFRESH_EXPIRES_IN),
            },
            { transaction }
          );

          await transaction.commit();

          return {
            accessToken,
            refreshToken: refreshTokenValue,
            user: {
              id: user.id,
              username: user.username,
              email: user.email,
              phoneNumber: user.phoneNumber,
            },
          };
        } catch (err) {
          await transaction.rollback();
          throw err;
        }
      } catch (err) {
        if (err instanceof ApolloError) throw err;
        throw new ApolloError('Login failed', apolloErrorCodes.INTERNAL_ERROR);
      }
    },

    logout: combineResolvers(
      isAuthenticated,
      async (_, __, { user, token, models }) => {
        const transaction = await models.sequelize.transaction();

        try {
          // Add current access token to blacklist
          await models.TokenBlacklist.create(
            {
              token,
              userId: user.id,
              expiresAt: calculateExpirationTime(JWT_EXPIRES_IN),
            },
            { transaction }
          );

          // Revoke all refresh tokens for this user
          await models.RefreshToken.update(
            { isRevoked: true },
            {
              where: { userId: user.id, isRevoked: false },
              transaction,
            }
          );

          await transaction.commit();

          return {
            success: true,
            message: 'Successfully logged out',
          };
        } catch (err) {
          await transaction.rollback();
          throw new ApolloError(
            'Logout failed',
            apolloErrorCodes.INTERNAL_ERROR
          );
        }
      }
    ),

    refreshToken: async (_, { input }, { models }) => {
      validateInput(validationSchemas.refreshToken, input);

      try {
        // Find refresh token
        const refreshTokenRecord = await models.RefreshToken.findOne({
          where: {
            token: input.refreshToken,
            isRevoked: false,
          },
          include: [
            {
              model: models.User,
              as: 'user',
              attributes: ['id', 'username', 'email', 'phoneNumber'],
            },
          ],
        });

        if (!refreshTokenRecord) {
          throw new ApolloError(
            'Invalid refresh token',
            apolloErrorCodes.INVALID_TOKEN
          );
        }

        // Check if token is expired
        if (refreshTokenRecord.expiresAt < new Date()) {
          throw new ApolloError(
            'Refresh token expired',
            apolloErrorCodes.TOKEN_EXPIRED
          );
        }

        const transaction = await models.sequelize.transaction();

        try {
          // Revoke old refresh token
          await refreshTokenRecord.update({ isRevoked: true }, { transaction });

          // Generate new tokens
          const accessToken = generateAccessToken(refreshTokenRecord.user);
          const newRefreshToken = generateRefreshToken();

          // Save new refresh token
          await models.RefreshToken.create(
            {
              token: newRefreshToken,
              userId: refreshTokenRecord.userId,
              expiresAt: calculateExpirationTime(JWT_REFRESH_EXPIRES_IN),
            },
            { transaction }
          );

          await transaction.commit();

          return {
            accessToken,
            refreshToken: newRefreshToken,
          };
        } catch (err) {
          await transaction.rollback();
          throw err;
        }
      } catch (err) {
        if (err instanceof ApolloError) throw err;
        throw new ApolloError(
          'Token refresh failed',
          apolloErrorCodes.INTERNAL_ERROR
        );
      }
    },
  },
};
