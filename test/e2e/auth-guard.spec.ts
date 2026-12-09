import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { AccountHttpTestApi } from '../support/api/account-http.test-api.js';
import { UserMother } from '../support/mothers/user.mother.js';

describe('SEC-API-02 · routes are protected by default (JWT guard)', () => {
  let api: AccountHttpTestApi;

  beforeAll(async () => {
    api = await AccountHttpTestApi.startWithoutDatabase();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
  });

  describe('a valid token', () => {
    it('should_answer_200_with_the_user_of_the_token_when_the_token_is_valid', async () => {
      // Arrange
      api.givenAValidTokenOf(UserMother.caller());

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheCallerIs(UserMother.caller());
    });

    it('should_accept_the_scheme_in_any_case_when_the_token_is_valid', async () => {
      // Arrange
      api.givenAValidTokenOf(UserMother.caller()).givenTheSchemeInLowerCase();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheAnswerIs(200);
    });

    it('should_ignore_a_user_id_in_the_url_when_the_token_names_another_user (SEC-API-01)', async () => {
      // Arrange
      api.givenAValidTokenOf(UserMother.caller({ userId: 'user-1' }));

      // Act
      await api.whenTheCallerAsksWhoTheyAreNamingInTheQuery('user-2');

      // Assert
      api.thenTheCallerIs(UserMother.caller({ userId: 'user-1' }));
    });
  });

  describe('no token', () => {
    it('should_answer_401_with_www_authenticate_bearer_when_there_is_no_authorization_header', async () => {
      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheAnswerIs(401);
      api.thenItAsksForABearerToken();
      api.thenTheAnswerIsAProblemDetails();
      api.thenTheProblemCodeIs('unauthorized');
    });

    it('should_answer_401_when_the_token_comes_in_the_query_string', async () => {
      // Arrange
      api.givenAValidTokenOf(UserMother.caller());

      // Act
      await api.whenTheCallerSendsTheTokenInTheQuery();

      // Assert
      api.thenTheAnswerIs(401);
    });
  });

  describe('a token that is not valid', () => {
    it('should_answer_401_when_the_token_has_expired', async () => {
      // Arrange
      api.givenAnExpiredToken();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_signature_was_altered', async () => {
      // Arrange: a valid token with the last character of the signature changed
      api.givenATokenWithAnAlteredSignature();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_payload_was_altered_to_become_an_admin', async () => {
      // Arrange
      api.givenATokenAlteredToBecomeAnAdmin();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_token_has_no_signature_and_the_algorithm_is_none', async () => {
      // Arrange
      api.givenAnUnsignedTokenWithTheAlgorithmNone();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_token_was_signed_with_another_secret', async () => {
      // Arrange
      api.givenATokenSignedWithAnotherSecret();

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_scheme_is_not_bearer', async () => {
      // Arrange
      api.givenTheAuthorizationHeader('Basic dXNlcjpwYXNz');

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheTokenIsRejectedWithoutSayingWhy();
    });

    it('should_answer_401_when_the_bearer_token_is_empty', async () => {
      // Arrange
      api.givenTheAuthorizationHeader('Bearer ');

      // Act
      await api.whenTheCallerAsksWhoTheyAre();

      // Assert
      api.thenTheAnswerIs(401);
    });
  });

  describe('public routes', () => {
    it('should_answer_without_a_token_when_the_route_is_health', async () => {
      // Act
      await api.whenTheHealthIsChecked();

      // Assert
      api.thenTheAnswerIs(200);
    });

    it('should_reach_validation_and_not_answer_401_when_the_route_is_register', async () => {
      // Act
      await api.whenSomeoneRegisters({});

      // Assert
      api.thenTheAnswerIs(400);
    });

    it('should_reach_validation_and_not_answer_401_when_the_route_is_login', async () => {
      // Act
      await api.whenSomeoneSignsIn({});

      // Assert
      api.thenTheAnswerIs(400);
    });

    it('should_answer_the_swagger_ui_without_a_token_when_the_route_is_docs', async () => {
      // Act
      await api.whenTheDocsAreOpened();

      // Assert
      api.thenTheAnswerIs(200);
    });
  });
});
