const { gql } = require('apollo-server-express');

module.exports = gql`
  type AuthPayload {
    accessToken: String!
    refreshToken: String!
    user: UserInfo!
  }

  type UserInfo {
    id: Int!
    username: String!
    email: EmailAddress!
    phoneNumber: String
  }

  type RefreshTokenPayload {
    accessToken: String!
    refreshToken: String!
  }

  type LogoutResponse {
    success: Boolean!
    message: String!
  }

  input LoginInput {
    email: EmailAddress!
    password: String!
  }

  input RegisterInput {
    username: String!
    email: EmailAddress!
    phoneNumber: String
    password: String!
  }

  input RefreshTokenInput {
    refreshToken: String!
  }

  extend type Query {
    me: UserInfo
  }

  extend type Mutation {
    login(input: LoginInput!): AuthPayload!
    register(input: RegisterInput!): AuthPayload!
    logout: LogoutResponse!
    refreshToken(input: RefreshTokenInput!): RefreshTokenPayload!
  }
`;
