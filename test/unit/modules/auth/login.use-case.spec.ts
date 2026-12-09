import { describe, it } from '@jest/globals';
import { AuthTestApi } from '../../../support/api/auth.test-api.js';
import { UserMother } from '../../../support/mothers/user.mother.js';

describe('API-02 · LoginUseCase', () => {
  it('should_return_a_token_when_the_credentials_are_correct', async () => {
    // Arrange
    const auth = new AuthTestApi().givenAnAccount(UserMother.account({ displayName: 'AnaP' }));

    // Act
    await auth.whenTheyLogIn(UserMother.credentials());

    // Assert
    auth.thenTheyGetTheSessionOf('AnaP');
    auth.thenOnlyOneTokenWasIssued('AnaP', 'USER');
  });

  it('should_ignore_the_case_of_the_email_when_the_credentials_are_correct', async () => {
    // Arrange
    const auth = new AuthTestApi().givenAnAccount(
      UserMother.account({ email: 'ana@example.com', displayName: 'AnaP' }),
    );

    // Act
    await auth.whenTheyLogIn(UserMother.credentials({ email: 'ANA@Example.COM' }));

    // Assert
    auth.thenTheSessionIsFor('AnaP');
  });

  describe('SEC-API-02 · the same answer and the same work for any wrong credentials', () => {
    it('should_reject_with_invalid_credentials_when_the_password_is_wrong', async () => {
      // Arrange
      const auth = new AuthTestApi().givenAnAccount(UserMother.account());

      // Act
      await auth.whenTheyLogIn(UserMother.credentials({ password: 'another passphrase!' }));

      // Assert
      auth.thenTheLoginFailsWithInvalidCredentials();
      auth.thenNoTokenWasIssued();
    });

    it('should_reject_with_the_same_error_when_the_email_does_not_exist', async () => {
      // Arrange
      const auth = new AuthTestApi()
        .givenAnAccount(UserMother.account())
        .givenAnEarlierLoginWith(UserMother.credentials({ password: 'another passphrase!' }));

      // Act
      await auth.whenTheyLogIn(UserMother.credentials({ email: 'nobody@example.com' }));

      // Assert
      auth.thenTheErrorIsTheSameAsTheEarlierOne();
      auth.thenNoTokenWasIssued();
    });

    it('should_check_one_hash_when_the_email_does_not_exist_like_when_it_does', async () => {
      // Arrange
      const auth = new AuthTestApi()
        .givenAnAccount(UserMother.account())
        .givenAnEarlierLoginWith(UserMother.credentials({ password: 'another passphrase!' }));

      // Act
      await auth.whenTheyLogIn(UserMother.credentials({ email: 'nobody@example.com' }));

      // Assert: the costly step runs in both cases, so the time does not tell them apart
      auth.thenEachLoginCheckedOneHash();
    });

    it('should_not_accept_the_password_when_the_email_does_not_exist_whatever_the_dummy_hash_is', async () => {
      // Arrange
      const auth = new AuthTestApi().givenAnAccount(UserMother.account());

      // Act
      await auth.whenTheyLogIn(UserMother.credentials({ email: 'nobody@example.com' }));

      // Assert
      auth.thenTheLoginFailsWithInvalidCredentials();
      auth.thenThePasswordWasNotCheckedAgainstTheHashOfAnAccount();
    });
  });
});
