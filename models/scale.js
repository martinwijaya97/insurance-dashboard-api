const { DataTypes } = require('sequelize');
const Sequelize = require('sequelize');
const sequelize = require('../db');

const Scale = sequelize.define(
  'scale',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    code: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    deviceId: {
      field: 'device_id',
      type: DataTypes.STRING,
      allowNull: true,
    },
    deviceIP: {
      field: 'device_ip',
      type: DataTypes.STRING,
      allowNull: true,
    },
    devicePort: {
      field: 'device_port',
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('active', 'inactive', 'maintenance'),
      allowNull: false,
      defaultValue: 'active',
    },
    plantId: {
      field: 'plant_id',
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'plant',
        key: 'id',
      },
    },
    createdBy: {
      field: 'created_by',
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'user',
        key: 'id',
      },
    },
    updatedBy: {
      field: 'updated_by',
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'user',
        key: 'id',
      },
    },
    createdAt: {
      field: 'created_at',
      type: DataTypes.DATE,
      defaultValue: Sequelize.NOW,
      allowNull: false,
    },
    updatedAt: {
      field: 'updated_at',
      type: DataTypes.DATE,
      defaultValue: Sequelize.NOW,
      allowNull: false,
    },
    deletedAt: {
      field: 'deleted_at',
      type: DataTypes.DATE,
    },
  },
  {
    freezeTableName: true,
    tableName: 'scale',
    paranoid: true,
  }
);

Scale.associate = (models) => {
  Scale.belongsTo(models.Plant, {
    foreignKey: 'plantId',
    as: 'plant',
  });

  Scale.belongsTo(models.User, {
    foreignKey: 'createdBy',
    as: 'creator',
  });

  Scale.belongsTo(models.User, {
    foreignKey: 'updatedBy',
    as: 'updater',
  });
};

module.exports = Scale;

