import { describe, it } from '@jest/globals';
import { UnauthorizedError } from '../../../../src/common/domain/domain-error.js';
import { AuthGuardTestApi } from '../../../support/api/auth-guard.test-api.js';
import { UserMother } from '../../../support/mothers/user.mother.js';

describe('SEC-API-02 · JwtAuthGuard on a public route that reads the caller (RN-COM-106)', () => {
  it('should_set_the_user_when_the_token_is_valid', async () => {
    // Arrange
    const ana = UserMother.caller({ userId: 'user-ana' });
    const guard = new AuthGuardTestApi()
      .givenTheTokenBelongsTo(ana)
      .givenTheHeader('Bearer a-valid-token');

    // Act
    await guard.whenTheRankingIsRequested();

    // Assert
    guard.thenTheRequestPasses();
    guard.thenTheCallerIs(ana);
  });

  it('should_leave_the_caller_anonymous_when_the_token_is_not_valid', async () => {
    // Arrange
    const guard = new AuthGuardTestApi()
      .givenTheVerifierFailsWith(new UnauthorizedError(true))
      .givenTheHeader('Bearer an-expired-token');

    // Act
    await guard.whenTheRankingIsRequested();

    // Assert
    guard.thenTheRequestPasses();
    guard.thenTheCallerIsAnonymous();
  });

  it('should_leave_the_caller_anonymous_without_asking_the_verifier_when_no_bearer_token_comes', async () => {
    // Arrange
    const guard = new AuthGuardTestApi()
      .givenTheTokenBelongsTo(UserMother.caller({ userId: 'user-ana' }))
      .givenTheHeader('Basic dXNlcjpwYXNz');

    // Act
    await guard.whenTheRankingIsRequested();

    // Assert
    guard.thenTheRequestPasses();
    guard.thenTheCallerIsAnonymous();
    guard.thenTheTokenWasNotRead();
  });

  it('should_fail_the_request_when_the_verifier_fails_for_another_reason', async () => {
    // Arrange
    const failure = new Error('the key store is down');
    const guard = new AuthGuardTestApi()
      .givenTheVerifierFailsWith(failure)
      .givenTheHeader('Bearer a-token');

    // Act
    await guard.whenTheRankingIsRequested();

    // Assert
    guard.thenTheRequestFailsWith(failure);
  });

  it('should_not_read_the_token_when_the_route_is_only_public', async () => {
    // Arrange
    const guard = new AuthGuardTestApi()
      .givenTheTokenBelongsTo(UserMother.caller({ userId: 'user-ana' }))
      .givenTheHeader('Bearer a-valid-token');

    // Act
    await guard.whenTheHealthIsRequested();

    // Assert
    guard.thenTheRequestPasses();
    guard.thenTheCallerIsAnonymous();
    guard.thenTheTokenWasNotRead();
  });
});
