import type { IClock } from '../../../common/application/clock.js';
import { toFieldErrors } from '../../../common/application/json-pointer.js';
import type { UseCase } from '../../../common/application/use-case.js';
import { ImplausibleResultError, ValidationError } from '../../../common/domain/domain-error.js';
import type { ILevelCatalog } from '../../levels/application/level-catalog.js';
import type { PlausibilityPolicy } from '../domain/plausibility-policy.js';
import type { GameId, GameProgress, LevelAttempt, Section } from '../domain/progress.js';
import type { ProgressConsolidator } from '../domain/progress-consolidator.js';
import type { ProgressVariantRegistry } from '../domain/progress-variant-registry.js';
import type {
  IProgressVariantStrategy,
  VariantResult,
} from '../domain/progress-variant-strategy.js';
import { RankedResults } from '../domain/ranked-results.js';
import type { IProgressSchemaChecker } from './progress-schema-checker.js';
import type { BestAttemptRecord, ITransactionRunner, ResultColumns } from './transaction-runner.js';

export interface SyncProgressInput {
  /** Always the user of the JWT, never one from the URL or the body (SEC-API-01). */
  readonly userId: string;
  readonly gameId: GameId;
  /** The body as it arrived: it is validated here, not trusted. */
  readonly body: unknown;
}

/** The consolidated progress returned by `SyncProgressUseCase` (application contract). */
export type SyncProgressOutput = GameProgress;

/** The sections of a progress, to see what a request sent. */
type Sections = Readonly<Record<string, Section>>;

/**
 * API-03: the sync of the progress of one variant (RN-COM-83 to 86, D-49, ARQ-04-API §3). The body may hold every
 * result or only the ones that changed. In order:
 *
 * 1. the body fits `progressUpdate`, its sections have the shape of the variant of the route, and every level
 *    with a result without powers is also completed in its section (400, RN-COM-116);
 * 2. the results are plausible (RN-COM-108): stars, score, date, and every level exists for that variant and
 *    topology (400, nothing is saved);
 * 3. in one transaction, with the row of the user and variant locked, the stored progress is consolidated with
 *    what was sent (the results without powers apart, RN-COM-116), and the progress and the best attempts are
 *    saved; the ranking reads the results without powers of the best attempts (RN-COM-100);
 * 4. the answer is the consolidated value of what was sent, not of everything that is stored.
 *
 * What differs between variants (the order of two results, what is plausible, the columns of a best attempt and
 * whether a level of topology `any` fits every section) is the strategy of the variant in the registry, so this
 * use case does not change when a variant is added (api #93, D-260, D-261).
 *
 * A section sent without `ranked` comes from an app without powers, so its results are also the ones without
 * powers (RankedResults): an old app keeps working and its results keep counting for the ranking.
 */
export class SyncProgressUseCase implements UseCase<SyncProgressInput, GameProgress> {
  constructor(
    private readonly schema: IProgressSchemaChecker,
    private readonly variants: ProgressVariantRegistry,
    private readonly plausibility: PlausibilityPolicy,
    private readonly consolidator: ProgressConsolidator,
    private readonly catalog: ILevelCatalog,
    private readonly transactions: ITransactionRunner,
    private readonly clock: IClock,
  ) {}

  async execute(input: SyncProgressInput): Promise<GameProgress> {
    const sent = this.parse(input);
    const variant = this.variants.for(input.gameId);

    if (!this.plausibility.isPlausible(input.gameId, sent.sections, this.clock.now())) {
      throw new ImplausibleResultError();
    }
    const rankedErrors = RankedResults.inconsistentResults(variant, sent.sections);
    if (rankedErrors.length > 0) throw new ValidationError(rankedErrors);
    const levelIds = levelIdsOf(sent.sections);
    await this.checkLevelsExist(input.gameId, variant, sent.sections, levelIds);

    return this.transactions.run(async (unit) => {
      await unit.lockLevels(levelIds);
      const stored = (await unit.lockProgress(input.userId, input.gameId)) ?? {
        gameId: input.gameId,
        sections: {},
      };
      const merged = this.consolidator.consolidate(stored, sent);
      const answer = onlyWhatWasSent(merged, sent);

      await unit.saveProgress(input.userId, merged);
      await unit.saveBestAttempts(input.userId, bestAttemptsOf(answer, variant));
      return answer;
    });
  }

