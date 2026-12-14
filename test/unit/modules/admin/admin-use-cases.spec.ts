import { beforeEach, describe, expect, it } from '@jest/globals';
import { NotFoundError } from '../../../../src/common/domain/domain-error.js';
import { AdminTestApi } from '../../../support/api/admin.test-api.js';

describe('Admin use cases', () => {
  let api: AdminTestApi;

  beforeEach(() => {
    api = new AdminTestApi();
  });

  it('should_return_overview_totals_when_requested', async () => {
    // Arrange
    api.givenOverview({
      totalUsers: 12,
      totalLevels: 30,
      totalSpends: 45,
      totalBestAttempts: 120,
    });

    // Act
    const result = await api.whenGettingOverview();

    // Assert
    expect(result).toEqual({
      totalUsers: 12,
      totalLevels: 30,
      totalSpends: 45,
      totalBestAttempts: 120,
    });
  });

  it('should_return_filtered_recent_logs_when_queried', async () => {
    // Arrange
    api.givenLogs([
      {
        level: 'log',
        source: 'Access',
        message: 'GET /health 200 2ms',
        correlationId: 'cid-1',
      },
      {
        level: 'error',
        source: 'ExceptionFilter',
        message: 'Unexpected error',
        correlationId: 'cid-2',
      },
    ]);

    // Act
    const result = await api.whenGettingLogs({ level: 'error', limit: 10 });

    // Assert
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.correlationId).toBe('cid-2');
    expect(result.totalBuffered).toBe(2);
  });

  describe('SEC-API-03 · SearchAdminUsers and GetAdminUserProgress redact raw email', () => {
    it('should_return_only_masked_email_when_searching_by_email_or_display_name', async () => {
      // Arrange
      api.givenUsers([
        {
          id: '11111111-1111-4111-8111-111111111111',
          displayName: 'AliceHex',
          email: 'alice.player@example.com',
          role: 'USER',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          displayName: 'BobHex',
          email: 'bob@example.com',
          role: 'ADMIN',
          createdAt: '2026-12-02T10:00:00.000Z',
        },
      ]);

      // Act
      const page = await api.whenSearchingUsers({ q: 'alice.player@example.com', limit: 10 });

      // Assert
      expect(page.total).toBe(1);
      expect(page.items[0]).toEqual({
        id: '11111111-1111-4111-8111-111111111111',
        displayName: 'AliceHex',
        emailMasked: 'a***@example.com',
        role: 'USER',
        createdAt: '2026-12-01T10:00:00.000Z',
      });
      expect(JSON.stringify(page)).not.toContain('alice.player@example.com');
    });

    it('should_return_user_progress_with_masked_email_when_user_exists', async () => {
      // Arrange
      const userId = '11111111-1111-4111-8111-111111111111';
      api
        .givenUsers([
          {
            id: userId,
            displayName: 'AliceHex',
            email: 'alice@example.com',
            role: 'USER',
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        ])
        .givenUserProgress(userId, {
          progress: [
            {
              gameId: 'hexa-fit',
              updatedAt: '2026-12-05T12:00:00.000Z',
              sections: { hex: { kind: 'levels', levels: {} } },
            },
          ],
          bestAttemptsCount: 4,
          spendsCount: 2,
        });

      // Act
      const result = await api.whenGettingUserProgress(userId);

      // Assert
      expect(result.user.emailMasked).toBe('a***@example.com');
      expect(result.progress).toHaveLength(1);
      expect(result.bestAttemptsCount).toBe(4);
      expect(result.spendsCount).toBe(2);
    });

    it('should_throw_not_found_when_user_does_not_exist', async () => {
      // Act
      const call = api.whenGettingUserProgress('99999999-9999-4999-8999-999999999999');

      // Assert
      await expect(call).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  it('should_list_filtered_spends_when_kind_is_given', async () => {
    // Arrange
    api.givenSpends([
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: '11111111-1111-4111-8111-111111111111',
        displayName: 'AliceHex',
        kind: 'power',
        item: 'hint',
        jars: 20,
        units: 1,
        createdAt: '2026-12-05T12:00:00.000Z',
      },
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        userId: '11111111-1111-4111-8111-111111111111',
        displayName: 'AliceHex',
        kind: 'purchase',
        item: 'bee-gold',
        jars: 50,
        units: 1,
        createdAt: '2026-12-06T12:00:00.000Z',
      },
    ]);

    // Act
    const spends = await api.whenListingSpends({ kind: 'power', limit: 10, offset: 0 });

    // Assert
    expect(spends.total).toBe(1);
    expect(spends.items[0]?.item).toBe('hint');
  });

  it('should_paginate_levels_when_limit_and_offset_are_given', async () => {
    // Arrange
    api.givenLevels([
      {
        id: 'fit-hex-001',
        gameId: 'hexa-fit',
        topology: 'hex',
        order: 1,
        version: 1,
        publishedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'fit-hex-002',
        gameId: 'hexa-fit',
        topology: 'hex',
        order: 2,
        version: 1,
        publishedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'fit-hex-003',
        gameId: 'hexa-fit',
        topology: 'hex',
        order: 3,
        version: 1,
        publishedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    // Act
    const page = await api.whenListingLevels({ gameId: 'hexa-fit', limit: 1, offset: 1 });

    // Assert
    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe('fit-hex-002');
  });

  it('should_list_leaderboard_entries_when_game_and_topology_are_given', async () => {
    // Arrange
    api.givenLeaderboard([
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        userId: '11111111-1111-4111-8111-111111111111',
        displayName: 'AliceHex',
        gameId: 'hexa-fit',
        topology: 'hex',
        levelId: 'fit-hex-001',
        rankedStars: 3,
        rankedTimeMs: 12000,
        rankedMoves: 5,
        rankedScore: null,
        rankedAchievedAt: '2026-12-05T12:00:00.000Z',
      },
    ]);

    // Act
    const leaderboard = await api.whenListingLeaderboard({
      gameId: 'hexa-fit',
      topology: 'hex',
      limit: 10,
      offset: 0,
    });

    // Assert
    expect(leaderboard.items).toHaveLength(1);
    expect(leaderboard.items[0]?.levelId).toBe('fit-hex-001');
  });
});
