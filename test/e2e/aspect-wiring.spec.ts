import { afterAll, beforeAll, describe, it } from '@jest/globals';
import { AspectWiringTestApi } from '../support/api/aspect-wiring.test-api.js';

describe('D-42 · every use case goes through its aspects', () => {
  let api: AspectWiringTestApi;

  beforeAll(async () => {
    // Arrange
    api = await AspectWiringTestApi.start();

    // Act
    await api.whenEveryUseCaseRuns();
  });

  afterAll(async () => {
    await api.close();
  });

  it.each(AspectWiringTestApi.useCaseNames())('should_log_%s_when_it_runs', (useCase) => {
    // Assert
    api.thenItLogged(useCase);
  });

  it.each(['SyncProgress', 'GetLeaderboard'])('should_measure_%s_when_it_runs', (useCase) => {
    // Assert
    api.thenItWasMeasured(useCase);
  });

  it.each(
    AspectWiringTestApi.useCaseNames().filter(
      (name) => !['SyncProgress', 'GetLeaderboard'].includes(name),
    ),
  )('should_not_measure_%s_when_it_runs', (useCase) => {
    // Assert
    api.thenItWasNotMeasured(useCase);
  });
});
