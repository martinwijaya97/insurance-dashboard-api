const { ApolloError } = require('apollo-server');
const Joi = require('joi');
const { Op } = require('sequelize');
const Scale = require('../../models/scale');
const MettlerToledoClient = require('../../helpers/mettlerToledoClient');

const validationSchemas = {
  scaleCreate: Joi.object({
    name: Joi.string().required().min(1).max(255),
    description: Joi.string().allow('').max(1000),
  }),
  scaleUpdate: Joi.object({
    name: Joi.string().min(1).max(255),
    description: Joi.string().allow('').max(1000),
  }),
  scaleDelete: Joi.object({
    id: Joi.number().integer().required(),
  }),
  scaleGetWeight: Joi.object({
    scaleId: Joi.number().integer().required(),
  }),
};

const validateInput = (schema, data) => {
  const { error } = schema.validate(data, {
    convert: true,
    abortEarly: false,
    allowUnknown: true,
  });
  if (error) {
    throw new ApolloError(
      `Validation error: ${error.details.map((d) => d.message).join(', ')}`,
      'VALIDATION_ERROR'
    );
  }
};

const definedSearch = (options) => {
  const { query, inColumns } = options;
  if (!query || !inColumns) return {};

  return {
    [Op.or]: inColumns.map((column) => ({
      [column]: {
        [Op.like]: `%${query}%`,
      },
    })),
  };
};

