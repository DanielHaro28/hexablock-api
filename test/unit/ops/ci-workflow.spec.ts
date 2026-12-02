import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import $RefParser from '@apidevtools/json-schema-ref-parser';
import { describe, expect, it } from '@jest/globals';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const CI_WORKFLOW = resolve(REPO_ROOT, '.github/workflows/ci.yml');
const DOCS_CHECK_WORKFLOW = resolve(REPO_ROOT, '.github/workflows/docs-check.yml');

interface WorkflowStep {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

interface WorkflowService {
  image?: string;
  env?: Record<string, string>;
  ports?: string[];
  options?: string;
}

interface WorkflowJob {
  if?: string;
  'runs-on'?: string;
  'timeout-minutes'?: number;
  permissions?: Record<string, string>;
  services?: Record<string, WorkflowService>;
  env?: Record<string, string>;
  steps: WorkflowStep[];
}

interface WorkflowDoc {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  jobs: Record<string, WorkflowJob>;
}

async function loadYaml<T>(filePath: string): Promise<T> {
  return (await $RefParser.parse(filePath)) as T;
}

function combinedRunText(job: WorkflowJob): string {
  return job.steps.map((step) => step.run ?? '').join('\n');
}

describe('RNF-24 · .github/workflows/ci.yml', () => {
  it('should_trigger_on_pull_request_and_push_to_main_with_concurrency_when_ci_workflow_is_parsed', async () => {
    // Arrange
    const workflowPath = CI_WORKFLOW;

    // Act
    const workflow = await loadYaml<WorkflowDoc>(workflowPath);

    // Assert
    expect(workflow.on).toHaveProperty('pull_request');
    expect(workflow.on).toHaveProperty('push');
    expect((workflow.on.push as { branches?: string[] }).branches).toEqual(['main']);
    expect(workflow.concurrency?.['cancel-in-progress']).toBe(true);
    expect(Object.keys(workflow.jobs)).toEqual(
      expect.arrayContaining(['pr-title', 'lint', 'test', 'build']),
    );
  });

  it('should_run_lint_format_traceability_and_prisma_validation_when_lint_job_is_configured', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const lintJob = workflow.jobs.lint;
    const runs = combinedRunText(lintJob);

    // Assert
    expect(lintJob).toBeDefined();
    expect(runs).toContain('prisma validate');
    expect(runs).toContain('prisma generate');
    expect(runs).toContain('npm run format:check');
    expect(runs).toContain('npm run lint -- --max-warnings 0');
    expect(runs).toContain('npm run check:traceability');
  });

  it('should_run_full_test_suite_with_coverage_against_postgres_18_in_tmpfs_when_test_job_is_configured', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const testJob = workflow.jobs.test;
    const postgres = testJob?.services?.postgres;
    const runs = combinedRunText(testJob);

    // Assert
    expect(testJob).toBeDefined();
    expect(postgres?.image).toBe('postgres:18.7-alpine');
    expect(postgres?.ports).toEqual(['5432:5432']);
    expect(postgres?.options).toContain('--tmpfs /var/lib/postgresql');
    expect(postgres?.options).toContain('pg_isready');
    expect(testJob?.env?.DATABASE_URL).toContain('postgresql://');
    expect(runs).toContain('prisma generate');
    expect(runs).toContain('prisma migrate deploy');
    expect(runs).toContain('npm run test:cov');
  });

  it('should_compile_app_and_build_docker_image_without_pushing_when_build_job_is_configured', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const buildJob = workflow.jobs.build;
    const runs = combinedRunText(buildJob);
    const dockerBuildStep = buildJob?.steps.find((step) =>
      step.uses?.startsWith('docker/build-push-action@'),
    );

    // Assert
    expect(buildJob).toBeDefined();
    expect(runs).toContain('prisma generate');
    expect(runs).toContain('npm run build');
    expect(dockerBuildStep).toBeDefined();
    expect(dockerBuildStep?.with?.context).toBe('.');
    expect(dockerBuildStep?.with?.push).toBe(false);
  });
});

