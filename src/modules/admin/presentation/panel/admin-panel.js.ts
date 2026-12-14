export const ADMIN_PANEL_JS = `(() => {
  'use strict';

  const TOKEN_KEY = 'hexablock_admin_token';
  const PAGE_SIZE = 20;

  const state = {
    token: sessionStorage.getItem(TOKEN_KEY) || '',
    activeTab: 'logs',
    autoRefresh: true,
    timerId: null,
    sessionSeq: 0,
    abortController: null,
    offsets: { users: 0, spends: 0, levels: 0, leaderboard: 0 },
  };

  const el = (id) => document.getElementById(id);

  function show(node, visible) {
    node.classList.toggle('hidden', !visible);
  }

  function setError(target, msg) {
    target.textContent = msg || '';
    show(target, Boolean(msg));
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function cell(text, className) {
    const td = document.createElement('td');
    td.textContent = text === null || text === undefined ? '-' : String(text);
    if (className) td.className = className;
    return td;
  }

  async function apiFetch(path, seq = state.sessionSeq) {
    const res = await fetch(path, {
      headers: { Authorization: 'Bearer ' + state.token },
      signal: state.abortController ? state.abortController.signal : undefined,
    });
    if (seq !== state.sessionSeq) {
      throw new Error('StaleSession');
    }
    if (res.status === 401 || res.status === 403) {
      signOut('Session expired or insufficient ADMIN permissions.');
      throw new Error('Unauthorized');
    }
    if (!res.ok) {
      throw new Error('Request failed with status ' + res.status);
    }
    const data = await res.json();
    if (seq !== state.sessionSeq) {
      throw new Error('StaleSession');
    }
    return data;
  }

  function buildQuery(params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && v !== null) qs.set(k, String(v));
    });
    const str = qs.toString();
    return str ? '?' + str : '';
  }

  function renderPager(containerId, total, offset, onPage) {
    const container = el(containerId);
    clearChildren(container);
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'btn btn-secondary';
    prev.textContent = 'Previous';
    prev.disabled = offset <= 0;
    prev.addEventListener('click', () => onPage(Math.max(0, offset - PAGE_SIZE)));

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn btn-secondary';
    next.textContent = 'Next';
    next.disabled = offset + PAGE_SIZE >= total;
    next.addEventListener('click', () => onPage(offset + PAGE_SIZE));

    const info = document.createElement('span');
    info.className = 'muted';
    const start = total === 0 ? 0 : offset + 1;
    const end = Math.min(total, offset + PAGE_SIZE);
    info.textContent = start + '-' + end + ' of ' + total;

    container.append(prev, next, info);
  }

  async function loadOverview(seq = state.sessionSeq) {
    const data = await apiFetch('/v1/admin/overview', seq);
    el('stat-users').textContent = String(data.totalUsers);
    el('stat-levels').textContent = String(data.totalLevels);
    el('stat-spends').textContent = String(data.totalSpends);
    el('stat-attempts').textContent = String(data.totalBestAttempts);
  }

  async function loadLogs() {
    const qs = buildQuery({
      level: el('logs-level').value,
      correlationId: el('logs-cid').value.trim(),
      q: el('logs-q').value.trim(),
      limit: 100,
    });
    const data = await apiFetch('/v1/admin/logs' + qs);
    el('logs-meta').textContent =
      'Showing ' + data.items.length + ' of ' + data.totalBuffered + ' buffered (capacity ' + data.capacity + ')';
    const body = el('logs-body');
    clearChildren(body);
    data.items.forEach((entry) => {
      const tr = document.createElement('tr');
      tr.append(
        cell(entry.timestamp),
        cell(entry.level, 'lvl-' + entry.level),
        cell(entry.source),
        cell(entry.correlationId || '-'),
        cell(entry.message),
      );
      body.appendChild(tr);
    });
  }

  async function loadUserProgress(userId) {
    const data = await apiFetch('/v1/admin/users/' + encodeURIComponent(userId) + '/progress');
    el('user-progress-title').textContent =
      data.user.displayName + ' (' + data.user.emailMasked + ')';
    el('user-progress-meta').textContent =
      'Best attempts: ' + data.bestAttemptsCount + ' · Honey spends: ' + data.spendsCount;
    el('user-progress-json').textContent = JSON.stringify(data.progress, null, 2);
    show(el('user-progress-card'), true);
  }

  async function loadUsers(offset = state.offsets.users) {
    state.offsets.users = offset;
    const qs = buildQuery({ q: el('users-q').value.trim(), limit: PAGE_SIZE, offset });
    const data = await apiFetch('/v1/admin/users' + qs);
    const body = el('users-body');
    clearChildren(body);
    data.items.forEach((user) => {
      const tr = document.createElement('tr');
      const actionTd = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary';
      btn.textContent = 'View progress';
      btn.addEventListener('click', () => {
        loadUserProgress(user.id).catch((err) => setError(el('panel-error'), err.message));
      });
      actionTd.appendChild(btn);
      tr.append(
        cell(user.displayName),
        cell(user.emailMasked),
        cell(user.role),
        cell(user.createdAt),
        actionTd,
      );
      body.appendChild(tr);
    });
    renderPager('users-pager', data.total, data.offset, (nextOffset) => loadUsers(nextOffset));
  }

  async function loadSpends(offset = state.offsets.spends) {
    state.offsets.spends = offset;
    const qs = buildQuery({
      kind: el('spends-kind').value,
      userId: el('spends-user-id').value.trim(),
      limit: PAGE_SIZE,
      offset,
    });
    const data = await apiFetch('/v1/admin/spends' + qs);
    const body = el('spends-body');
    clearChildren(body);
    data.items.forEach((row) => {
      const tr = document.createElement('tr');
      tr.append(
        cell(row.displayName),
        cell(row.kind),
        cell(row.item),
        cell(row.jars),
        cell(row.units),
        cell(row.createdAt),
      );
      body.appendChild(tr);
    });
    renderPager('spends-pager', data.total, data.offset, (nextOffset) => loadSpends(nextOffset));
  }

  async function loadLevels(offset = state.offsets.levels) {
    state.offsets.levels = offset;
    const qs = buildQuery({
      gameId: el('levels-game').value,
      topology: el('levels-topology').value,
      limit: PAGE_SIZE,
      offset,
    });
    const data = await apiFetch('/v1/admin/levels' + qs);
    const body = el('levels-body');
    clearChildren(body);
    data.items.forEach((row) => {
      const tr = document.createElement('tr');
      tr.append(
        cell(row.id),
        cell(row.gameId),
        cell(row.topology),
        cell(row.order),
        cell(row.version),
        cell(row.updatedAt),
      );
      body.appendChild(tr);
    });
    renderPager('levels-pager', data.total, data.offset, (nextOffset) => loadLevels(nextOffset));
  }

  async function loadLeaderboard(offset = state.offsets.leaderboard) {
    state.offsets.leaderboard = offset;
    const qs = buildQuery({
      gameId: el('lb-game').value,
      topology: el('lb-topology').value,
      levelId: el('lb-level').value.trim(),
      limit: PAGE_SIZE,
      offset,
    });
    const data = await apiFetch('/v1/admin/leaderboard' + qs);
    const body = el('lb-body');
    clearChildren(body);
    data.items.forEach((row) => {
      const tr = document.createElement('tr');
      tr.append(
        cell(row.displayName),
        cell(row.gameId),
        cell(row.topology),
        cell(row.levelId),
        cell(row.rankedStars),
        cell(row.rankedTimeMs),
        cell(row.rankedMoves),
        cell(row.rankedScore),
      );
      body.appendChild(tr);
    });
    renderPager('lb-pager', data.total, data.offset, (nextOffset) => loadLeaderboard(nextOffset));
  }

  async function refreshActiveTab(includeOverview = true) {
    setError(el('panel-error'), '');
    try {
      if (includeOverview) await loadOverview();
      if (state.activeTab === 'logs') await loadLogs();
      else if (state.activeTab === 'users') await loadUsers();
      else if (state.activeTab === 'spends') await loadSpends();
      else if (state.activeTab === 'levels') await loadLevels();
      else if (state.activeTab === 'leaderboard') await loadLeaderboard();
    } catch (err) {
      if (err.name !== 'AbortError' && err.message !== 'Unauthorized' && err.message !== 'StaleSession') {
        setError(el('panel-error'), err.message);
      }
    }
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    if (!state.autoRefresh) return;
    state.timerId = window.setInterval(() => {
      if (state.token && state.activeTab === 'logs') {
        loadLogs().catch(() => {});
      }
    }, 5000);
  }

  function stopAutoRefresh() {
    if (state.timerId !== null) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function clearDashboardData() {
    ['stat-users', 'stat-levels', 'stat-spends', 'stat-attempts'].forEach((id) => {
      el(id).textContent = '-';
    });
    ['logs-meta', 'user-progress-meta', 'user-progress-json', 'session-label'].forEach((id) => {
      el(id).textContent = '';
    });
    el('user-progress-title').textContent = 'Player Progress';
    show(el('user-progress-card'), false);
    setError(el('panel-error'), '');
    [
      'logs-body',
      'users-body',
      'users-pager',
      'spends-body',
      'spends-pager',
      'levels-body',
      'levels-pager',
      'lb-body',
      'lb-pager',
    ].forEach((id) => clearChildren(el(id)));
    state.offsets = { users: 0, spends: 0, levels: 0, leaderboard: 0 };
  }

  function signOut(message) {
    state.sessionSeq += 1;
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }
    state.token = '';
    sessionStorage.removeItem(TOKEN_KEY);
    stopAutoRefresh();
    clearDashboardData();
    show(el('dashboard-view'), false);
    show(el('session-controls'), false);
    show(el('login-view'), true);
    setError(el('login-error'), message || '');
  }

  async function enterDashboard() {
    state.sessionSeq += 1;
    if (state.abortController) state.abortController.abort();
    state.abortController = typeof AbortController === 'function' ? new AbortController() : null;
    const seq = state.sessionSeq;

    setError(el('login-error'), '');
    show(el('dashboard-view'), false);
    show(el('session-controls'), false);
    show(el('login-view'), true);

    try {
      await loadOverview(seq);
    } catch (err) {
      if (seq !== state.sessionSeq || err.name === 'AbortError' || err.message === 'StaleSession') {
        return;
      }
      if (err.message !== 'Unauthorized') {
        signOut(err.message);
      }
      return;
    }

    if (seq !== state.sessionSeq) return;
    show(el('login-view'), false);
    show(el('dashboard-view'), true);
    show(el('session-controls'), true);
    el('session-label').textContent = 'ADMIN session';
    await refreshActiveTab(false);
    if (seq === state.sessionSeq) startAutoRefresh();
  }

  el('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(el('login-error'), '');
    try {
      const res = await fetch('/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: el('login-email').value.trim(),
          password: el('login-password').value,
        }),
      });
      if (!res.ok) {
        setError(el('login-error'), 'Invalid credentials.');
        return;
      }
      const auth = await res.json();
      state.token = auth.accessToken;
      sessionStorage.setItem(TOKEN_KEY, state.token);
      el('login-password').value = '';
      await enterDashboard();
    } catch {
      setError(el('login-error'), 'Unable to reach API.');
    }
  });

  el('logout-btn').addEventListener('click', () => signOut(''));

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => {
        show(p, p.id === 'tab-' + state.activeTab);
      });
      refreshActiveTab();
    });
  });

  el('logs-refresh').addEventListener('click', () => loadLogs().catch((e) => setError(el('panel-error'), e.message)));
  el('logs-toggle-auto').addEventListener('click', () => {
    state.autoRefresh = !state.autoRefresh;
    el('logs-toggle-auto').textContent = state.autoRefresh ? 'Auto: ON (5s)' : 'Auto: OFF';
    if (state.autoRefresh) startAutoRefresh();
    else stopAutoRefresh();
  });
  el('users-search').addEventListener('click', () => loadUsers(0).catch((e) => setError(el('panel-error'), e.message)));
  el('spends-refresh').addEventListener('click', () => loadSpends(0).catch((e) => setError(el('panel-error'), e.message)));
  el('levels-refresh').addEventListener('click', () => loadLevels(0).catch((e) => setError(el('panel-error'), e.message)));
  el('lb-refresh').addEventListener('click', () => loadLeaderboard(0).catch((e) => setError(el('panel-error'), e.message)));

  if (state.token) {
    enterDashboard().catch(() => {});
  }
})();
`;