module.exports = {
  Query: {
    scaleCount: async (_, { search = null }) => {
      try {
        let whereClause = {};

        if (search) {
          whereClause = definedSearch({
            query: search,
            inColumns: ['name', 'description'],
          });
        }

        const count = await Scale.count({
          where: whereClause,
        });

        return { count };
      } catch (err) {
        console.error('Error in scaleCount:', err);
        throw new ApolloError('Failed to get scale count', 'INTERNAL_ERROR');
      }
    },

    scaleList: async (
      _,
      {
        page = 0,
        pageSize = 10,
        search = null,
        sort = { columnName: 'createdAt', sortOrder: 'DESC' },
      }
    ) => {
      try {
        let whereClause = {};

        if (search) {
          whereClause = definedSearch({
            query: search,
            inColumns: ['name', 'description'],
          });
        }

        const countResult = await Scale.count({
          where: whereClause,
        });

        const result = await Scale.findAll({
          where: whereClause,
          order: [
            [sort.columnName, sort.sortOrder],
            ['createdAt', 'DESC'],
          ],
          limit: pageSize,
          offset: page * pageSize,
        });

        return {
          scales: result,
          meta: {
            totalItems: countResult,
            pageSize,
            currentPage: page,
            totalPages: Math.ceil(countResult / pageSize),
          },
        };
      } catch (err) {
        console.error('Error in scaleList:', err);
        throw new ApolloError('Failed to get scale list', 'INTERNAL_ERROR');
      }
    },

    scaleConnectedList: async () => {
      try {
        console.log('Starting network scan for connected scales...');

        // Create network scanner
        const scanner = new NetworkScanner({
          defaultPorts: [1701, 4001, 4002, 4003],
          timeout: 2000,
          maxConcurrent: 30,
        });

        // Scan untuk timbangan yang terhubung
        const connectedScales = await scanner.findConnectedScales();

        // Get scales from database untuk comparison
        const dbScales = await Scale.findAll({
          attributes: ['id', 'name', 'deviceIP', 'deviceId'],
        });

        // Merge data: combine network scan results with database info
        const result = connectedScales.map((networkScale) => {
          // Cari scale di database yang cocok dengan IP
          const dbScale = dbScales.find(
            (db) => db.deviceIP === networkScale.ip
          );

          return {
            ip: networkScale.ip,
            port: networkScale.port,
            deviceType: networkScale.deviceType,
            status: networkScale.status,
            deviceInfo: networkScale.deviceInfo,
            lastChecked: networkScale.lastChecked,
            // Database info jika ada
            scaleId: dbScale?.id || null,
            scaleName: dbScale?.name || `Unknown Scale (${networkScale.ip})`,
            deviceId: dbScale?.deviceId || null,
            isInDatabase: !!dbScale,
          };
        });

        // Tambahkan scales dari database yang tidak ditemukan di network scan
        const networkIPs = connectedScales.map((s) => s.ip);
        const missingFromNetwork = dbScales
          .filter((db) => !networkIPs.includes(db.deviceIP))
          .map((db) => ({
            ip: db.deviceIP,
            port: null,
            deviceType: 'Unknown',
            status: 'offline',
            deviceInfo: null,
            lastChecked: new Date().toISOString(),
            scaleId: db.id,
            scaleName: db.name,
            deviceId: db.deviceId,
            isInDatabase: true,
          }));

        // Combine results
        const allScales = [...result, ...missingFromNetwork];

        return {
          scales: allScales,
          totalFound: allScales.length,
          connectedCount: result.length,
          offlineCount: missingFromNetwork.length,
          scanTimestamp: new Date().toISOString(),
        };
      } catch (err) {
        console.error('Error in scaleConnectedList:', err);
        throw new ApolloError(
          `Failed to scan for connected scales: ${err.message}`,
          'NETWORK_SCAN_ERROR'
        );
      }
    },

    scaleGetWeight: async (_, { scaleId }) => {
      try {
        validateInput(validationSchemas.scaleGetWeight, { scaleId });

        // Get scale information from database
        const scale = await Scale.findByPk(scaleId);
        if (!scale) {
          throw new ApolloError('Scale not found', 'NOT_FOUND');
        }

        // Create Mettler Toledo client with specific IP and port
        const client = new MettlerToledoClient({
          host: '10.102.109.64',
          port: 1701,
          timeout: 5000,
        });

        // Connect and get weight
        await client.connect();
        const weightResult = await client.getStableWeight();
        client.disconnect();

        // Return the result
        return {
          success: weightResult.success,
          weight: weightResult.weight,
          unit: weightResult.unit,
          raw: weightResult.raw,
          scaleId: scaleId,
          scaleName: scale.name,
          deviceIP: scale.deviceIP,
          timestamp: new Date().toISOString(),
        };
      } catch (err) {
        console.error('Error in scaleGetWeight:', err);
        if (err instanceof ApolloError) throw err;
        throw new ApolloError(
          `Failed to get weight from scale: ${err.message}`,
          'COMMUNICATION_ERROR'
        );
      }
    },

    scaleDetail: async (_, { id }) => {
      try {
        const scale = await Scale.findByPk(id);

        if (!scale) {
          throw new ApolloError('Scale not found', 'NOT_FOUND');
        }

        return scale;
      } catch (err) {
        console.error('Error in scaleDetail:', err);
        if (err instanceof ApolloError) throw err;
        throw new ApolloError('Failed to get scale detail', 'INTERNAL_ERROR');
      }
    },
  },

  Mutation: {
    scaleCreate: async (_, { input }) => {
      try {
        validateInput(validationSchemas.scaleCreate, input);

        const newScale = await Scale.create(input);
        return newScale;
      } catch (err) {
        console.error('Error in scaleCreate:', err);
        if (err instanceof ApolloError) throw err;
        throw new ApolloError('Failed to create scale', 'INTERNAL_ERROR');
      }
    },

    scaleUpdate: async (_, { id, input }) => {
      try {
        validateInput(validationSchemas.scaleUpdate, input);

        const scale = await Scale.findByPk(id);
        if (!scale) {
          throw new ApolloError('Scale not found', 'NOT_FOUND');
        }

        await scale.update(input);
        return scale;
      } catch (err) {
        console.error('Error in scaleUpdate:', err);
        if (err instanceof ApolloError) throw err;
        throw new ApolloError('Failed to update scale', 'INTERNAL_ERROR');
      }
    },

    scaleDelete: async (_, { id }) => {
      try {
        validateInput(validationSchemas.scaleDelete, { id });

        const scale = await Scale.findByPk(id);
        if (!scale) {
          throw new ApolloError('Scale not found', 'NOT_FOUND');
        }

        await scale.destroy();
        return scale;
      } catch (err) {
        console.error('Error in scaleDelete:', err);
        if (err instanceof ApolloError) throw err;
        throw new ApolloError('Failed to delete scale', 'INTERNAL_ERROR');
      }
    },
  },
};
