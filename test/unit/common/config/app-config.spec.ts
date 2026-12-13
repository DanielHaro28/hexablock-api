import { describe, expect, it } from '@jest/globals';
import {
  ConfigError,
  loadConfig,
  MAX_SCORE_CAP,
} from '../../../../src/common/config/app-config.js';
import { DEFAULT_SCORE_CAPS } from '../../../../src/modules/progress/domain/progress-variant-registry.js';

const SECRET = 'a-test-secret-with-more-than-32-bytes-0123456789';

/** A valid environment; each test changes only what it is about. */
const validEnv = (): Record<string, string | undefined> => ({
  NODE_ENV: 'test',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
  JWT_SECRET: SECRET,
  JWT_EXPIRES_IN_SECONDS: '3600',
  PROBLEM_BASE_URI: 'https://hexablock-api.example/problems/',
});

/** Runs `loadConfig` and returns the ConfigError it throws. */
function problemsOf(env: Record<string, string | undefined>): readonly string[] {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  throw new Error('loadConfig did not throw');
}

describe('SEC-API-02 · configuration validated at startup (ARQ-01-API §7)', () => {
  it('should_return_the_typed_configuration_when_the_environment_is_valid', () => {
    // Arrange
    const env = validEnv();

    // Act
    const config = loadConfig(env);

    // Assert
    expect(config).toEqual({
      nodeEnv: 'test',
      port: 4000,
      databaseUrl: 'postgresql://user:pass@localhost:5433/db',
      jwtSecret: SECRET,
      jwtExpiresInSeconds: 3600,
      problemBaseUri: 'https://hexablock-api.example/problems/',
      throttleLimit: 100,
      throttleAuthLimit: 5,
      trustProxyHops: 0,
      metricsBudgetMs: 500,
      corsAllowedOrigins: [],
      scoreCaps: { 'hexa-lines': 1_000_000, 'hexa-merge': 10_000_000, 'hexa-sort': 1_000_000 },
    });
  });

  it('should_read_the_throttling_proxy_and_metrics_settings_when_they_are_set', () => {
    // Arrange
    const env = {
      ...validEnv(),
      THROTTLE_LIMIT: '20',
      THROTTLE_AUTH_LIMIT: '2',
      TRUST_PROXY_HOPS: '1',
      METRICS_BUDGET_MS: '800',
    };

    // Act
    const config = loadConfig(env);

    // Assert
    expect(config.throttleLimit).toBe(20);
    expect(config.throttleAuthLimit).toBe(2);
    expect(config.trustProxyHops).toBe(1);
    expect(config.metricsBudgetMs).toBe(800);
  });

  it.each([
    ['THROTTLE_LIMIT', '0', 'must be an integer from 1 to 10000'],
    ['THROTTLE_AUTH_LIMIT', 'many', 'must be an integer from 1 to 1000'],
    ['TRUST_PROXY_HOPS', '-1', 'must be an integer from 0 to 5'],
    ['METRICS_BUDGET_MS', '0', 'must be an integer from 1 to 60000'],
  ])('should_fail_when_%s_is_%s', (name, value, reason) => {
    // Arrange
    const env = { ...validEnv(), [name]: value };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual([`${name}: ${reason}`]);
  });

  it('should_use_the_defaults_when_optional_variables_are_missing', () => {
    // Arrange
    const env = validEnv();
    delete env.NODE_ENV;
    delete env.PORT;
    delete env.JWT_EXPIRES_IN_SECONDS;

    // Act
    const config = loadConfig(env);

    // Assert
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.jwtExpiresInSeconds).toBe(86_400);
  });

  it.each(['DATABASE_URL', 'JWT_SECRET', 'PROBLEM_BASE_URI'])(
    'should_fail_naming_the_variable_when_%s_is_missing',
    (name) => {
      // Arrange
      const env = validEnv();
      delete env[name];

      // Act
      const problems = problemsOf(env);

      // Assert
      expect(problems).toEqual([`${name}: is required`]);
    },
  );

  it('should_treat_a_blank_variable_as_missing_when_it_has_only_spaces', () => {
    // Arrange
    const env = { ...validEnv(), JWT_SECRET: '   ' };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['JWT_SECRET: is required']);
  });

  it('should_fail_when_the_jwt_secret_has_less_than_32_bytes', () => {
    // Arrange
    const env = { ...validEnv(), JWT_SECRET: 'too-short-secret' };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['JWT_SECRET: must have at least 32 bytes (SEC-API-02)']);
  });

  it('should_never_include_the_secret_value_in_the_error_when_the_secret_is_rejected', () => {
    // Arrange
    const env = { ...validEnv(), JWT_SECRET: 'too-short-secret' };

    // Act
    let message = '';
    try {
      loadConfig(env);
    } catch (error) {
      message = (error as Error).message;
    }

    // Assert
    expect(message).not.toContain('too-short-secret');
  });

  it('should_fail_when_the_token_lifetime_is_longer_than_24_hours', () => {
    // Arrange
    const env = { ...validEnv(), JWT_EXPIRES_IN_SECONDS: '86401' };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['JWT_EXPIRES_IN_SECONDS: must be an integer from 1 to 86400']);
  });

  it.each(['0', '65536', 'abc', '3000.5'])('should_fail_when_the_port_is_%s', (port) => {
    // Arrange
    const env = { ...validEnv(), PORT: port };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['PORT: must be an integer from 1 to 65535']);
  });

  it('should_fail_when_the_database_url_is_not_postgresql', () => {
    // Arrange
    const env = { ...validEnv(), DATABASE_URL: 'mysql://user:pass@localhost/db' };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['DATABASE_URL: must be a postgresql:// URL']);
  });

  it.each([
    'http://hexablock-api.example/problems/',
    'https://hexablock-api.example/problems',
    'x',
  ])('should_fail_when_the_problem_base_uri_is_%s', (uri) => {
    // Arrange
    const env = { ...validEnv(), PROBLEM_BASE_URI: uri };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['PROBLEM_BASE_URI: must look like https://<public host>/problems/']);
  });

  it('should_fail_when_node_env_is_not_a_known_value', () => {
    // Arrange
    const env = { ...validEnv(), NODE_ENV: 'staging' };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toEqual(['NODE_ENV: must be one of development, test, production']);
  });

  it('should_report_every_problem_at_once_when_several_variables_are_invalid', () => {
    // Arrange
    const env = { ...validEnv(), PORT: '0', JWT_SECRET: undefined, DATABASE_URL: undefined };

    // Act
    const problems = problemsOf(env);

    // Assert
    expect(problems).toHaveLength(3);
  });

  describe('RN-COM-108 · score caps', () => {
    it('should_use_the_default_cap_of_each_variant_when_no_score_cap_is_set', () => {
      // Arrange
      const env = validEnv();

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.scoreCaps).toEqual(DEFAULT_SCORE_CAPS);
    });

    it('should_read_the_cap_of_each_variant_when_the_score_caps_are_set', () => {
      // Arrange
      const env = {
        ...validEnv(),
        SCORE_CAP_HEXA_LINES: '5000',
        SCORE_CAP_HEXA_MERGE: '1',
        SCORE_CAP_HEXA_SORT: String(MAX_SCORE_CAP),
      };

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.scoreCaps).toEqual({
        'hexa-lines': 5000,
        'hexa-merge': 1,
        'hexa-sort': MAX_SCORE_CAP,
      });
    });

    it('should_keep_the_default_of_the_other_variants_when_only_one_cap_is_set', () => {
      // Arrange
      const env = { ...validEnv(), SCORE_CAP_HEXA_MERGE: '250000' };

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.scoreCaps).toEqual({ ...DEFAULT_SCORE_CAPS, 'hexa-merge': 250_000 });
    });

    it.each([
      ['SCORE_CAP_HEXA_LINES', '0'],
      ['SCORE_CAP_HEXA_MERGE', '-5'],
      ['SCORE_CAP_HEXA_SORT', '1000.5'],
      ['SCORE_CAP_HEXA_LINES', 'many'],
      ['SCORE_CAP_HEXA_SORT', String(MAX_SCORE_CAP + 1)],
    ])('should_fail_when_%s_is_%s', (name, value) => {
      // Arrange
      const env = { ...validEnv(), [name]: value };

      // Act
      const problems = problemsOf(env);

      // Assert
      expect(problems).toEqual([`${name}: must be an integer from 1 to ${MAX_SCORE_CAP}`]);
    });
  });

  describe('SEC-API-08 · CORS_ALLOWED_ORIGINS', () => {
    it.each([undefined, '', '   '])(
      'should_default_to_empty_list_when_cors_allowed_origins_is_%j',
      (value) => {
        // Arrange
        const env = { ...validEnv() };
        if (value === undefined) delete env.CORS_ALLOWED_ORIGINS;
        else env.CORS_ALLOWED_ORIGINS = value;

        // Act
        const config = loadConfig(env);

        // Assert
        expect(config.corsAllowedOrigins).toEqual([]);
      },
    );

    it('should_accept_single_exact_https_origin_when_configured', () => {
      // Arrange
      const env = { ...validEnv(), CORS_ALLOWED_ORIGINS: 'https://danielharo28.github.io' };

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.corsAllowedOrigins).toEqual(['https://danielharo28.github.io']);
    });

    it('should_trim_and_deduplicate_preserving_order_when_multiple_origins_are_configured', () => {
      // Arrange
      const env = {
        ...validEnv(),
        CORS_ALLOWED_ORIGINS:
          '  https://danielharo28.github.io , https://staging.example.com:8443 , https://danielharo28.github.io  ',
      };

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.corsAllowedOrigins).toEqual([
        'https://danielharo28.github.io',
        'https://staging.example.com:8443',
      ]);
    });

    it.each([
      ['development', 'http://localhost:8080'],
      ['development', 'http://127.0.0.1:8080'],
      ['test', 'http://localhost:8080'],
      ['test', 'http://127.0.0.1:8080'],
    ])('should_accept_loopback_http_origin_in_%s_when_%s_is_configured', (nodeEnv, origin) => {
      // Arrange
      const env = { ...validEnv(), NODE_ENV: nodeEnv, CORS_ALLOWED_ORIGINS: origin };

      // Act
      const config = loadConfig(env);

      // Assert
      expect(config.corsAllowedOrigins).toEqual([origin]);
    });

    it.each(['http://localhost:8080', 'http://127.0.0.1:8080'])(
      'should_reject_loopback_http_origin_in_production_when_%s_is_configured',
      (origin) => {
        // Arrange
        const env = { ...validEnv(), NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: origin };

        // Act
        const problems = problemsOf(env);

        // Assert
        expect(problems).toHaveLength(1);
        expect(problems[0]).toMatch(/^CORS_ALLOWED_ORIGINS:/);
        expect(problems[0]).not.toContain(origin);
      },
    );

    it.each([
      '*',
      'https://*.github.io',
      'null',
      'https://danielharo28.github.io/hexablock-app/',
      'https://danielharo28.github.io/',
      'https://danielharo28.github.io?a=1',
      'https://user:pass@danielharo28.github.io',
      'http://danielharo28.github.io',
      'http://localhost',
      'https://danielharo28.github.io,',
      'not-a-url',
    ])(
      'should_reject_invalid_origin_without_echoing_it_when_cors_allowed_origins_is_%s',
      (invalid) => {
        // Arrange
        const env = { ...validEnv(), CORS_ALLOWED_ORIGINS: invalid };

        // Act
        const problems = problemsOf(env);

        // Assert
        expect(problems).toHaveLength(1);
        expect(problems[0]).toMatch(/^CORS_ALLOWED_ORIGINS:/);
        expect(problems[0]).not.toContain(invalid);
      },
    );
  });
});
