import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { PlatformHttpTestApi } from '../support/api/platform-http.test-api.js';

describe('SEC-API-04 · rate limiting by IP (limits are low in the test, tests.md)', () => {
  let api: PlatformHttpTestApi;

  afterEach(async () => {
    await api.close();
  });

  describe('the strict limit of /v1/auth/*', () => {
    beforeEach(async () => {
      api = await PlatformHttpTestApi.start({ authLimit: 2, globalLimit: 1000 });
    });

    it('should_answer_429_with_retry_after_when_login_attempts_exceed_the_limit', async () => {
      // Arrange
      api.givenSignInAttempts(2);

      // Act
      await api.whenSomeoneTriesToSignIn();

      // Assert
      api.thenTheAnswerIsAProblem(429, 'too-many-requests');
      api.thenItSaysWhenToRetry();
      api.thenItMeetsTheContract();
    });

    it('should_not_apply_the_auth_limit_to_other_routes_when_the_auth_limit_is_reached', async () => {
      // Arrange
      api.givenTheSignInLimitWasReached();

      // Act
      await api.whenTheHealthIsCheckedAtOnce(5);

      // Assert
      api.thenTheAnswersAre([200, 200, 200, 200, 200]);
    });
  });

  describe('the strict limit when the path changes case', () => {
    beforeEach(async () => {
      api = await PlatformHttpTestApi.start({ authLimit: 2, globalLimit: 1000 });
    });

    it('should_apply_the_auth_limit_when_the_path_changes_case', async () => {
      // Arrange: Express routes `/V1/AUTH/login` to login (a 400 here: the body is empty); the global limit is 1000, so only the strict limit
      // (2 per minute) can answer 429 here.

      // Act
      await api.whenSomeoneTriesToSignInWithTheUpperCasePath(3);

      // Assert
      api.thenTheAnswersAre([400, 400, 429]);
    });
  });

  describe('the global limit', () => {
    beforeEach(async () => {
      api = await PlatformHttpTestApi.start({ globalLimit: 2, authLimit: 1000 });
    });

    it('should_answer_429_when_any_route_exceeds_the_global_limit', async () => {
      // Arrange
      api.givenHealthChecks(2);

      // Act
      await api.whenTheHealthIsChecked();

      // Assert
      api.thenTheAnswerIs(429);
      api.thenItSaysWhenToRetry();
    });
  });
});
