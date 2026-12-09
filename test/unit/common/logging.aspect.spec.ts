import { describe, it } from '@jest/globals';
import { UnauthorizedError } from '../../../src/common/domain/domain-error.js';
import { AspectsTestApi } from '../../support/api/aspects.test-api.js';

describe('D-42 · LoggingAspect', () => {
  it('should_log_the_start_and_the_end_with_its_duration_when_the_use_case_answers', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenTheUseCaseTakes(12);

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenItAnswersWhatTheUseCaseAnswered();
    aspects.thenTheLogIs(
      { level: 'debug', message: 'Login started' },
      { level: 'info', message: 'Login finished' },
    );
    aspects.thenALineSays('info', 'Login finished', { ms: 12 });
  });

  it('should_log_the_failure_with_the_name_of_the_error_and_throw_it_again_when_the_use_case_fails', async () => {
    // Arrange
    const error = new UnauthorizedError();
    const aspects = new AspectsTestApi().givenTheUseCaseTakes(3).givenTheUseCaseFailsWith(error);

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenTheSameErrorReachesTheCaller(error);
    aspects.thenALineSays('warn', 'Login failed', { ms: 3, error: 'UnauthorizedError' });
  });

  it('should_not_log_the_message_of_the_error_when_the_use_case_fails', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenTheUseCaseFailsWith(
      new Error(`no user ${AspectsTestApi.email}`),
    );

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenTheLogNeverShows('no user');
  });
});

describe('SEC-WEB-06', () => {
  it('should_hide_the_password_the_email_and_the_token_when_the_use_case_is_logged', async () => {
    // Arrange
    const aspects = new AspectsTestApi();

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenALineSays('debug', 'Login started', {
      input: { email: '***', password: '***' },
    });
    aspects.thenTheLogNeverShows(
      AspectsTestApi.email,
      AspectsTestApi.password,
      AspectsTestApi.token,
    );
  });

  it('should_log_no_input_at_all_when_the_use_case_serves_an_auth_route', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenItsInputIsNeverLogged();

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenTheStartLineHasNoData();
  });
});
