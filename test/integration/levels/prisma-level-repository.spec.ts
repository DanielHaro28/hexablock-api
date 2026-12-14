import { afterAll, describe, it } from '@jest/globals';
import { ConflictError, NotFoundError } from '../../../src/common/domain/domain-error.js';
import { LevelStoreTestApi } from '../../support/api/level-store.test-api.js';
import { LevelMother } from '../../support/mothers/level.mother.js';

const FIT_HEX_001 = LevelMother.fit();
const SORT_ANY_001 = LevelMother.sortOfAnyTopology();
const SORT_HEX_007 = LevelMother.sortWithStacks();

afterAll(() => LevelStoreTestApi.close());

describe('LVL-01 · PrismaLevelRepository (PostgreSQL)', () => {
  it('should_return_the_stored_level_document_when_the_level_is_published', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenThePublishedLevel(FIT_HEX_001);

    // Act
    await levels.whenTheChangesAreListed({ gameId: 'hexa-fit', topologies: ['hex'] });

    // Assert
    levels.thenTheOnlyListedLevelIs(FIT_HEX_001);
    levels.thenTheFirstChangeNumberIsABigint();
  });

  it('should_return_the_levels_in_the_order_they_were_published_when_there_are_several', async () => {
    // Arrange: published in the opposite order of their `order`
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(SORT_HEX_007)
      .givenThePublishedLevel(SORT_ANY_001);

    // Act
    await levels.whenTheChangesAreListed({ gameId: 'hexa-sort', topologies: ['hex', 'any'] });

    // Assert
    levels.thenTheListedIdsAre('sort-hex-007', 'sort-any-001');
    levels.thenTheChangeNumbersIncrease();
  });

  it('should_filter_by_variant_and_topology_when_other_levels_are_published', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(FIT_HEX_001)
      .givenThePublishedLevel(SORT_HEX_007)
      .givenThePublishedLevel(SORT_ANY_001);

    // Act
    await levels.whenTheChangesAreListed(
      { gameId: 'hexa-fit', topologies: ['hex'] },
      { gameId: 'hexa-sort', topologies: ['square', 'any'] },
    );

    // Assert
    levels.thenTheDownloadsHaveTheIds(['fit-hex-001'], ['sort-any-001']);
  });

  it('should_return_only_the_levels_after_the_sequence_when_a_cursor_is_given', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(SORT_HEX_007)
      .givenThePublishedLevel(SORT_ANY_001);

    // Act
    await levels.whenTheChangesAreListed({
      gameId: 'hexa-sort',
      topologies: ['hex', 'any'],
      after: 'sort-hex-007',
    });

    // Assert
    levels.thenTheListedIdsAre('sort-any-001');
  });

  it('should_return_at_most_the_limit_when_there_are_more_levels', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(SORT_HEX_007)
      .givenThePublishedLevel(SORT_ANY_001);

    // Act
    await levels.whenTheChangesAreListed({
      gameId: 'hexa-sort',
      topologies: ['hex', 'any'],
      limit: 1,
    });

    // Assert
    levels.thenTheNumberOfListedLevelsIs(1);
  });

  it('should_return_a_level_again_after_its_cursor_when_it_was_updated (RN-COM-77)', async () => {
    // Arrange: the app downloaded both levels, then the first one is updated with a higher version
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(SORT_HEX_007)
      .givenThePublishedLevel(SORT_ANY_001)
      .givenTheLevelChangedToVersion(SORT_HEX_007, 2);

    // Act
    await levels.whenTheChangesAreListed({
      gameId: 'hexa-sort',
      topologies: ['hex', 'any'],
      after: 'sort-any-001',
    });

    // Assert: the trigger gave the update a new, higher change number
    levels.thenTheListedIdsAre('sort-hex-007');
    levels.thenTheFirstListedChangeIsNewerThanWhenStored('sort-hex-007');
    levels.thenTheFirstListedVersionIs(2);
  });
});

