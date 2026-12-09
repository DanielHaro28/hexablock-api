import { expect } from '@jest/globals';
import { ServiceUnavailableError } from '../../../src/common/domain/domain-error.js';
import {
  CheckHealthUseCase,
  type HealthStatus,
} from '../../../src/modules/health/application/check-health.use-case.js';
import type { IHealthProbe } from '../../../src/modules/health/application/health-probe.js';

/** Fake of the port (D-56): it answers what the test says. */
class FakeHealthProbe implements IHealthProbe {
  available = true;

  isDatabaseAvailable(): Promise<boolean> {
    return Promise.resolve(this.available);
  }
}

/**
 * The health check, as a test sees it (RF-92, D-231): `given…` says whether the database answers, a single
 * `when…` checks the health and `then…` reads the answer or the error.
 */
export class HealthTestApi {
  private readonly probe = new FakeHealthProbe();
  private readonly checkHealth = new CheckHealthUseCase(this.probe);
  private answer: HealthStatus | undefined;
  private error: unknown;

  givenTheDatabaseIsAvailable(): this {
    this.probe.available = true;
    return this;
  }

  givenTheDatabaseIsNotAvailable(): this {
    this.probe.available = false;
    return this;
  }

  async whenTheHealthIsChecked(): Promise<void> {
    try {
      this.answer = await this.checkHealth.execute();
    } catch (error) {
      this.error = error;
    }
  }

  thenItReportsOk(): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual({ status: 'ok' });
  }

  thenItFailsAsServiceUnavailable(): void {
    expect(this.error).toBeInstanceOf(ServiceUnavailableError);
  }
}
