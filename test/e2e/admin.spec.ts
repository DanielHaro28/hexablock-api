import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { AdminHttpTestApi } from '../support/api/admin-http.test-api.js';

const ADMIN_ROUTES = [
  ['/v1/admin/overview', '/v1/admin/overview'],
  ['/v1/admin/logs', '/v1/admin/logs'],
  ['/v1/admin/users', '/v1/admin/users'],
  [
    '/v1/admin/users/11111111-1111-4111-8111-111111111111/progress',
    '/v1/admin/users/{userId}/progress',
  ],
  ['/v1/admin/spends', '/v1/admin/spends'],
  ['/v1/admin/levels', '/v1/admin/levels'],
  ['/v1/admin/leaderboard', '/v1/admin/leaderboard'],
] as const;

describe('Admin panel & read-only API (issue #125)', () => {
  let api: AdminHttpTestApi;

  beforeAll(async () => {
    api = await AdminHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
  });

  describe('SEC-API-05 · Admin panel authorization', () => {
    it.each(ADMIN_ROUTES)(
      'should_return_401_when_unauthenticated_on_%s',
      async (path, contractPath) => {
        // Act
        await api.whenCallingAdminApi(path, contractPath, 'anonymous');

        // Assert
        api.thenTheAnswerIs(401);
        api.thenTheAnswerMeetsTheContract();
      },
    );

    it.each(ADMIN_ROUTES)(
      'should_return_401_when_token_is_invalid_on_%s',
      async (path, contractPath) => {
        // Act
        await api.whenCallingAdminApi(path, contractPath, 'invalid-token');

        // Assert
        api.thenTheAnswerIs(401);
        api.thenTheAnswerMeetsTheContract();
      },
    );

    it.each(ADMIN_ROUTES)(
      'should_return_403_when_caller_is_player_on_%s',
      async (path, contractPath) => {
        // Arrange
        api.givenAPlayerUser();

        // Act
        await api.whenCallingAdminApi(path, contractPath, 'player');

        // Assert
        api.thenTheProblemIs(403, 'forbidden');
        api.thenTheAnswerMeetsTheContract();
      },
    );

    it('should_return_overview_totals_when_caller_is_admin', async () => {
      // Arrange
      api.givenAnAdminUser().givenAPlayerUser().givenSampleGameData();

      // Act
      await api.whenCallingAdminApi('/v1/admin/overview', '/v1/admin/overview', 'admin');

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      expect(api.thenTheBody<{ totalUsers: number; totalLevels: number }>()).toMatchObject({
        totalUsers: 1,
        totalLevels: 1,
      });
    });

    it.each([
      ['/v1/admin/spends?limit=10&offset=0', '/v1/admin/spends'],
      ['/v1/admin/spends?kind=purchase&limit=10&offset=0', '/v1/admin/spends'],
      ['/v1/admin/spends?kind=power&limit=10&offset=0', '/v1/admin/spends'],
      ['/v1/admin/levels?limit=10&offset=0', '/v1/admin/levels'],
      ['/v1/admin/leaderboard?limit=10&offset=0', '/v1/admin/leaderboard'],
    ] as const)(
      'should_return_paginated_table_when_caller_is_admin_on_%s',
      async (path, contractPath) => {
        // Arrange
        api.givenAnAdminUser().givenAPlayerUser().givenSampleGameData();

        // Act
        await api.whenCallingAdminApi(path, contractPath, 'admin');

        // Assert
        api.thenTheAnswerIs(200);
        api.thenTheAnswerMeetsTheContract();
      },
    );

    it('should_order_hexa_lines_by_score_desc_rather_than_chronology_when_two_players_exist', async () => {
      // Arrange
      api
        .givenAnAdminUser()
        .givenAPlayerUser()
        .givenASecondPlayerUser()
        .givenTwoPlayersInLeaderboard();

      // Act
      await api.whenCallingAdminApi(
        '/v1/admin/leaderboard?gameId=hexa-lines&topology=hex&limit=10&offset=0',
        '/v1/admin/leaderboard',
        'admin',
      );

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      const body = api.thenTheBody<{
        items: Array<{ displayName: string; rankedScore: number | null }>;
      }>();
      expect(body.items.map((item) => [item.displayName, item.rankedScore])).toEqual([
        ['PlayerPanel', 500],
        ['PlayerTwo', 100],
      ]);
    });

    it('should_filter_purchase_and_power_spends_with_inventory_and_direct_pay_when_caller_is_admin', async () => {
      // Arrange
      api.givenAnAdminUser().givenAPlayerUser().givenSampleGameData();

      // Act & Assert: purchase
      await api.whenCallingAdminApi(
        '/v1/admin/spends?kind=purchase&limit=10&offset=0',
        '/v1/admin/spends',
        'admin',
      );
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      const purchases = api.thenTheBody<{
        items: Array<{ kind: string; item: string; jars: number; units: number }>;
      }>();
      expect(purchases.items).toHaveLength(1);
      expect(purchases.items[0]).toMatchObject({
        kind: 'purchase',
        item: 'avatar_fox',
        jars: 50,
        units: 1,
      });

      // Act & Assert: power (both inventory units: -1, jars: 0 and direct pay jars: 20, units: 0)
      await api.whenCallingAdminApi(
        '/v1/admin/spends?kind=power&limit=10&offset=0',
        '/v1/admin/spends',
        'admin',
      );
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      const powers = api.thenTheBody<{
        items: Array<{ kind: string; item: string; jars: number; units: number }>;
      }>();
      expect(powers.items).toHaveLength(2);
      expect(powers.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'power', item: 'bomb', jars: 0, units: -1 }),
          expect.objectContaining({ kind: 'power', item: 'hint', jars: 20, units: 0 }),
        ]),
      );
    });

    it('should_break_hexa_lines_score_ties_by_earlier_achieved_at_when_scores_match', async () => {
      // Arrange
      api
        .givenAnAdminUser()
        .givenAPlayerUser()
        .givenASecondPlayerUser()
        .givenTiedPlayersInHexaLines();

      // Act
      await api.whenCallingAdminApi(
        '/v1/admin/leaderboard?gameId=hexa-lines&topology=hex&limit=10&offset=0',
        '/v1/admin/leaderboard',
        'admin',
      );

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      const body = api.thenTheBody<{
        items: Array<{ displayName: string; rankedScore: number | null }>;
      }>();
      expect(body.items.map((item) => [item.displayName, item.rankedScore])).toEqual([
        ['PlayerTwo', 500],
        ['PlayerPanel', 500],
      ]);
    });

    it('should_aggregate_and_order_hexa_fit_global_leaderboard_when_level_id_is_omitted', async () => {
      // Arrange
      api
        .givenAnAdminUser()
        .givenAPlayerUser()
        .givenASecondPlayerUser()
        .givenTwoPlayersInLeaderboard();

      // Act
      await api.whenCallingAdminApi(
        '/v1/admin/leaderboard?gameId=hexa-fit&topology=hex&limit=10&offset=0',
        '/v1/admin/leaderboard',
        'admin',
      );

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      const body = api.thenTheBody<{
        items: Array<{ displayName: string; rankedStars: number | null }>;
      }>();
      expect(body.items.map((item) => [item.displayName, item.rankedStars])).toEqual([
        ['PlayerTwo', 3],
        ['PlayerPanel', 2],
      ]);
    });
  });

  describe('SEC-API-03 · Admin read-only data redaction', () => {
    it('should_redact_raw_email_and_secrets_when_searching_users', async () => {
      // Arrange
      api.givenAnAdminUser().givenAPlayerUser().givenSampleGameData();

      // Act
      await api.whenCallingAdminApi('/v1/admin/users?q=PlayerPanel', '/v1/admin/users', 'admin');

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      api.thenTheBodyHasNoSecrets();
    });

    it('should_redact_raw_email_and_secrets_when_reading_user_progress', async () => {
      // Arrange
      api.givenAnAdminUser().givenAPlayerUser().givenSampleGameData();

      // Act
      await api.whenSearchingPlayerProgressAsAdmin();

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      api.thenTheBodyHasNoSecrets();
    });

    it('should_return_404_when_requested_user_progress_does_not_exist', async () => {
      // Arrange
      api.givenAnAdminUser();

      // Act
      await api.whenCallingAdminApi(
        '/v1/admin/users/99999999-9999-4999-8999-999999999999/progress',
        '/v1/admin/users/{userId}/progress',
        'admin',
      );

      // Assert
      api.thenTheProblemIs(404, 'not-found');
      api.thenTheAnswerMeetsTheContract();
    });
  });

  describe('SEC-WEB-06 · Admin recent logs viewer', () => {
    it('should_include_correlation_id_and_redact_secrets_when_reading_logs', async () => {
      // Arrange
      api.givenAnAdminUser().givenAPlayerUser();
      await api.whenCallingAdminApi(
        '/v1/admin/users/99999999-9999-4999-8999-999999999999/progress',
        '/v1/admin/users/{userId}/progress',
        'admin',
      );
      api.thenTheProblemIs(404, 'not-found');
      const { instance } = api.thenTheBody<{ instance: string }>();
      const correlationId = instance.replace(/^urn:uuid:/, '');

      // Act
      await api.whenCallingAdminApi(
        `/v1/admin/logs?correlationId=${encodeURIComponent(correlationId)}&limit=50`,
        '/v1/admin/logs',
        'admin',
      );

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerMeetsTheContract();
      api.thenTheBodyHasNoSecrets();
      const body = api.thenTheBody<{ items: Array<{ correlationId: string | null }> }>();
      expect(body.items.some((entry) => entry.correlationId === correlationId)).toBe(true);
    });
  });

  describe('Static /admin web panel and CSP', () => {
    it('should_serve_html_with_strict_csp_and_no_store_when_opening_admin_panel', async () => {
      // Act
      await api.whenOpeningStaticPanel('/admin');

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheHeaderIncludes('content-security-policy', "script-src 'self'");
      api.thenTheHeaderIncludes('cache-control', 'no-store');
      api.thenTheTextBodyContains('Honeycomb Buzzle Admin');
    });

    it('should_serve_css_when_requested_from_admin_panel', async () => {
      // Act
      await api.whenOpeningStaticPanel('/admin/styles.css');

      // Assert
      api.thenTheAnswerIs(200);
    });

    it('should_serve_js_when_requested_from_admin_panel', async () => {
      // Act
      await api.whenOpeningStaticPanel('/admin/app.js');

      // Assert
      api.thenTheAnswerIs(200);
    });
  });
});
