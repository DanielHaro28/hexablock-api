import { afterAll, describe, it } from '@jest/globals';
import { ConflictError } from '../../../src/common/domain/domain-error.js';
import { UserStoreTestApi } from '../../support/api/user-store.test-api.js';
import { UserMother } from '../../support/mothers/user.mother.js';

describe('API-01 · PrismaUserRepository (PostgreSQL)', () => {
  afterAll(() => UserStoreTestApi.close());

  it('should_store_the_account_with_the_user_role_when_it_is_created', async () => {
    // Arrange
    const users = await UserStoreTestApi.start();

    // Act
    await users.whenTheAccountIsCreated(UserMother.newUser());

    // Assert
    users.thenTheCreatedUserIs({ email: 'ana@example.com', displayName: 'AnaP', role: 'USER' });
    await users.thenTheStoredAccountHas('$argon2id$stub', 'USER');
  });

  it('should_answer_email_taken_when_the_email_exists_with_other_capitals', async () => {
    // Arrange
    const users = (await UserStoreTestApi.start()).givenTheAccount(UserMother.newUser());

    // Act
    await users.whenTheAccountIsCreated(
      UserMother.newUser({ email: 'ANA@Example.COM', displayName: 'Other' }),
    );

    // Assert
    users.thenItIsRejectedWith(ConflictError);
    users.thenTheErrorCodeIs('email-taken');
  });

  it('should_answer_display_name_taken_when_the_name_exists_with_other_capitals (RN-COM-109)', async () => {
    // Arrange
    const users = (await UserStoreTestApi.start()).givenTheAccount(UserMother.newUser());

    // Act
    await users.whenTheAccountIsCreated(
      UserMother.newUser({ email: 'other@example.com', displayName: 'anap' }),
    );

    // Assert
    users.thenTheErrorCodeIs('display-name-taken');
  });

  it('should_answer_email_taken_when_both_the_email_and_the_name_exist', async () => {
    // Arrange
    const users = (await UserStoreTestApi.start()).givenTheAccount(UserMother.newUser());

    // Act
    await users.whenTheAccountIsCreated(UserMother.newUser());

    // Assert
    users.thenTheErrorCodeIs('email-taken');
  });

  it('should_create_only_one_account_when_two_requests_use_the_same_email_at_once', async () => {
    // Arrange
    const users = await UserStoreTestApi.start();

    // Act
    await users.whenTwoAccountsAreCreatedAtOnce(
      UserMother.newUser({ displayName: 'First' }),
      UserMother.newUser({ displayName: 'Second' }),
    );

    // Assert
    users.thenOnlyOneWasCreated();
    users.thenTheOtherIsRejectedWithTheCode('email-taken');
    await users.thenTheNumberOfStoredAccountsIs(1);
  });

  it('should_find_the_credentials_when_the_email_has_other_capitals', async () => {
    // Arrange
    const users = (await UserStoreTestApi.start()).givenTheAccount(UserMother.newUser());

    // Act
    await users.whenTheCredentialsAreLookedUpBy('ANA@EXAMPLE.COM');

    // Assert
    users.thenTheCredentialsFoundAre({
      displayName: 'AnaP',
      role: 'USER',
      passwordHash: '$argon2id$stub',
    });
  });

  it('should_find_nothing_when_the_email_has_no_account', async () => {
    // Arrange
    const users = await UserStoreTestApi.start();

    // Act
    await users.whenTheCredentialsAreLookedUpBy('nobody@example.com');

    // Assert
    users.thenNothingIsFound();
  });
});
