const { DataTypes } = require('sequelize');
const Sequelize = require('sequelize');
const sequelize = require('../db');

const TokenBlacklist = sequelize.define(
  'token_blacklist',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    token: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: true,
    },
    userId: {
      field: 'user_id',
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'user',
        key: 'id',
      },
    },
    expiresAt: {
      field: 'expires_at',
      type: DataTypes.DATE,
      allowNull: false,
    },
    createdAt: {
      field: 'created_at',
      type: DataTypes.DATE,
      defaultValue: Sequelize.NOW,
      allowNull: false,
    },
  },
  {
    freezeTableName: true,
    tableName: 'token_blacklist',
    timestamps: true,
    updatedAt: false,
    indexes: [
      {
        fields: ['token'],
      },
      {
        fields: ['expires_at'],
      },
    ],
  }
);

TokenBlacklist.associate = (models) => {
  TokenBlacklist.belongsTo(models.User, {
    foreignKey: 'userId',
    as: 'user',
  });
};

module.exports = TokenBlacklist;


