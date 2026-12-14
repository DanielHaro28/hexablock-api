import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { ProgressHttpTestApi } from '../support/api/progress-http.test-api.js';
import { ProgressMother } from '../support/mothers/progress.mother.js';
import { UserMother } from '../support/mothers/user.mother.js';

const ANA = UserMother.account();
const LUIS = UserMother.otherAccount();

describe('RN-COM-90 · GET /v1/me/progress (PostgreSQL)', () => {
  let api: ProgressHttpTestApi;

  beforeAll(async () => {
    api = await ProgressHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
    await api.givenTheUsers(ANA, LUIS);
  });

  it('should_answer_200_with_the_progress_of_every_variant_and_topology_when_the_user_has_it', async () => {
    // Arrange
    await api.givenTheStoredProgressOf(ANA, ProgressMother.linesExample(), ProgressMother.fit());

    // Act
    await api.whenTheProgressIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheGamesReadAre(ProgressMother.fit(), ProgressMother.linesExample());
  });

  it('should_answer_200_with_an_empty_list_when_the_user_has_no_progress', async () => {
    // Act
    await api.whenTheProgressIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheGamesReadAre();
  });

  describe('RN-COM-84, 86, 90 · more than 1000 levels accumulated across sync batches', () => {
    it('should_answer_200_matching_allProgress_with_1001_levels_when_synced_in_two_batches', async () => {
      // Arrange
      const allIds = Array.from(
        { length: 1001 },
        (_, index) => `fit-hex-${String(index + 1).padStart(4, '0')}`,
      );
      await api.givenThePublishedLevels(...allIds);
      await api.givenTheUserSynced(ANA, ProgressMother.fitWithLevels(...allIds.slice(0, 500)));
      await api.givenTheUserSynced(ANA, ProgressMother.fitWithLevels(...allIds.slice(500)));

      // Act
      await api.whenTheProgressIsReadBy(ANA);

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheGamesReadAre(ProgressMother.fitWithLevels(...allIds));
    });
  });

  describe('SEC-API-01 · only the progress of the user of the token', () => {
    it('should_not_show_the_progress_of_another_user_when_both_have_progress', async () => {
      // Arrange
      await api.givenTheStoredProgressOf(ANA, ProgressMother.fit());

      // Act
      await api.whenTheProgressIsReadBy(LUIS);

      // Assert
      api.thenTheGamesReadAre();
      await api.thenTheStoredProgressOf(ANA, ProgressMother.fit());
    });

    it('should_ignore_a_user_id_in_the_query_when_it_names_another_user', async () => {
      // Arrange
      await api.givenTheStoredProgressOf(ANA, ProgressMother.fit({ 'fit-hex-001': {} }));

      // Act: Luis asks for the progress of Ana by putting her id in the query
      await api.whenTheProgressIsReadByNamingInTheQuery(LUIS, ANA);

      // Assert: the id of the query is not read; Luis gets his own (empty) progress, not the one of Ana
      api.thenTheAnswerIs(200);
      api.thenTheGamesReadAre();
      api.thenTheAnswerDoesNotShow('fit-hex-001');
    });

    it('should_answer_401_when_there_is_no_token', async () => {
      // Act
      await api.whenTheProgressIsReadWithoutAToken();

      // Assert
      api.thenTheAnswerIs(401);
      api.thenItAsksForABearerToken();
    });
  });
});
