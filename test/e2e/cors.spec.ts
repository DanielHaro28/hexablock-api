import { afterEach, describe, expect, it } from '@jest/globals';
import { ConfigError } from '../../src/common/config/app-config.js';
import { CorsHttpTestApi } from '../support/api/cors-http.test-api.js';
import { UserMother } from '../support/mothers/user.mother.js';

const ALLOWED_ORIGIN = 'https://danielharo28.github.io';

describe('SEC-API-08 · CORS for configured web origins', () => {
  let api: CorsHttpTestApi | undefined;

  afterEach(async () => {
    await api?.close();
    api = undefined;
  });

  it.each(['GET', 'POST', 'PUT'])(
    'should_answer_204_with_cors_headers_when_preflight_requests_%s_from_an_allowed_origin',
    async (method) => {
      // Arrange
      api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
      api.givenOrigin(ALLOWED_ORIGIN).givenNoToken();

      // Act
      await api.whenPreflightIsSent('/__private/me', method, 'Authorization, Content-Type');

      // Assert
      api.thenTheAnswerIs(204);
      api.thenTheAllowedOriginIs(ALLOWED_ORIGIN);
      api.thenTheAllowedMethodsAre(['GET', 'POST', 'PUT'], ['DELETE', 'PATCH']);
      api.thenTheAllowedHeadersInclude('Authorization', 'Content-Type');
      api.thenNoCredentialsAreAllowed();
      api.thenVaryIncludesOrigin();
    },
  );

  it('should_include_cors_headers_when_authenticated_get_comes_from_an_allowed_origin', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
    api.givenOrigin(ALLOWED_ORIGIN).givenValidToken();

    // Act
    await api.whenGetIsSent('/__private/me');

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs(UserMother.caller());
    api.thenTheAllowedOriginIs(ALLOWED_ORIGIN);
    api.thenVaryIncludesOrigin();
    api.thenNoCredentialsAreAllowed();
  });

  it('should_include_cors_headers_when_json_post_comes_from_an_allowed_origin', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
    api.givenOrigin(ALLOWED_ORIGIN).givenNoToken();

    // Act
    await api.whenPostJsonIsSent('/__probe/echo', { name: 'hexablock' });

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs({ name: 'hexablock' });
    api.thenTheAllowedOriginIs(ALLOWED_ORIGIN);
    api.thenVaryIncludesOrigin();
    api.thenNoCredentialsAreAllowed();
  });

  it('should_preserve_401_problem_details_and_cors_headers_when_token_is_invalid_from_an_allowed_origin', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
    api.givenOrigin(ALLOWED_ORIGIN).givenInvalidToken();

    // Act
    await api.whenGetIsSent('/__private/me');

    // Assert
    api.thenTheAnswerIsAProblem(401, 'unauthorized');
    api.thenTheChallengeHeaderIsPresent();
    api.thenTheAllowedOriginIs(ALLOWED_ORIGIN);
    api.thenVaryIncludesOrigin();
  });

  it('should_expose_retry_after_and_cors_headers_when_allowed_origin_is_rate_limited', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN, globalLimit: 2 });
    api.givenHealthChecks(2).givenOrigin(ALLOWED_ORIGIN);

    // Act
    await api.whenGetIsSent('/health');

    // Assert
    api.thenTheAnswerIsAProblem(429, 'too-many-requests');
    api.thenItSaysWhenToRetry();
    api.thenTheAllowedOriginIs(ALLOWED_ORIGIN);
    api.thenTheExposedHeadersInclude('Retry-After');
  });

  it.each([
    'https://evil.example',
    'https://danielharo28.github.io.evil.example',
    'https://evil.danielharo28.github.io',
    'null',
  ])(
    'should_omit_allow_origin_on_preflight_when_origin_is_disallowed_%s',
    async (disallowedOrigin) => {
      // Arrange
      api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
      api.givenOrigin(disallowedOrigin);

      // Act
      await api.whenPreflightIsSent('/__private/me', 'PUT', 'Authorization, Content-Type');

      // Assert
      api.thenNoOriginIsAllowed();
    },
  );

  it.each([
    'https://evil.example',
    'https://danielharo28.github.io.evil.example',
    'https://evil.danielharo28.github.io',
    'null',
  ])(
    'should_omit_allow_origin_on_actual_request_when_origin_is_disallowed_%s',
    async (disallowedOrigin) => {
      // Arrange
      api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
      api.givenOrigin(disallowedOrigin).givenValidToken();

      // Act
      await api.whenGetIsSent('/__private/me');

      // Assert
      api.thenNoOriginIsAllowed();
    },
  );

  it('should_omit_allow_origin_even_for_known_origin_when_cors_allowed_origins_is_unset', async () => {
    // Arrange
    api = await CorsHttpTestApi.start();
    api.givenOrigin(ALLOWED_ORIGIN).givenValidToken();

    // Act
    await api.whenGetIsSent('/__private/me');

    // Assert
    api.thenTheAnswerIs(200);
    api.thenNoOriginIsAllowed();
  });

  it('should_answer_normally_without_allow_origin_when_authenticated_request_has_no_origin', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
    api.givenNoOrigin().givenValidToken();

    // Act
    await api.whenGetIsSent('/__private/me');

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs(UserMother.caller());
    api.thenNoOriginIsAllowed();
  });

  it('should_answer_normally_without_allow_origin_when_health_request_has_no_origin', async () => {
    // Arrange
    api = await CorsHttpTestApi.start({ corsAllowedOrigins: ALLOWED_ORIGIN });
    api.givenNoOrigin();

    // Act
    await api.whenGetIsSent('/health');

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs({ status: 'ok' });
    api.thenNoOriginIsAllowed();
  });

  it('should_reject_startup_with_config_error_when_cors_allowed_origins_is_invalid', async () => {
    // Arrange / Act / Assert
    await expect(CorsHttpTestApi.start({ corsAllowedOrigins: '*' })).rejects.toThrow(ConfigError);
  });
});