  /** Step 1: the schema of the body, then the shape of every section for the variant of the route. */
  private parse(input: SyncProgressInput): GameProgress {
    const bodyErrors = this.schema.checkUpdate(input.body);
    if (bodyErrors.length > 0) throw new ValidationError(bodyErrors);

    const sent: GameProgress = {
      gameId: input.gameId,
      sections: (input.body as { sections: Sections }).sections,
    };
    const shapeErrors = this.schema.checkGameProgress(sent);
    if (shapeErrors.length > 0) throw new ValidationError(shapeErrors);

    const rankedIssues = RankedResults.levelsNotCompleted(sent.sections);
    if (rankedIssues.length > 0) throw new ValidationError(toFieldErrors(rankedIssues));
    return sent;
  }

  /** Step 2, the part that needs the catalog: a level of a result must be published for that variant and topology. */
  private async checkLevelsExist(
    gameId: GameId,
    variant: IProgressVariantStrategy,
    sections: Sections,
    ids: readonly string[],
  ): Promise<void> {
    if (ids.length === 0) return;

    const published = await this.catalog.findByIds(ids);
    for (const [topology, section] of Object.entries(sections)) {
      if (section.kind !== 'levels') continue;
      for (const id of Object.keys(section.levels)) {
        const level = published.get(id);
        // A level of topology `any` is played with any topology when its variant allows it (RN-COM-75, D-260)
        const sameTopology =
          level !== undefined &&
          (level.topology === topology || (variant.acceptsAnyTopology && level.topology === 'any'));
        if (level?.gameId !== gameId || !sameTopology) throw new ImplausibleResultError();
      }
    }
  }
}

/** Unique level ids across all `levels` sections of a progress payload. */
function levelIdsOf(sections: Sections): string[] {
  const ids = new Set<string>();
  for (const section of Object.values(sections)) {
    if (section.kind === 'levels') Object.keys(section.levels).forEach((id) => ids.add(id));
  }
  return [...ids];
}

/**
 * The consolidated value of what was sent: the same sections, and in each one only the levels that were sent, with
 * their results without powers. `ranked` is left out when it says the same as the results (RankedResults).
 */
function onlyWhatWasSent(merged: GameProgress, sent: GameProgress): GameProgress {
  const sections: Record<string, Section> = {};
  for (const [topology, sentSection] of Object.entries(sent.sections)) {
    const section = merged.sections[topology] as Section;
    if (section.kind === 'highScore' || sentSection.kind === 'highScore') {
      sections[topology] = section;
      continue;
    }
    const ids = Object.keys(sentSection.levels);
    const rankedLevels = RankedResults.ofLevels(section).levels;
    sections[topology] = RankedResults.canonical({
      kind: 'levels',
      levels: pick(section.levels, ids),
      ranked: { levels: pick(rankedLevels, ids) },
    });
  }
  return { gameId: merged.gameId, sections };
}

/** The attempts of these levels that `levels` has. */
function pick(
  levels: Readonly<Record<string, LevelAttempt>>,
  ids: readonly string[],
): Record<string, LevelAttempt> {
  return Object.fromEntries(
    ids.flatMap((id) => (levels[id] === undefined ? [] : [[id, levels[id]]])),
  ) as Record<string, LevelAttempt>;
}

/** The rows of `best_attempts` for a progress: one per level, or one per topology for a record (ARQ-04-API §2). */
function bestAttemptsOf(
  progress: GameProgress,
  variant: IProgressVariantStrategy,
): BestAttemptRecord[] {
  const records: BestAttemptRecord[] = [];
  for (const [topology, section] of Object.entries(progress.sections)) {
    if (section.kind === 'highScore') {
      const rankedBest = RankedResults.ofRecord(section).best;
      records.push({
        gameId: progress.gameId,
        topology,
        levelId: '',
        ...columnsOf(variant, section.best),
        ranked: rankedBest === undefined ? null : columnsOf(variant, rankedBest),
      });
      continue;
    }
    const rankedLevels = RankedResults.ofLevels(section).levels;
    for (const [levelId, attempt] of Object.entries(section.levels)) {
      const rankedAttempt = rankedLevels[levelId];
      records.push({
        gameId: progress.gameId,
        topology,
        levelId,
        ...columnsOf(variant, attempt),
        ranked: rankedAttempt === undefined ? null : columnsOf(variant, rankedAttempt),
      });
    }
  }
  return records;
}

/** The columns of `best_attempts` of a result: the variant metrics, and the instant (ARQ-04-API §2). */
function columnsOf(variant: IProgressVariantStrategy, result: VariantResult): ResultColumns {
  return { ...variant.metricsOf(result), achievedAt: result.achievedAt };
}
