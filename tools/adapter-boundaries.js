// Reviewed source files shared by ESLint and the diagram generator. Read-only
// stores implement the query side of a repository. The cursor codec maps
// between a domain position and its wire representation.
export const domainAdapters = [
  'common/presentation/exception-mapper.ts',
  'modules/levels/infrastructure/base64-level-cursor-codec.ts',
  'modules/wallet/infrastructure/economy-json-mapper.ts',
  'modules/wallet/infrastructure/shop-json-mapper.ts',
  'modules/admin/infrastructure/prisma-admin-reader.ts',
  'modules/leaderboard/infrastructure/prisma-best-attempt-reader.ts',
  'modules/levels/infrastructure/prisma-level-catalog.ts',
  'modules/levels/infrastructure/prisma-level-repository.ts',
  'modules/progress/infrastructure/prisma-progress-repository.ts',
  'modules/users/infrastructure/prisma-user-repository.ts',
  'modules/wallet/infrastructure/prisma-reward-snapshot-reader.ts',
  'modules/wallet/infrastructure/prisma-spend-history.ts',
];
