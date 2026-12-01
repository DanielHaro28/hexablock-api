import { Module } from '@nestjs/common';
import { ConfigModule } from './common/config/config.module.js';
import { LevelsSeedModule } from './modules/levels/levels-seed.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

/** Root module of the seed (layer 4): the configuration, the database and the seed of `levels`, without HTTP. */
@Module({
  imports: [ConfigModule, PrismaModule, LevelsSeedModule],
})
export class SeedModule {}
