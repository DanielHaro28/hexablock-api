import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { AccountHttpTestApi } from '../support/api/account-http.test-api.js';
import { UserMother } from '../support/mothers/user.mother.js';

const { email, password } = UserMother.credentials();
const WRONG_PASSWORD = 'another long passphrase';

describe('API-02 · POST /v1/auth/login (PostgreSQL)', () => {
  let api: AccountHttpTestApi;

  beforeAll(async () => {
    api = await AccountHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
    await api.givenARegisteredAccount(UserMother.account());
  });

  describe('correct credentials', () => {
    it('should_answer_200_with_a_token_when_the_credentials_are_correct', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials());

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsATokenFor('AnaP');
    });

    it('should_issue_a_token_of_that_user_that_expires_in_24_hours_when_the_login_succeeds', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials());

      // Assert
      await api.thenTheTokenIsOf(email, 'USER');
      await api.thenTheTokenLasts(86_400);
    });

    it('should_answer_200_when_the_email_has_other_capitals', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials({ email: 'ANA@Example.COM' }));

      // Assert
      api.thenTheAnswerIs(200);
    });

    it('should_not_return_the_email_or_the_hash_when_the_login_succeeds', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials());

      // Assert
      api.thenTheAnswerDoesNotShow(email, 'argon2');
    });

    it('should_let_the_token_reach_a_protected_route_when_the_login_succeeds', async () => {
      // Arrange
      await api.givenSomeoneSignedInWith(UserMother.credentials());

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheCallerHasTheRole('USER');
    });
  });

  describe('H-09 · a token sent with the credentials is ignored', () => {
    it('should_answer_200_as_without_a_token_when_the_request_carries_an_expired_one', async () => {
      // Arrange: an app before hexablock-app#287 sends the token it kept (D-237)
      api.givenAnExpiredToken();

      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials());

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsATokenFor('AnaP');
    });

    it('should_answer_200_as_without_a_token_when_the_request_carries_an_invalid_one', async () => {
      // Arrange
      api.givenATokenWithAnAlteredSignature();

      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials());

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsATokenFor('AnaP');
    });
  });

  describe('SEC-API-02 · wrong credentials', () => {
    it('should_answer_401_invalid_credentials_when_the_password_is_wrong', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials({ password: WRONG_PASSWORD }));

      // Assert
      api.thenTheAnswerIs(401);
      api.thenTheProblemCodeIs('invalid-credentials');
      api.thenItAsksForABearerToken();
    });

    it('should_answer_the_same_when_the_email_does_not_exist_as_when_the_password_is_wrong', async () => {
      // Arrange
      await api.givenSomeoneSignedInWith(UserMother.credentials({ password: WRONG_PASSWORD }));

      // Act
      await api.whenSomeoneSignsIn(
        UserMother.credentials({ email: 'nobody@example.com', password: WRONG_PASSWORD }),
      );

      // Assert: same status, same headers, same body (only `instance`, the id of the request, differs)
      api.thenTheAnswerIsTheSameAsTheEarlierOne();
    });

    it('should_not_say_whether_the_email_exists_when_the_credentials_are_wrong', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials({ email: 'nobody@example.com' }));

      // Assert
      api.thenTheAnswerDoesNotShow('nobody@example.com');
      api.thenTheAnswerNeverMentions('exist');
      api.thenTheAnswerDoesNotShow(password);
    });
  });

  describe('invalid data', () => {
    it.each([
      [{ password }, '/email'],
      [{ email }, '/password'],
      [UserMother.credentials({ email: 'not-an-email' }), '/email'],
      [UserMother.credentials({ password: '' }), '/password'],
      [UserMother.credentials({ password: 'x'.repeat(129) }), '/password'],
      [{ ...UserMother.credentials(), role: 'ADMIN' }, '/role'],
    ])('should_answer_400_with_the_field_when_the_body_is_invalid (%#)', async (body, pointer) => {
      // Act
      await api.whenSomeoneSignsIn(body);

      // Assert
      api.thenTheAnswerIs(400);
      api.thenAFieldWithAnErrorIs(pointer);
    });

    it('should_not_repeat_the_password_when_the_body_is_invalid', async () => {
      // Act
      await api.whenSomeoneSignsIn(UserMother.credentials({ email: 'not-an-email' }));

      // Assert
      api.thenTheAnswerDoesNotShow(password);
    });
  });
});
