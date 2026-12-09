import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { UseCaseLogHttpTestApi } from '../support/api/use-case-log-http.test-api.js';

const EMAIL = 'nobody@example.com';
const PASSWORD = 'a long passphrase of mine';

describe('D-248 · the log of the use cases (PostgreSQL)', () => {
  let api: UseCaseLogHttpTestApi;

  beforeEach(async () => {
    api = await UseCaseLogHttpTestApi.start();
  });

  afterEach(async () => {
    await api.close();
  });

  it('should_log_the_start_and_the_end_of_the_use_case_when_a_request_reaches_it', async () => {
    // Arrange: the API starts with an empty database

    // Act
    await api.whenTheHealthIsChecked();

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheUseCaseLogged(
      'CheckHealth',
      /^CheckHealth started/,
      /^CheckHealth finished \{"ms":\d+\}$/,
    );
    api.thenItsLinesCarryOneCorrelationId('CheckHealth');
  });

  it('should_log_the_same_id_the_error_answer_shows_when_the_use_case_fails', async () => {
    // Arrange: nobody has an account

    // Act
    await api.whenSomeoneSignsInWith(EMAIL, PASSWORD);

    // Assert
    api.thenTheAnswerIs(401);
    api.thenTheUseCaseLogged(
      'Login',
      /^Login started$/,
      /^Login failed \{"ms":\d+,"error":"InvalidCredentialsError"\}$/,
    );
    api.thenItsLinesCarryTheIdOfTheErrorAnswer('Login');
  });
});

describe('SEC-WEB-06 · the body of /v1/auth/* is never logged (PostgreSQL)', () => {
  it('should_not_log_the_email_or_the_password_when_someone_signs_in', async () => {
    // Arrange
    const api = await UseCaseLogHttpTestApi.start();

    try {
      // Act
      await api.whenSomeoneSignsInWith(EMAIL, PASSWORD);

      // Assert
      api.thenTheLogNeverShows(EMAIL, PASSWORD);
    } finally {
      await api.close();
    }
  });
});
