import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { AccountHttpTestApi } from '../support/api/account-http.test-api.js';
import { UserMother } from '../support/mothers/user.mother.js';

describe('SEC-API-05 · routes for administrators', () => {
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

  it('should_answer_200_when_the_token_has_the_admin_role', async () => {
    // Arrange
    api.givenAValidTokenOf(UserMother.caller({ role: 'ADMIN' }));

    // Act
    await api.whenTheCallerOpensTheAdminRoute();

    // Assert
    api.thenTheAnswerIs(200);
  });

  it('should_answer_403_when_the_token_has_the_user_role', async () => {
    // Arrange
    api.givenAValidTokenOf(UserMother.caller({ role: 'USER' }));

    // Act
    await api.whenTheCallerOpensTheAdminRoute();

    // Assert
    api.thenTheAnswerIs(403);
    api.thenTheProblemCodeIs('forbidden');
    api.thenTheAnswerIsAProblemDetails();
  });

  it('should_answer_401_and_not_403_when_there_is_no_token', async () => {
    // Act
    await api.whenTheCallerOpensTheAdminRoute();

    // Assert
    api.thenTheAnswerIs(401);
  });

  it('should_not_say_which_role_is_needed_when_the_answer_is_403', async () => {
    // Arrange
    api.givenAValidTokenOf(UserMother.caller({ role: 'USER' }));

    // Act
    await api.whenTheCallerOpensTheAdminRoute();

    // Assert
    api.thenTheAnswerDoesNotShow('ADMIN');
  });

  it('should_let_every_authenticated_role_reach_a_route_without_roles_when_the_route_is_private', async () => {
    // Arrange
    api.givenAValidTokenOf(UserMother.caller({ role: 'USER' }));

    // Act
    await api.whenTheCallerAsksWhoTheyAre();

    // Assert
    api.thenTheAnswerIs(200);
  });
});
