// const GraphQLJSON = require('graphql-type-json');
const {
  DateTimeResolver: GraphQLDateTime,
  DateResolver: GraphQLDate,
  EmailAddressResolver,
  PhoneNumberResolver,
} = require('graphql-scalars');

const authResolver = require('./modules/auth/authResolver');
const companyResolver = require('./modules/company/companyResolver');
// const plantResolver = require('./modules/plant/resolver');

module.exports = {
  // DateTime: GraphQLDateTime,
  // Date: GraphQLDate,
  // JSON: GraphQLJSON,
  EmailAddress: EmailAddressResolver,
  PhoneNumber: PhoneNumberResolver,
  Query: {
    ...authResolver.Query,
    ...companyResolver.Query,
    // ...plantResolver.Query,
  },
  Mutation: {
    ...authResolver.Mutation,
    ...companyResolver.Mutation,
    // ...plantResolver.Mutation,
  },
};
