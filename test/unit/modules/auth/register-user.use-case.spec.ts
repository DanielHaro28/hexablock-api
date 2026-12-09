import { describe, it } from '@jest/globals';
import { AuthTestApi } from '../../../support/api/auth.test-api.js';
import { UserMother } from '../../../support/mothers/user.mother.js';

describe('API-01 · RegisterUserUseCase', () => {
  it('should_create_the_account_and_return_a_token_when_the_data_is_valid', async () => {
    // Arrange
    const auth = new AuthTestApi();

    // Act
    await auth.whenTheyRegister(UserMother.account({ displayName: 'AnaP' }));

    // Assert
    auth.thenTheyGetTheSessionOf('AnaP');
    auth.thenThereAreAccounts(1);
  });

  it('should_create_a_user_with_the_user_role_when_the_account_is_registered', async () => {
    // Arrange
    const auth = new AuthTestApi();

    // Act
    await auth.whenTheyRegister(UserMother.account({ displayName: 'AnaP' }));

    // Assert
    auth.thenTheAccountHasTheRole('USER');
    auth.thenOnlyOneTokenWasIssued('AnaP', 'USER');
  });

  it('should_store_the_hash_and_never_the_password_when_the_account_is_created', async () => {
    // Arrange
    const auth = new AuthTestApi();
    const account = UserMother.account();

    // Act
    await auth.whenTheyRegister(account);

    // Assert
    auth.thenOnlyTheHashOfThePasswordIsStored(account.password);
  });

  it('should_store_the_email_in_lower_case_when_it_has_capitals', async () => {
    // Arrange
    const auth = new AuthTestApi();

    // Act
    await auth.whenTheyRegister(UserMother.account({ email: 'Ana.Perez@Example.com' }));

    // Assert
    auth.thenTheAccountHasTheEmail('ana.perez@example.com');
  });

  it('should_answer_email_taken_when_the_email_exists_with_other_capitals', async () => {
    // Arrange
    const auth = new AuthTestApi().givenAnAccount(
      UserMother.account({ email: 'Ana.Perez@Example.com', displayName: 'AnaP' }),
    );

    // Act
    await auth.whenTheyRegister(
      UserMother.account({ email: 'ANA.PEREZ@EXAMPLE.COM', displayName: 'Other' }),
    );

    // Assert
    auth.thenItFailsWithAConflict();
    auth.thenTheErrorHasTheCode('email-taken');
  });

  it('should_answer_display_name_taken_when_the_name_exists_with_other_capitals', async () => {
    // Arrange
    const auth = new AuthTestApi().givenAnAccount(UserMother.account({ displayName: 'AnaP' }));

    // Act
    await auth.whenTheyRegister(
      UserMother.account({ email: 'other@example.com', displayName: 'anap' }),
    );

    // Assert
    auth.thenTheErrorHasTheCode('display-name-taken');
  });

  describe('SEC-API-02 · password rules', () => {
    it.each([
      ['a'.repeat(14), 'too-short'],
      ['a'.repeat(129), 'too-long'],
      ['1q2w3e4r5t6y7u8i9o0p', 'too-common'],
    ])(
      'should_reject_the_password_with_its_code_when_it_breaks_a_rule (%#)',
      async (password, code) => {
        // Arrange
        const auth = new AuthTestApi();

        // Act
        await auth.whenTheyRegister(UserMother.account({ password }));

        // Assert
        auth.thenThePasswordIsRejectedWith(code);
      },
    );

    it('should_not_hash_nor_store_anything_when_the_password_breaks_a_rule', async () => {
      // Arrange
      const auth = new AuthTestApi();

      // Act
      await auth.whenTheyRegister(UserMother.account({ password: 'short' }));

      // Assert
      auth.thenNothingWasHashedNorStored();
      auth.thenNoTokenWasIssued();
    });

    it('should_not_repeat_the_password_when_the_error_is_built', async () => {
      // Arrange
      const auth = new AuthTestApi();

      // Act
      await auth.whenTheyRegister(UserMother.account({ password: 'tiny-secret' }));

      // Assert
      auth.thenTheErrorDoesNotShow('tiny-secret');
    });
  });
});
