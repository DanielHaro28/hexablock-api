import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const GAME_IDS = ['hexa-lines', 'hexa-fit', 'hexa-sort', 'hexa-merge'] as const;
const TOPOLOGIES = ['hex', 'square', 'tri', 'cube'] as const;
const LEVEL_TOPOLOGIES = ['hex', 'square', 'tri', 'cube', 'any'] as const;
const LOG_LEVELS = ['error', 'warn', 'log', 'debug'] as const;

export class AdminPaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  offset?: number;
}

export class AdminLogsQueryDto {
  @IsOptional()
  @IsIn(LOG_LEVELS)
  level?: (typeof LOG_LEVELS)[number];

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  correlationId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class AdminUsersQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  q?: string;
}

export class AdminUserIdParamDto {
  @IsUUID()
  userId!: string;
}

export class AdminSpendsQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsIn(['purchase', 'power'])
  kind?: 'purchase' | 'power';
}

export class AdminLevelsQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsIn(GAME_IDS)
  gameId?: string;

  @IsOptional()
  @IsIn(LEVEL_TOPOLOGIES)
  topology?: string;
}

export class AdminLeaderboardQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsIn(GAME_IDS)
  gameId?: string;

  @IsOptional()
  @IsIn(TOPOLOGIES)
  topology?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  levelId?: string;
}
