import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import $RefParser from '@apidevtools/json-schema-ref-parser';
import { describe, expect, it } from '@jest/globals';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const COMPOSE_FILE = resolve(REPO_ROOT, 'ops/docker-compose.yml');
const CADDY_FILE = resolve(REPO_ROOT, 'ops/Caddyfile');
const DEPLOY_WORKFLOW = resolve(REPO_ROOT, '.github/workflows/deploy.yml');
const HEALTH_WORKFLOW = resolve(REPO_ROOT, '.github/workflows/health-check.yml');

interface ComposeService {
  image?: string;
  restart?: string;
  mem_limit?: string;
  ports?: string[];
  environment?: Record<string, unknown>;
}

interface ComposeDoc {
  services: Record<string, ComposeService>;
}

interface WorkflowStep {
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

interface WorkflowJob {
  environment?: string;
  permissions?: Record<string, string>;
  steps: WorkflowStep[];
}

interface WorkflowDoc {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  jobs: Record<string, WorkflowJob>;
}

async function loadYaml<T>(filePath: string): Promise<T> {
  return (await $RefParser.parse(filePath)) as T;
}

describe('SEC-WEB-01 · ops/docker-compose.yml and ops/Caddyfile', () => {
  it('should_expose_ports_only_on_caddy_and_keep_postgres_and_api_internal_when_compose_is_configured', async () => {
    // Arrange / Act
    const compose = await loadYaml<ComposeDoc>(COMPOSE_FILE);

    // Assert
    expect(compose.services.postgres.ports).toBeUndefined();
    expect(compose.services.api.ports).toBeUndefined();
    expect(compose.services.caddy.ports).toEqual(['80:80', '443:443']);
  });

  it('should_pin_base_images_set_restart_policy_and_memory_limits_when_compose_is_configured', async () => {
    // Arrange / Act
    const compose = await loadYaml<ComposeDoc>(COMPOSE_FILE);

    // Assert
    expect(compose.services.postgres.image).toBe('postgres:18.7-alpine');
    expect(compose.services.caddy.image).toBe('caddy:2.11.9-alpine');
    expect(compose.services.api.image).toMatch(
      /^ghcr\.io\/danielharo28\/hexablock-api:\$\{API_IMAGE_TAG:\?/,
    );
    for (const name of ['postgres', 'api', 'caddy']) {
      expect(compose.services[name].restart).toBe('unless-stopped');
      expect(compose.services[name].mem_limit).toBeDefined();
    }
    expect(compose.services.api.environment?.NODE_ENV).toBe('production');
    expect(compose.services.api.environment?.TRUST_PROXY_HOPS).toBe(1);
    expect(compose.services.api.environment?.CORS_ALLOWED_ORIGINS).toBe(
      '${CORS_ALLOWED_ORIGINS:-}',
    );
  });

  it('should_proxy_to_api_3000_for_the_duckdns_domain_when_caddyfile_is_loaded', () => {
    // Arrange / Act
    const caddyfile = readFileSync(CADDY_FILE, 'utf8');

    // Assert
    expect(caddyfile).toContain('hexablock.duckdns.org');
    expect(caddyfile).toContain('reverse_proxy api:3000');
    expect(caddyfile).not.toContain('Access-Control-');
  });
});

describe('SEC-WEB-03 · .github/workflows/deploy.yml (D-121, D-122)', () => {
  it('should_use_minimal_permissions_production_environment_and_no_pull_request_target_when_deploy_workflow_is_parsed', async () => {
    // Arrange / Act
    const workflow = await loadYaml<WorkflowDoc>(DEPLOY_WORKFLOW);
    const raw = readFileSync(DEPLOY_WORKFLOW, 'utf8');

    // Assert
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(workflow.on.pull_request_target).toBeUndefined();
    expect(raw).not.toContain('pull_request_target');
    expect(workflow.jobs['build-and-push'].permissions).toEqual({
      contents: 'read',
      packages: 'write',
    });
    expect(workflow.jobs.deploy.environment).toBe('production');
    expect(workflow.jobs.deploy.permissions).toEqual({ contents: 'read' });
  });

  it('should_pin_host_key_with_ec2_known_hosts_and_ed25519_when_connecting_by_ssh', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(DEPLOY_WORKFLOW);
    const raw = readFileSync(DEPLOY_WORKFLOW, 'utf8');

    // Act
    const sshStep = workflow.jobs.deploy.steps.find((step) => step.run?.includes('ssh '));

    // Assert
    expect(sshStep).toBeDefined();
    expect(sshStep?.run).toContain('StrictHostKeyChecking=yes');
    expect(sshStep?.run).toContain('HostKeyAlgorithms=ssh-ed25519');
    expect(sshStep?.run).toContain('deploy@');
    expect(JSON.stringify(sshStep?.env)).toContain('vars.EC2_KNOWN_HOSTS');
    expect(raw).not.toContain('ssh-keyscan');
    expect(raw).not.toContain('StrictHostKeyChecking=no');
    expect(raw).not.toContain('accept-new');
  });

  it('should_smoke_test_health_over_https_and_support_rollback_dispatch_when_deploy_workflow_is_parsed', async () => {
    // Arrange / Act
    const workflow = await loadYaml<WorkflowDoc>(DEPLOY_WORKFLOW);
    const dispatch = workflow.on.workflow_dispatch as { inputs?: Record<string, unknown> };
    const smokeStep = workflow.jobs.deploy.steps.find((step) => step.run?.includes('/health'));

    // Assert
    expect(dispatch?.inputs?.sha).toBeDefined();
    expect(smokeStep?.run).toContain('https://');
    expect(smokeStep?.run).toContain('--proto =https');
  });
});

describe('RNF-32 · .github/workflows/health-check.yml', () => {
  it('should_schedule_hourly_https_health_check_with_minimal_permissions_when_workflow_is_parsed', async () => {
    // Arrange / Act
    const workflow = await loadYaml<WorkflowDoc>(HEALTH_WORKFLOW);
    const schedule = workflow.on.schedule as Array<{ cron: string }>;
    const checkStep = workflow.jobs['check-health'].steps.find((step) =>
      step.run?.includes('/health'),
    );

    // Assert
    expect(workflow.permissions).toEqual({});
    expect(schedule).toEqual([{ cron: '0 * * * *' }]);
    expect(checkStep?.run).toContain('https://hexablock.duckdns.org/health');
    expect(checkStep?.run).toContain('--proto =https');
  });
});
