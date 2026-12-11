import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { AccountHttpTestApi } from '../support/api/account-http.test-api.js';
import { UserMother } from '../support/mothers/user.mother.js';

describe('API-01 · POST /v1/auth/register (PostgreSQL)', () => {
  let api: AccountHttpTestApi;

  beforeAll(async () => {
    api = await AccountHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
  });

  describe('a new account', () => {
    it('should_answer_201_with_a_token_when_the_email_is_new_and_the_data_is_valid', async () => {
      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      api.thenTheAnswerIs(201);
      api.thenTheAnswerIsATokenFor('AnaP');
    });

    it('should_issue_a_token_of_the_new_user_when_the_account_is_created', async () => {
      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      await api.thenTheTokenIsOf('ana@example.com', 'USER');
    });

    it('should_store_an_argon2id_hash_and_never_the_password_when_the_account_is_created', async () => {
      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      await api.thenTheStoredHashIsArgon2idWithout('ana@example.com', UserMother.password);
    });

    it('should_store_the_email_in_lower_case_and_the_user_role_when_the_account_is_created', async () => {
      // Act
      await api.whenSomeoneRegisters(UserMother.account({ email: 'Ana@Example.COM' }));

      // Assert
      await api.thenTheStoredAccountHas('ana@example.com', 'USER');
    });

    it('should_not_return_the_email_or_the_hash_when_the_account_is_created', async () => {
      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      api.thenTheAnswerDoesNotShow('ana@example.com', 'argon2');
      api.thenTheBodyHasOnlyTheFields('accessToken', 'displayName', 'expiresIn', 'tokenType');
    });

    it('should_accept_spaces_and_unicode_when_the_password_is_long_enough', async () => {
      // Arrange: 18 characters with spaces, accents and an emoji
      const password = 'contraseña ñandú 😀';

      // Act
      await api.whenSomeoneRegisters(UserMother.account({ password }));

      // Assert
      api.thenTheAnswerIs(201);
    });
  });

  describe('H-09 · a token sent with the new account is ignored', () => {
    it('should_answer_201_as_without_a_token_when_the_request_carries_an_expired_one', async () => {
      // Arrange: an app before hexablock-app#287 sends the token it kept (D-237)
      api.givenAnExpiredToken();

      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      api.thenTheAnswerIs(201);
      api.thenTheAnswerIsATokenFor('AnaP');
    });

    it('should_answer_201_as_without_a_token_when_the_request_carries_an_invalid_one', async () => {
      // Arrange
      api.givenATokenWithAnAlteredSignature();

      // Act
      await api.whenSomeoneRegisters(UserMother.account());

      // Assert
      api.thenTheAnswerIs(201);
      api.thenTheAnswerIsATokenFor('AnaP');
    });
  });

  describe('409 · the email or the display name is taken', () => {
    it('should_answer_409_email_taken_when_the_email_exists_with_other_capitals (D-03)', async () => {
      // Arrange
      await api.givenARegisteredAccount(UserMother.account());

      // Act
      await api.whenSomeoneRegisters(
        UserMother.account({ email: 'ANA@example.com', displayName: 'Other' }),
      );

      // Assert
      api.thenTheAnswerIs(409);
      api.thenTheProblemCodeIs('email-taken');
    });

    it('should_answer_409_display_name_taken_when_the_name_exists_with_other_capitals (RN-COM-109)', async () => {
      // Arrange
      await api.givenARegisteredAccount(UserMother.account());

      // Act
      await api.whenSomeoneRegisters(
        UserMother.account({ email: 'other@example.com', displayName: 'ANAp' }),
      );

      // Assert
      api.thenTheAnswerIs(409);
      api.thenTheProblemCodeIs('display-name-taken');
    });

    it('should_keep_one_account_when_the_second_registration_is_rejected', async () => {
      // Arrange
      await api.givenARegisteredAccount(UserMother.account());

      // Act
      await api.whenSomeoneRegisters(UserMother.account({ displayName: 'Other' }));

      // Assert
      await api.thenThereAreAccounts(1);
    });
  });

  describe('SEC-API-03 · invalid data and fields that are not allowed', () => {
    it('should_answer_400_and_create_nothing_when_the_body_has_a_role', async () => {
      // Act
      await api.whenSomeoneRegisters({ ...UserMother.account(), role: 'ADMIN' });

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheFieldErrorsAre({ pointer: '/role', code: 'not-allowed' });
      await api.thenThereAreAccounts(0);
    });

    it.each([
      [UserMother.account({ email: 'not-an-email' }), '/email', 'invalid-email'],
      [UserMother.account({ email: `${'a'.repeat(250)}@example.com` }), '/email', 'too-long'],
      [UserMother.account({ displayName: 'ab' }), '/displayName', 'too-short'],
      [UserMother.account({ displayName: 'a'.repeat(21) }), '/displayName', 'too-long'],
      [UserMother.account({ displayName: ' Ana ' }), '/displayName', 'invalid-format'],
      [UserMother.account({ displayName: 'Ana<script>' }), '/displayName', 'invalid-format'],
    ])(
      'should_answer_400_with_the_field_and_its_code_when_the_data_is_invalid (%#)',
      async (body, pointer, code) => {
        // Act
        await api.whenSomeoneRegisters(body);

        // Assert
        api.thenTheAnswerIs(400);
        api.thenAFieldErrorIs(pointer, code);
      },
    );

    it('should_answer_400_for_each_missing_field_when_the_body_is_empty', async () => {
      // Act
      await api.whenSomeoneRegisters({});

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheFieldsWithErrorsAre('/email', '/password', '/displayName');
    });
  });

  describe('SEC-API-02 · password rules (D-52)', () => {
    it.each([
      ['a'.repeat(14), 'too-short'],
      ['a'.repeat(129), 'too-long'],
      ['1q2w3e4r5t6y7u8i9o0p', 'too-common'],
    ])(
      'should_answer_400_in_password_and_create_nothing_when_the_password_breaks_a_rule (%#)',
      async (password, code) => {
        // Act
        await api.whenSomeoneRegisters(UserMother.account({ password }));

        // Assert
        api.thenTheAnswerIs(400);
        api.thenTheFieldErrorsAre({ pointer: '/password', code });
        await api.thenThereAreAccounts(0);
      },
    );

    it('should_not_repeat_the_password_when_the_answer_is_a_400', async () => {
      // Arrange
      const password = 'tiny-secret';

      // Act
      await api.whenSomeoneRegisters(UserMother.account({ password }));

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheAnswerDoesNotShow(password);
    });
  });
});

describe('SEC-API-04 · POST /v1/auth/register is limited to 5 attempts per minute', () => {
  let api: AccountHttpTestApi;

  beforeAll(async () => {
    api = await AccountHttpTestApi.startWithTheRealLimits();
  });

  afterAll(async () => {
    await api.close();
  });

  it('should_answer_429_with_retry_after_when_the_sixth_attempt_comes_in_the_same_minute', async () => {
    // Arrange: five attempts that fail validation, which is cheap and still counts
    await api.givenFiveRegistrationsThatFailValidation();

    // Act
    await api.whenSomeoneRegisters({});

    // Assert
    api.thenTheAnswerIs(429);
    api.thenItAsksToRetryAfterAtLeastOneSecond();
  });
});
