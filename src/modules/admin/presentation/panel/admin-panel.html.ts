export const ADMIN_PANEL_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Honeycomb Buzzle Admin</title>
    <link rel="stylesheet" href="/admin/styles.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand">
        <span class="badge">READ-ONLY</span>
        <h1>Honeycomb Buzzle Admin</h1>
      </div>
      <div id="session-controls" class="session-controls hidden">
        <span id="session-label" class="muted"></span>
        <button id="logout-btn" type="button" class="btn btn-secondary">Sign out</button>
      </div>
    </header>

    <main class="container">
      <section id="login-view" class="card login-card">
        <h2>Administrator Sign In</h2>
        <p class="muted">Sign in with an ADMIN account. Credentials are sent only to /v1/auth/login.</p>
        <form id="login-form" class="stack">
          <label class="field">
            <span>Email</span>
            <input id="login-email" type="email" autocomplete="username" required />
          </label>
          <label class="field">
            <span>Password</span>
            <input id="login-password" type="password" autocomplete="current-password" required />
          </label>
          <p id="login-error" class="error hidden" role="alert"></p>
          <button id="login-submit" type="submit" class="btn btn-primary">Sign in</button>
        </form>
      </section>

      <section id="dashboard-view" class="hidden">
        <section class="stats-grid" aria-label="Overview">
          <article class="stat-card">
            <span class="stat-label">Players</span>
            <strong id="stat-users" class="stat-value">-</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">Levels</span>
            <strong id="stat-levels" class="stat-value">-</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">Honey Spends</span>
            <strong id="stat-spends" class="stat-value">-</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">Best Attempts</span>
            <strong id="stat-attempts" class="stat-value">-</strong>
          </article>
        </section>

        <nav class="tabs" aria-label="Admin sections">
          <button type="button" class="tab active" data-tab="logs">Logs</button>
          <button type="button" class="tab" data-tab="users">Users &amp; Progress</button>
          <button type="button" class="tab" data-tab="spends">Spends</button>
          <button type="button" class="tab" data-tab="levels">Levels</button>
          <button type="button" class="tab" data-tab="leaderboard">Leaderboard</button>
        </nav>

        <p id="panel-error" class="error hidden" role="alert"></p>

        <section id="tab-logs" class="card tab-panel">
          <div class="toolbar">
            <select id="logs-level" aria-label="Log level">
              <option value="">All levels</option>
              <option value="error">Error</option>
              <option value="warn">Warn</option>
              <option value="log">Info</option>
              <option value="debug">Debug</option>
            </select>
            <input id="logs-cid" type="search" placeholder="Correlation ID..." />
            <input id="logs-q" type="search" placeholder="Filter message..." />
            <button id="logs-refresh" type="button" class="btn btn-primary">Refresh</button>
            <button id="logs-toggle-auto" type="button" class="btn btn-secondary">Auto: ON (5s)</button>
          </div>
          <p id="logs-meta" class="muted"></p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Level</th>
                  <th>Source</th>
                  <th>Correlation ID</th>
                  <th>Message</th>
                </tr>
              </thead>
              <tbody id="logs-body"></tbody>
            </table>
          </div>
        </section>

        <section id="tab-users" class="card tab-panel hidden">
          <div class="toolbar">
            <input id="users-q" type="search" placeholder="Search displayName or email..." />
            <button id="users-search" type="button" class="btn btn-primary">Search</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Display Name</th>
                  <th>Masked Email</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="users-body"></tbody>
            </table>
          </div>
          <div id="users-pager" class="pager"></div>
          <article id="user-progress-card" class="progress-box hidden">
            <h3 id="user-progress-title">Player Progress</h3>
            <p id="user-progress-meta" class="muted"></p>
            <pre id="user-progress-json"></pre>
          </article>
        </section>

        <section id="tab-spends" class="card tab-panel hidden">
          <div class="toolbar">
            <select id="spends-kind" aria-label="Spend kind">
              <option value="">All kinds</option>
              <option value="power">Power</option>
              <option value="purchase">Purchase</option>
            </select>
            <input id="spends-user-id" type="search" placeholder="Filter by User UUID..." />
            <button id="spends-refresh" type="button" class="btn btn-primary">Filter</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Kind</th>
                  <th>Item</th>
                  <th>Jars</th>
                  <th>Units</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody id="spends-body"></tbody>
            </table>
          </div>
          <div id="spends-pager" class="pager"></div>
        </section>

        <section id="tab-levels" class="card tab-panel hidden">
          <div class="toolbar">
            <select id="levels-game" aria-label="Game">
              <option value="">All games</option>
              <option value="hexa-fit">hexa-fit</option>
              <option value="hexa-sort">hexa-sort</option>
              <option value="hexa-lines">hexa-lines</option>
              <option value="hexa-merge">hexa-merge</option>
            </select>
            <select id="levels-topology" aria-label="Topology">
              <option value="">All topologies</option>
              <option value="hex">hex</option>
              <option value="square">square</option>
              <option value="tri">tri</option>
              <option value="cube">cube</option>
              <option value="any">any</option>
            </select>
            <button id="levels-refresh" type="button" class="btn btn-primary">Filter</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Level ID</th>
                  <th>Game</th>
                  <th>Topology</th>
                  <th>Order</th>
                  <th>Version</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody id="levels-body"></tbody>
            </table>
          </div>
          <div id="levels-pager" class="pager"></div>
        </section>

        <section id="tab-leaderboard" class="card tab-panel hidden">
          <div class="toolbar">
            <select id="lb-game" aria-label="Game">
              <option value="">All games</option>
              <option value="hexa-fit">hexa-fit</option>
              <option value="hexa-sort">hexa-sort</option>
              <option value="hexa-lines">hexa-lines</option>
              <option value="hexa-merge">hexa-merge</option>
            </select>
            <select id="lb-topology" aria-label="Topology">
              <option value="">All topologies</option>
              <option value="hex">hex</option>
              <option value="square">square</option>
              <option value="tri">tri</option>
              <option value="cube">cube</option>
            </select>
            <input id="lb-level" type="search" placeholder="Level ID..." />
            <button id="lb-refresh" type="button" class="btn btn-primary">Filter</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Game</th>
                  <th>Topology</th>
                  <th>Level</th>
                  <th>Stars</th>
                  <th>Time (ms)</th>
                  <th>Moves</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody id="lb-body"></tbody>
            </table>
          </div>
          <div id="lb-pager" class="pager"></div>
        </section>
      </section>
    </main>

    <script src="/admin/app.js" defer></script>
  </body>
</html>
`;
