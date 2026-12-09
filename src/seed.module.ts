import { Module } from '@nestjs/common';
import { AspectsModule } from './common/config/aspects.module.js';
import { ConfigModule } from './common/config/config.module.js';
import { LevelsSeedModule } from './modules/levels/levels-seed.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

/**
 * Root module of the seed (layer 4): the configuration, the aspects, the database and the seed of `levels`, without
 * HTTP.
 */
@Module({
  imports: [ConfigModule, AspectsModule, PrismaModule, LevelsSeedModule],
})
export class SeedModule {}
