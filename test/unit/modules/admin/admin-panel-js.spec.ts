import vm from 'node:vm';
import { describe, expect, it } from '@jest/globals';
import { ADMIN_PANEL_JS } from '../../../../src/modules/admin/presentation/panel/admin-panel.js.js';

interface FakeNode {
  id: string;
  textContent: string;
  value: string;
  disabled: boolean;
  className: string;
  dataset: Record<string, string>;
  firstChild: FakeNode | null;
  children: FakeNode[];
  listeners: Record<string, Array<(event?: unknown) => unknown>>;
  classList: {
    contains: (cls: string) => boolean;
    toggle: (cls: string, force?: boolean) => void;
  };
  addEventListener: (type: string, cb: (event?: unknown) => unknown) => void;
  append: (...nodes: FakeNode[]) => void;
  appendChild: (child: FakeNode) => FakeNode;
  removeChild: (child: FakeNode) => void;
}

function createFakeNode(id = ''): FakeNode {
  const classes = new Set<string>(
    id === 'dashboard-view' ||
      id === 'session-controls' ||
      id === 'login-error' ||
      id === 'panel-error' ||
      id === 'user-progress-card'
      ? ['hidden']
      : [],
  );
  const node: FakeNode = {
    id,
    textContent: '',
    value: '',
    disabled: false,
    className: '',
    dataset: {},
    get firstChild() {
      return this.children[0] ?? null;
    },
    children: [],
    listeners: {},
    classList: {
      contains: (cls: string) => classes.has(cls),
      toggle: (cls: string, force?: boolean) => {
        if (force === undefined) {
          if (classes.has(cls)) classes.delete(cls);
          else classes.add(cls);
        } else if (force) {
          classes.add(cls);
        } else {
          classes.delete(cls);
        }
      },
    },
    addEventListener(type, cb) {
      this.listeners[type] ??= [];
      this.listeners[type].push(cb);
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
    },
  };
  return node;
}

describe('Admin panel client script (session isolation)', () => {
  it('should_clear_previous_data_and_keep_panel_hidden_when_next_user_overview_returns_500', async () => {
    // Arrange
    const ids = [
      'login-view',
      'dashboard-view',
      'session-controls',
      'session-label',
      'login-form',
      'login-email',
      'login-password',
      'login-error',
      'logout-btn',
      'panel-error',
      'stat-users',
      'stat-levels',
      'stat-spends',
      'stat-attempts',
      'logs-level',
      'logs-cid',
      'logs-q',
      'logs-meta',
      'logs-body',
      'logs-refresh',
      'logs-toggle-auto',
      'users-q',
      'users-search',
      'users-body',
      'users-pager',
      'user-progress-card',
      'user-progress-title',
      'user-progress-meta',
      'user-progress-json',
      'spends-kind',
      'spends-user-id',
      'spends-refresh',
      'spends-body',
      'spends-pager',
      'levels-game',
      'levels-topology',
      'levels-refresh',
      'levels-body',
      'levels-pager',
      'lb-game',
      'lb-topology',
      'lb-level',
      'lb-refresh',
      'lb-body',
      'lb-pager',
    ];
    const nodes = new Map(ids.map((id) => [id, createFakeNode(id)]));
    const storage = new Map<string, string>();
    let loginCall = 0;
    let overviewCall = 0;

    const fakeFetch = async (url: string) => {
      if (url === '/v1/auth/login') {
        loginCall += 1;
        return { ok: true, status: 200, json: async () => ({ accessToken: `tok-${loginCall}` }) };
      }
      if (url === '/v1/admin/overview') {
        overviewCall += 1;
        if (overviewCall === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              totalUsers: 12,
              totalLevels: 34,
              totalSpends: 5,
              totalBestAttempts: 9,
            }),
          };
        }
        return { ok: false, status: 500, json: async () => ({}) };
      }
      if (url.startsWith('/v1/admin/logs')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                timestamp: '2026-12-13T00:00:00Z',
                level: 'log',
                source: 'HTTP',
                correlationId: 'cid-1',
                message: 'Sensitive admin log',
              },
            ],
            totalBuffered: 1,
            capacity: 200,
          }),
        };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const context = vm.createContext({
      document: {
        getElementById: (id: string) => nodes.get(id) ?? createFakeNode(id),
        querySelectorAll: () => [],
        createElement: () => createFakeNode(),
      },
      window: {
        setInterval: () => 1,
        clearInterval: () => {},
      },
      sessionStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k),
      },
      URLSearchParams,
      AbortController,
      fetch: fakeFetch,
    });
    vm.runInContext(ADMIN_PANEL_JS, context);

    // Act: 1) ADMIN logs in
    nodes.get('login-email')!.value = 'admin@example.com';
    nodes.get('login-password')!.value = 'secret';
    for (const cb of nodes.get('login-form')!.listeners.submit ?? []) {
      await cb({ preventDefault: () => {} });
    }
    expect(nodes.get('dashboard-view')!.classList.contains('hidden')).toBe(false);
    expect(nodes.get('stat-users')!.textContent).toBe('12');
    expect(nodes.get('logs-body')!.children).toHaveLength(1);

    // 2) ADMIN signs out
    for (const cb of nodes.get('logout-btn')!.listeners.click ?? []) {
      await cb();
    }
    expect(nodes.get('stat-users')!.textContent).toBe('-');
    expect(nodes.get('logs-body')!.children).toHaveLength(0);

    // 3) Another user logs in and /overview returns 500
    nodes.get('login-email')!.value = 'other@example.com';
    nodes.get('login-password')!.value = 'secret';
    for (const cb of nodes.get('login-form')!.listeners.submit ?? []) {
      await cb({ preventDefault: () => {} });
    }

    // Assert
    expect(nodes.get('dashboard-view')!.classList.contains('hidden')).toBe(true);
    expect(nodes.get('login-view')!.classList.contains('hidden')).toBe(false);
    expect(nodes.get('stat-users')!.textContent).toBe('-');
    expect(nodes.get('logs-body')!.children).toHaveLength(0);
    expect(nodes.get('login-error')!.textContent).toContain('500');
  });
});
