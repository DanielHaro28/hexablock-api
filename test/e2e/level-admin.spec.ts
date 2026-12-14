import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { LevelsHttpTestApi } from '../support/api/levels-http.test-api.js';
import { LevelMother } from '../support/mothers/level.mother.js';

describe('LVL-02 · POST /v1/levels and PUT /v1/levels/{id} (PostgreSQL)', () => {
  let levels: LevelsHttpTestApi;

  beforeEach(async () => {
    levels = await LevelsHttpTestApi.start();
  });

  afterEach(async () => {
    await levels.close();
  });

  describe('SEC-API-05 · who can publish', () => {
    it('should_answer_403_and_store_nothing_when_the_caller_is_a_player', async () => {
      // Act
      await levels.whenAPlayerPublishes(LevelMother.fit());

      // Assert
      levels.thenTheProblemIs(403, 'forbidden');
      await levels.thenTheStoredLevelsAre(0);
    });

    it('should_answer_401_when_there_is_no_token', async () => {
      // Act
      await levels.whenSomeonePublishesWithoutAToken(LevelMother.fit());

      // Assert
      levels.thenTheAnswerIs(401);
    });

    it('should_answer_403_when_a_player_tries_to_update_a_level', async () => {
      // Arrange
      levels.givenTheAdministratorPublished(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenAPlayerUpdates('fit-hex-001', LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheAnswerIs(403);
      await levels.thenTheStoredVersionIs('fit-hex-001', 1);
    });

    it('should_answer_401_when_there_is_no_token_to_update_a_level', async () => {
      // Act
      await levels.whenSomeoneUpdatesWithoutAToken('fit-hex-001', LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheAnswerIs(401);
    });
  });

  describe('publishing a new level (POST)', () => {
    it('should_answer_201_with_the_level_and_its_location_when_the_administrator_sends_a_valid_level', async () => {
      // Arrange
      const level = LevelMother.fit();

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheAnswerIs(201);
      levels.thenTheAnswerIsTheLevel(level);
      levels.thenTheLocationIs('/v1/levels/fit-hex-001');
    });

    it('should_make_the_level_available_in_the_download_when_it_was_published', async () => {
      // Arrange
      levels.givenTheAdministratorPublished(LevelMother.fit());

      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=hex');

      // Assert
      levels.thenTheDownloadIs([LevelMother.fit()]);
    });

    it('should_answer_409_level_exists_when_the_id_is_already_published', async () => {
      // Arrange
      levels.givenTheAdministratorPublished(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorPublishes(LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheProblemIs(409, 'level-exists');
    });
  });

  describe('RN-COM-71, 76 · a level that is not valid', () => {
    it('should_answer_400_invalid_level_with_the_field_when_the_level_breaks_the_schema', async () => {
      // Arrange
      const level = LevelMother.fitWithout('name');

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheProblemIs(400, 'invalid-level');
      levels.thenTheErrorsInclude({ pointer: '/name', code: 'required' });
      await levels.thenTheStoredLevelsAre(0);
    });

    it('should_answer_400_with_the_rule_when_the_level_breaks_a_structural_rule (RN-HF-12 a)', async () => {
      // Arrange: piece B with 4 cells, the first variation of E-HF-NIVEL
      const level = LevelMother.fitWithPieceBOfFourCells();

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheAnswerIs(400);
      levels.thenTheErrorsInclude({ pointer: '/variant/pieces', code: 'rn-hf-12-a' });
      await levels.thenTheStoredLevelsAre(0);
    });

    it('should_answer_400_with_the_rule_when_the_solution_leaves_the_figure (RN-HF-12 d)', async () => {
      // Arrange: the second variation of E-HF-NIVEL
      const level = LevelMother.fitWithPieceAOutsideTheFigure();

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheErrorsInclude({ pointer: '/variant/solution/A/2', code: 'rn-hf-12-d' });
    });

    it('should_not_repeat_the_values_the_administrator_sent_when_the_level_is_rejected', async () => {
      // Arrange
      const level = LevelMother.fit({ id: 'SECRET-ID', extra: 'SECRET-EXTRA' });

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheAnswerIs(400);
      levels.thenTheAnswerNeverShows('SECRET');
    });

    it('should_answer_400_when_the_body_is_not_a_level', async () => {
      // Act
      await levels.whenTheAdministratorPublishes({});

      // Assert
      levels.thenTheProblemIs(400, 'invalid-level');
    });

    it('should_answer_400_and_store_nothing_when_version_is_2147483648', async () => {
      // Arrange
      const level = LevelMother.fit({ version: 2_147_483_648 });

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheProblemIs(400, 'invalid-level');
      levels.thenTheErrorsInclude({ pointer: '/version', code: 'too-large' });
      await levels.thenTheStoredLevelsAre(0);
    });

    it('should_answer_201_and_store_the_level_when_version_is_2147483647', async () => {
      // Arrange
      const level = LevelMother.fit({ version: 2_147_483_647 });

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenTheAnswerIs(201);
      levels.thenTheAnswerIsTheLevel(level);
      await levels.thenTheStoredVersionIs('fit-hex-001', 2_147_483_647);
    });
  });

  describe('updating a level (PUT)', () => {
    beforeEach(() => {
      levels.givenTheAdministratorPublished(LevelMother.fit({ version: 1 }));
    });

    it('should_answer_200_with_the_level_and_deliver_it_again_when_the_version_is_higher (RN-COM-77)', async () => {
      // Arrange
      levels.givenTheAppDownloaded('gameId=hexa-fit&topology=hex');

      // Act
      await levels.whenTheAdministratorUpdates('fit-hex-001', LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheAnswerIs(200);
      levels.thenTheAnswerIsTheLevel(LevelMother.fit({ version: 2 }));
      await levels.thenDownloadingAgainDelivers([LevelMother.fit({ version: 2 })]);
    });

    it('should_answer_409_stale_version_when_the_version_is_not_higher', async () => {
      // Act
      await levels.whenTheAdministratorUpdates('fit-hex-001', LevelMother.fit({ version: 1 }));

      // Assert
      levels.thenTheProblemIs(409, 'stale-version');
    });

    it('should_answer_404_when_no_level_has_the_id_of_the_route', async () => {
      // Arrange
      const level = LevelMother.fit({ version: 2, id: 'fit-hex-002' });

      // Act
      await levels.whenTheAdministratorUpdates('fit-hex-002', level);

      // Assert
      levels.thenTheProblemIs(404, 'not-found');
    });

    it('should_answer_400_validation_failed_when_the_id_of_the_body_is_not_the_one_of_the_route', async () => {
      // Act
      await levels.whenTheAdministratorUpdates('fit-hex-002', LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheProblemIs(400, 'validation-failed');
      levels.thenTheErrorsAre([{ pointer: '/id', code: 'id-mismatch' }]);
    });

    it('should_answer_400_invalid_level_when_the_new_version_breaks_a_rule', async () => {
      // Arrange
      const level = LevelMother.fitWithIncoherentThresholds({ version: 2 });

      // Act
      await levels.whenTheAdministratorUpdates('fit-hex-001', level);

      // Assert
      levels.thenTheAnswerIs(400);
      levels.thenTheErrorsInclude({ pointer: '/variant/starThresholds/moves', code: 'rn-hf-12-g' });
      await levels.thenTheStoredVersionIs('fit-hex-001', 1);
    });
  });

  describe('RN-COM-73, 74 · levels are never deleted', () => {
    it('should_answer_404_and_keep_the_level_when_an_administrator_tries_to_delete_it', async () => {
      // Arrange
      levels.givenTheAdministratorPublished(LevelMother.fit());

      // Act
      await levels.whenTheAdministratorDeletes('fit-hex-001');

      // Assert
      levels.thenTheAnswerIs(404);
      await levels.thenTheStoredLevelsAre(1);
    });
  });
});
