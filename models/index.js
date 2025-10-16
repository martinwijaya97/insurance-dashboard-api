const sequelize = require('../db');
const Company = require('./company');
const Plant = require('./plant');
const Scale = require('./scale');
const User = require('./user');
const TokenBlacklist = require('./tokenBlacklist');
const RefreshToken = require('./refreshToken');

const models = {
  Company,
  Plant,
  Scale,
  User,
  TokenBlacklist,
  RefreshToken,
};

Object.keys(models).forEach((modelName) => {
  if (models[modelName].associate) {
    models[modelName].associate(models);
  }
});

models.sequelize = sequelize;
models.Sequelize = sequelize.Sequelize;

module.exports = models;
