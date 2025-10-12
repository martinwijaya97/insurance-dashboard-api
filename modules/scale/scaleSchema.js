const { gql } = require('apollo-server');

module.exports = gql`
  extend type Query {
    scaleCount(filter: ScaleFilter): ScaleCount
    scaleList(
      page: Int
      pageSize: Int
      search: String
      filter: ScaleFilter
      sort: SortBy
    ): ScalePagination
    scaleDetail(id: ID!): Scale
    scaleGetWeight(scaleId: Int!): ScaleWeightResponse
    scaleConnectedList: ScaleConnectedListResponse
  }

  extend type Mutation {
    scaleCreate(input: ScaleInputCreate!): Scale
    scaleUpdate(id: ID!, input: ScaleInputUpdate!): Scale
    scaleDelete(id: ID!): Scale
  }

  input ScaleInputCreate {
    name: String!
    code: String!
  }

  input ScaleInputUpdate {
    name: String
    code: String
  }

  type ScaleCount {
    count: Int!
  }

  type Scale {
    id: ID!
    name: String!
    deviceId: String
    status: String
    plants: [Plant]
    createdAt: String
    updatedAt: String
  }

  type ScalePagination {
    companies: [Scale]
    meta: PaginationMeta!
  }

  type ScaleWeightResponse {
    success: Boolean!
    weight: Float
    unit: String
    raw: String
    scaleId: Int!
    scaleName: String
    deviceIP: String
    timestamp: String!
  }

  type ScaleConnectedListResponse {
    scales: [ConnectedScale!]!
    totalFound: Int!
    connectedCount: Int!
    offlineCount: Int!
    scanTimestamp: String!
  }

  type ConnectedScale {
    ip: String!
    port: Int
    deviceType: String!
    status: String!
    deviceInfo: JSON
    lastChecked: String!
    scaleId: Int
    scaleName: String!
    deviceId: String
    isInDatabase: Boolean!
  }

  input ScaleFilter {
    name: String
    code: String
    status: String
    createdDate: DateFilter
  }
`;