describe('LVL-02 · PrismaLevelRepository, publishing (PostgreSQL)', () => {
  it('should_store_the_level_and_return_it_in_the_download_when_it_is_created', async () => {
    // Arrange
    const levels = await LevelStoreTestApi.start();

    // Act
    await levels.whenTheLevelIsCreated(LevelMother.validated(FIT_HEX_001));

    // Assert
    await levels.thenTheStoredRowOf('fit-hex-001', {
      gameId: 'hexa-fit',
      topology: 'hex',
      order: 1,
      version: 1,
    });
    await levels.thenTheStoredDocumentOf('fit-hex-001', FIT_HEX_001);
    await levels.thenTheDownloadOf({ gameId: 'hexa-fit', topologies: ['hex'] }, 'fit-hex-001');
  });

  it('should_answer_level_exists_when_the_id_is_already_used', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenTheCreatedLevel(
      LevelMother.validated(FIT_HEX_001),
    );

    // Act
    await levels.whenTheLevelIsCreated(LevelMother.validated(FIT_HEX_001, 5));

    // Assert
    levels.thenItIsRejectedWith(ConflictError);
    levels.thenTheErrorCodeIs('level-exists');
    await levels.thenTheStoredVersionOf('fit-hex-001', 1);
  });

  it('should_create_only_one_level_when_two_requests_use_the_same_id_at_once', async () => {
    // Arrange
    const levels = await LevelStoreTestApi.start();

    // Act
    await levels.whenTheLevelIsCreatedTwiceAtOnce(LevelMother.validated(FIT_HEX_001));

    // Assert
    levels.thenOnlyOneSucceeded();
    levels.thenTheOtherIsRejectedWithTheCode('level-exists');
  });

  it('should_return_the_stored_version_when_the_level_exists_and_nothing_when_it_does_not', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenTheCreatedLevel(
      LevelMother.validated(FIT_HEX_001, 3),
    );

    // Act
    await levels.whenTheVersionsAreLookedUp('fit-hex-001', 'fit-hex-999');

    // Assert
    levels.thenTheVersionsFoundAre(3, undefined);
  });

  it('should_replace_the_level_and_move_it_to_the_end_of_the_download_when_the_version_is_higher', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenTheCreatedLevel(LevelMother.validated(SORT_HEX_007))
      .givenTheCreatedLevel(LevelMother.validated(SORT_ANY_001));

    // Act
    await levels.whenTheLevelIsUpdated(LevelMother.validated(SORT_HEX_007, 2));

    // Assert
    await levels.thenTheStoredVersionOf('sort-hex-007', 2);
    await levels.thenTheVersionInTheStoredDocumentOf('sort-hex-007', 2);
    await levels.thenItsChangeNumberGrew('sort-hex-007');
    await levels.thenItsPublicationDateDidNotChange('sort-hex-007');
  });

  it.each([1, 0])(
    'should_answer_stale_version_and_keep_the_level_when_the_version_is_%s',
    async (version) => {
      // Arrange
      const levels = (await LevelStoreTestApi.start()).givenTheCreatedLevel(
        LevelMother.validated(FIT_HEX_001, 1),
      );

      // Act
      await levels.whenTheLevelIsUpdated(LevelMother.validated(FIT_HEX_001, version));

      // Assert
      levels.thenTheErrorCodeIs('stale-version');
      await levels.thenTheStoredVersionOf('fit-hex-001', 1);
    },
  );

  it('should_answer_not_found_when_the_level_does_not_exist', async () => {
    // Arrange
    const levels = await LevelStoreTestApi.start();

    // Act
    await levels.whenTheLevelIsUpdated(LevelMother.validated(FIT_HEX_001, 2));

    // Assert
    levels.thenItIsRejectedWith(NotFoundError);
  });

  it('should_accept_only_one_update_when_two_administrators_send_the_same_version_at_once', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenTheCreatedLevel(
      LevelMother.validated(FIT_HEX_001, 1),
    );

    // Act
    await levels.whenTheLevelIsUpdatedTwiceAtOnce(LevelMother.validated(FIT_HEX_001, 2));

    // Assert
    levels.thenOnlyOneSucceeded();
    levels.thenTheOtherIsRejectedWithTheCode('stale-version');
  });
});

describe('RN-COM-77 · concurrent incremental download (D-48)', () => {
  const SORT_ANY_002 = LevelMother.sortOfAnyTopology({ id: 'sort-any-002', order: 2 });

  it('should_deliver_both_levels_when_concurrent_inserts_commit_in_reverse_order_with_intermediate_read', async () => {
    // Arrange
    const levels = await LevelStoreTestApi.start();

    // Act
    await levels.whenConcurrentInsertsCommitInReverseOrderWithIntermediateRead(
      LevelMother.validated(SORT_ANY_001, 1),
      LevelMother.validated(SORT_ANY_002, 1),
    );

    // Assert
    levels.thenBothLevelsWereDelivered(
      { id: 'sort-any-001', version: 1 },
      { id: 'sort-any-002', version: 1 },
    );
  });

  it('should_deliver_both_updated_levels_when_concurrent_updates_commit_in_reverse_order_with_intermediate_read', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(SORT_ANY_001)
      .givenThePublishedLevel(SORT_ANY_002);

    // Act
    await levels.whenConcurrentUpdatesCommitInReverseOrderWithIntermediateRead(
      LevelMother.validated(SORT_ANY_001, 2),
      LevelMother.validated(SORT_ANY_002, 2),
    );

    // Assert
    levels.thenBothLevelsWereDelivered(
      { id: 'sort-any-001', version: 2 },
      { id: 'sort-any-002', version: 2 },
    );
  });
});
