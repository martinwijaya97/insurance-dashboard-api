require('dotenv').config();
const express = require('express');
const { ApolloServer, ApolloError } = require('apollo-server-express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const typeDefs = require('./schemas');
const resolvers = require('./resolvers');
const authenticate = require('./middlewares/authenticate');
const models = require('./models');

const app = express();

// Security middleware - Helmet
app.use(
  helmet({
    contentSecurityPolicy:
      process.env.NODE_ENV === 'production' ? undefined : false,
    crossOriginEmbedderPolicy: false,
  })
);

// Rate limiting middleware
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting to all requests
app.use(limiter);

// More strict rate limiting for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 login attempts per windowMs
  message: 'Too many authentication attempts, please try again later.',
  skipSuccessfulRequests: true,
});

// Cookie parser
app.use(cookieParser());

// Parse JSON bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Apollo Server setup
const server = new ApolloServer({
  typeDefs,
  resolvers,
  introspection: true,
  context: async ({ req }) => {
    // Authenticate user
    const { user, token } = await authenticate({ req });

    return {
      models,
      user,
      token,
      req,
    };
  },
  formatError: (err) => {
    // Tangkap SequelizeUniqueConstraintError dari `originalError`
    const original = err.originalError;

    if (original?.name === 'SequelizeUniqueConstraintError') {
      const details = original.errors.reduce((acc, e) => {
        acc[e.path] = e.message;
        return acc;
      }, {});

      return new ApolloError(
        'Unique constraint validation failed',
        'BAD_DATA_VALIDATION',
        { details }
      );
    }

    // Don't expose internal errors in production
    if (process.env.NODE_ENV === 'production' && !err.extensions?.code) {
      console.error('Internal server error:', err);
      return new ApolloError('Internal server error', 'INTERNAL_SERVER_ERROR');
    }

    // Error lain biarin aja
    return err;
  },
  plugins: [
    {
      async requestDidStart() {
        return {
          async didEncounterErrors(requestContext) {
            // Log errors for monitoring
            console.error('GraphQL Error:', requestContext.errors);
          },
        };
      },
    },
  ],
});

const PORT = process.env.PORT || 5000;

// Start server
async function startServer() {
  await server.start();

  server.applyMiddleware({
    app,
    path: '/graphql',
    cors: {
      origin: [
        process.env.CORS_ORIGIN || 'http://localhost:3000',
        'https://studio.apollographql.com',
      ],
      credentials: true,
    },
  });

  try {
    await models.sequelize.sync({ force: false });
    console.log('Database connected and models synced!');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(
        `🚀 Server ready at http://localhost:${PORT}${server.graphqlPath}`
      );
      console.log(`🔒 Security features enabled: Helmet, Rate Limiting`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
