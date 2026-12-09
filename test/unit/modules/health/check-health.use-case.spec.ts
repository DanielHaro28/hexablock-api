import { describe, it } from '@jest/globals';
import { HealthTestApi } from '../../../support/api/health.test-api.js';

describe('RF-92 · CheckHealthUseCase', () => {
  it('should_report_ok_when_the_database_is_available', async () => {
    // Arrange
    const health = new HealthTestApi().givenTheDatabaseIsAvailable();

    // Act
    await health.whenTheHealthIsChecked();

    // Assert
    health.thenItReportsOk();
  });

  it('should_throw_service_unavailable_when_the_database_is_not_available', async () => {
    // Arrange
    const health = new HealthTestApi().givenTheDatabaseIsNotAvailable();

    // Act
    await health.whenTheHealthIsChecked();

    // Assert
    health.thenItFailsAsServiceUnavailable();
  });
});
