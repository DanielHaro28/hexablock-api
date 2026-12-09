import { afterAll, describe, it } from '@jest/globals';
import { HealthProbeTestApi } from '../../support/api/health-probe.test-api.js';

describe('RF-92 · PrismaHealthProbe', () => {
  afterAll(() => HealthProbeTestApi.close());

  it('should_report_available_when_the_database_answers', async () => {
    // Arrange
    const health = HealthProbeTestApi.start().givenTheTestDatabase();

    // Act
    await health.whenTheProbeChecksTheDatabase();

    // Assert
    health.thenItReportsAvailable();
  });

  it('should_report_not_available_without_throwing_when_the_database_cannot_be_reached', async () => {
    // Arrange: nothing listens on port 1
    const health = HealthProbeTestApi.start().givenADatabaseNobodyListensTo();

    // Act
    await health.whenTheProbeChecksTheDatabase();

    // Assert
    health.thenItReportsNotAvailable();
  });

  it('should_report_not_available_within_the_timeout_when_the_database_accepts_but_never_answers', async () => {
    // Arrange: a server that accepts the TCP connection and stays silent, like a host that drops packets
    const health = HealthProbeTestApi.start()
      .givenADatabaseThatAcceptsButNeverAnswers()
      .givenTheProbeWaitsAtMost(200);

    // Act
    await health.whenTheProbeChecksTheDatabase();

    // Assert
    health.thenItReportsNotAvailable();
    health.thenItAnsweredWithin(2000);
  });
});
