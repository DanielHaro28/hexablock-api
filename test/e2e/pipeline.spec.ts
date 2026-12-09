import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { PlatformHttpTestApi } from '../support/api/platform-http.test-api.js';

let api: PlatformHttpTestApi;

beforeEach(async () => {
  api = await PlatformHttpTestApi.start();
});

afterEach(async () => {
  await api.close();
});

describe('SEC-API-08 · errors are Problem Details without internals (D-51)', () => {
  it('should_not_include_stack_when_internal_error_occurs', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/boom');

    // Assert
    api.thenTheAnswerIsAProblem(500, 'internal-error');
    api.thenTheBodyNeverShows('stack', 'hunter2', 'relation', 'users');
  });

  it('should_answer_with_a_correlation_id_in_instance_when_an_error_occurs', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/boom');

    // Assert
    api.thenTheInstanceIsACorrelationId();
  });

  it('should_use_a_different_instance_for_each_request_when_the_same_error_repeats', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalledTwice('/__probe/boom');

    // Assert
    api.thenEachAnswerHasItsOwnInstance();
  });

  it('should_ignore_a_request_id_sent_by_the_client_when_building_the_instance', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/boom', { 'X-Request-Id': 'client-chosen-id' });

    // Assert
    api.thenTheBodyNeverShows('client-chosen-id');
  });

  it('should_answer_401_with_a_bearer_challenge_when_no_token_is_valid', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/unauthorized');

    // Assert
    api.thenTheAnswerIsAProblem(401, 'unauthorized');
    api.thenTheChallengeIs('Bearer');
  });

  it('should_say_invalid_token_without_description_when_a_token_was_sent_but_is_not_valid', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/invalid-token');

    // Assert
    api.thenTheAnswerIsAProblem(401, 'unauthorized');
    api.thenTheChallengeIs('Bearer error="invalid_token"');
  });

  it('should_answer_401_with_a_bearer_challenge_when_the_credentials_are_wrong', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/invalid-credentials');

    // Assert
    api.thenTheAnswerIsAProblem(401, 'invalid-credentials');
    api.thenTheChallengeIs('Bearer');
  });

  it.each([
    ['/__probe/forbidden', 403, 'forbidden'],
    ['/__probe/not-found', 404, 'not-found'],
    ['/__probe/conflict', 409, 'email-taken'],
    ['/__probe/implausible', 400, 'implausible-result'],
  ])(
    'should_answer_%s_with_the_problem_%i_%s_when_the_use_case_throws',
    async (path, status, code) => {
      // Arrange / Act
      await api.whenTheRouteIsCalled(path);

      // Assert
      api.thenTheAnswerIsAProblem(status, code);
    },
  );

  it('should_name_the_failed_rule_when_a_level_is_invalid', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/invalid-level');

    // Assert
    api.thenTheAnswerIsAProblem(400, 'invalid-level');
    api.thenTheErrorsAre([{ pointer: '/variant/solution', code: 'rn-hf-12-d' }]);
  });

  it('should_build_type_from_the_public_base_uri_when_an_error_occurs', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/__probe/not-found');

    // Assert
    api.thenTheTypeIs('https://hexablock-api.example/problems/not-found');
  });
});

describe('SEC-WEB-07 · the filter catches what the framework throws', () => {
  it('should_answer_not_found_without_the_framework_text_when_the_route_does_not_exist', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/nowhere');

    // Assert
    api.thenTheAnswerIsAProblem(404, 'not-found');
    api.thenTheBodyNeverShows('Cannot GET');
  });

  it('should_answer_400_without_the_text_of_the_parser_when_the_json_is_malformed', async () => {
    // Arrange / Act
    await api.whenTheProbeReceivesTheJsonText('{"name": ');

    // Assert
    api.thenTheAnswerIsAProblem(400, 'validation-failed');
    api.thenTheErrorsAre([{ pointer: '', code: 'invalid-request' }]);
    api.thenTheBodyNeverShows(/Unexpected|JSON|position/);
  });
});

describe('SEC-API-04 · the body is limited to 100 KB', () => {
  it('should_answer_413_when_the_body_is_larger_than_100_kb', async () => {
    // Arrange
    const body = JSON.stringify({ name: 'x'.repeat(101 * 1024) });

    // Act
    await api.whenTheProbeReceivesTheJsonText(body);

    // Assert
    api.thenTheAnswerIsAProblem(413, 'payload-too-large');
  });
});

describe('SEC-API-03 · validation rejects unknown fields and never echoes values', () => {
  it('should_answer_200_when_the_body_is_valid', async () => {
    // Arrange / Act
    await api.whenTheProbeReceives({ name: 'Ana' });

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs({ name: 'Ana' });
  });

  it('should_answer_400_naming_the_field_when_the_body_contains_role', async () => {
    // Arrange / Act
    await api.whenTheProbeReceives({ name: 'Ana', role: 'admin' });

    // Assert
    api.thenTheAnswerIsAProblem(400, 'validation-failed');
    api.thenTheErrorsAre([{ pointer: '/role', code: 'not-allowed' }]);
    api.thenTheBodyNeverShows('admin');
  });

  it('should_report_every_failed_field_with_its_rule_when_several_are_wrong', async () => {
    // Arrange / Act
    await api.whenTheProbeReceives({ name: 'ab', count: -1 });

    // Assert
    api.thenTheAnswerIsAProblem(400, 'validation-failed');
    api.thenTheErrorsInclude(
      { pointer: '/name', code: 'too-short' },
      { pointer: '/count', code: 'too-small' },
    );
  });

  it('should_not_repeat_the_submitted_value_when_a_field_is_invalid', async () => {
    // Arrange
    const secret = 'ab';

    // Act
    await api.whenTheProbeReceives({ name: secret });

    // Assert
    api.thenTheBodyNeverShows(`"${secret}"`);
  });
});

describe('SEC-API-08 · security headers', () => {
  it('should_send_the_helmet_headers_and_hide_the_framework_when_any_route_answers', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/health');

    // Assert
    api.thenTheSecurityHeadersAreSent();
  });

  it('should_not_allow_cross_origin_requests_when_a_browser_origin_is_sent', async () => {
    // Arrange / Act
    await api.whenTheRouteIsCalled('/health', { Origin: 'https://evil.example' });

    // Assert
    api.thenNoOtherOriginIsAllowed();
  });
});
