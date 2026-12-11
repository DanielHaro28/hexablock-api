import { afterAll, describe, it } from '@jest/globals';
import { LevelStoreTestApi } from '../../support/api/level-store.test-api.js';
import { LevelMother } from '../../support/mothers/level.mother.js';

describe('RN-COM-108 · PrismaLevelCatalog (PostgreSQL)', () => {
  afterAll(() => LevelStoreTestApi.close());

  it('should_return_the_variant_and_topology_of_the_published_levels_when_their_ids_are_asked', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(LevelMother.fit())
      .givenThePublishedLevel(LevelMother.sortOfAnyTopology());

    // Act
    await levels.whenTheCatalogIsAskedFor('fit-hex-001', 'sort-any-001');

    // Assert
    levels.thenTheCatalogEntryOf('fit-hex-001', { gameId: 'hexa-fit', topology: 'hex' });
    levels.thenTheCatalogEntryOf('sort-any-001', { gameId: 'hexa-sort', topology: 'any' });
  });

  it('should_leave_out_the_ids_that_are_not_published_when_some_are_unknown', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenThePublishedLevel(LevelMother.fit());

    // Act
    await levels.whenTheCatalogIsAskedFor('fit-hex-001', 'fit-hex-999');

    // Assert
    levels.thenTheCatalogFoundOnly('fit-hex-001');
  });

  it('should_not_return_the_levels_that_were_not_asked_when_others_are_published', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(LevelMother.fit())
      .givenThePublishedLevel(LevelMother.fit({ id: 'fit-hex-002' }));

    // Act
    await levels.whenTheCatalogIsAskedFor('fit-hex-002');

    // Assert
    levels.thenTheCatalogFoundOnly('fit-hex-002');
  });

  it('should_answer_an_empty_map_when_no_id_is_asked', async () => {
    // Arrange
    const levels = await LevelStoreTestApi.start();

    // Act
    await levels.whenTheCatalogIsAskedFor();

    // Assert
    levels.thenTheCatalogFoundNothing();
  });
});

describe('D-274 · PrismaLevelCatalog reads the details the honey needs (PostgreSQL)', () => {
  afterAll(() => LevelStoreTestApi.close());

  it('should_return_the_order_and_the_variant_section_of_the_published_levels_when_their_ids_are_asked', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start())
      .givenThePublishedLevel(LevelMother.fit())
      .givenThePublishedLevel(LevelMother.sortWithStacks({ order: 7 }));

    // Act
    await levels.whenTheDetailsAreAskedFor('fit-hex-001', 'sort-hex-007');

    // Assert
    levels.thenTheDetailsAre(
      { id: 'fit-hex-001', gameId: 'hexa-fit', order: 1, variant: LevelMother.fitVariant() },
      {
        id: 'sort-hex-007',
        gameId: 'hexa-sort',
        order: 7,
        variant: LevelMother.sortVariantWithStacks(),
      },
    );
  });

  it('should_leave_out_the_ids_that_are_not_published_when_their_details_are_asked', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenThePublishedLevel(LevelMother.fit());

    // Act
    await levels.whenTheDetailsAreAskedFor('fit-hex-999');

    // Assert
    levels.thenTheDetailsAre();
  });

  it('should_answer_no_details_when_no_id_is_asked', async () => {
    // Arrange
    const levels = (await LevelStoreTestApi.start()).givenThePublishedLevel(LevelMother.fit());

    // Act
    await levels.whenTheDetailsAreAskedFor();

    // Assert
    levels.thenTheDetailsAre();
  });
});