describe('RNF-26 · Conventional Commits and zero linter warnings in CI', () => {
  it('should_validate_pr_title_with_commitlint_on_pull_requests_when_ci_workflow_is_parsed', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const prTitleJob = workflow.jobs['pr-title'];
    const runs = combinedRunText(prTitleJob);

    // Assert
    expect(prTitleJob).toBeDefined();
    expect(prTitleJob.if).toBe("github.event_name == 'pull_request'");
    expect(runs).toContain('commitlint');
  });

  it('should_fail_on_eslint_warnings_and_check_prettier_format_when_lint_job_runs', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const runs = combinedRunText(workflow.jobs.lint);

    // Assert
    expect(runs).toContain('npm run lint -- --max-warnings 0');
    expect(runs).toContain('npm run format:check');
  });
});

describe('SEC-API-09 · contract validation in CI and e2e tests', () => {
  it('should_run_e2e_contract_checks_in_test_job_and_contract_script_in_docs_check_when_workflows_are_parsed', async () => {
    // Arrange
    const ciWorkflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);
    const docsCheckWorkflow = await loadYaml<WorkflowDoc>(DOCS_CHECK_WORKFLOW);

    // Act
    const testRuns = combinedRunText(ciWorkflow.jobs.test);
    const docsRuns = combinedRunText(docsCheckWorkflow.jobs.docs);

    // Assert
    expect(testRuns).toContain('npm run test:cov');
    expect(docsRuns).toContain('check_contracts.py');
  });
});

describe('SEC-WEB-02 · dependency audit in CI', () => {
  it('should_install_from_lockfile_and_run_npm_audit_at_high_level_when_ci_runs', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const lintRuns = combinedRunText(workflow.jobs.lint);
    const allRuns = Object.values(workflow.jobs).map(combinedRunText).join('\n');

    // Assert
    expect(allRuns).toContain('npm ci');
    expect(lintRuns).toContain('npm audit --audit-level=high');
  });
});

describe('SEC-WEB-03 · .github/workflows/ci.yml pipeline security', () => {
  it('should_declare_minimal_permissions_pin_actions_and_forbid_pull_request_target_when_ci_workflow_is_parsed', async () => {
    // Arrange
    const workflowPath = CI_WORKFLOW;

    // Act
    const workflow = await loadYaml<WorkflowDoc>(workflowPath);
    const raw = readFileSync(workflowPath, 'utf8');
    const allSteps = Object.values(workflow.jobs).flatMap((job) => job.steps);
    const checkoutSteps = allSteps.filter((step) => step.uses?.startsWith('actions/checkout@'));
    const usedActions = allSteps
      .map((step) => step.uses)
      .filter((uses): uses is string => uses !== undefined);

    // Assert
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(workflow.on.pull_request_target).toBeUndefined();
    expect(raw).not.toContain('pull_request_target');
    expect(checkoutSteps.length).toBeGreaterThan(0);
    for (const step of checkoutSteps) {
      expect(step.with?.['persist-credentials']).toBe(false);
    }
    for (const action of usedActions) {
      expect(action).toMatch(/@(v\d+|[0-9a-f]{40})$/);
    }
  });
});

describe('SEC-WEB-05 · unsafe raw SQL check in CI', () => {
  it('should_fail_when_unsafe_raw_sql_appears_in_src_when_lint_job_runs', async () => {
    // Arrange
    const workflow = await loadYaml<WorkflowDoc>(CI_WORKFLOW);

    // Act
    const lintRuns = combinedRunText(workflow.jobs.lint);

    // Assert
    expect(lintRuns).toContain('RawUnsafe');
    expect(lintRuns).toContain('src/');
    expect(lintRuns).toContain('src/prisma/generated/');
  });
});
