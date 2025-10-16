const { Op } = require('sequelize');
const models = require('../models');

/**
 * Cleanup expired tokens from blacklist and refresh token tables
 * This should be run periodically (e.g., daily via cron job)
 */
const cleanupExpiredTokens = async () => {
  try {
    const now = new Date();

    // Delete expired tokens from blacklist
    const deletedBlacklist = await models.TokenBlacklist.destroy({
      where: {
        expiresAt: {
          [Op.lt]: now,
        },
      },
    });

    // Delete expired refresh tokens
    const deletedRefreshTokens = await models.RefreshToken.destroy({
      where: {
        expiresAt: {
          [Op.lt]: now,
        },
      },
    });

    console.log(`Token cleanup completed:
      - Removed ${deletedBlacklist} expired tokens from blacklist
      - Removed ${deletedRefreshTokens} expired refresh tokens`);

    return {
      success: true,
      deletedBlacklist,
      deletedRefreshTokens,
    };
  } catch (error) {
    console.error('Error during token cleanup:', error);
    return {
      success: false,
      error: error.message,
    };
  }
};

module.exports = cleanupExpiredTokens;



