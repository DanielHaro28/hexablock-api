import { describe, it } from '@jest/globals';
import { LogAdaptersTestApi } from '../../support/api/log-adapters.test-api.js';

describe('D-248 · NestLogger', () => {
  it('should_end_the_line_with_the_correlation_id_when_a_request_is_being_served', () => {
    // Arrange
    const log = new LogAdaptersTestApi().givenARequestWithTheId(
      '6f1c2b1e-0000-4000-8000-000000000001',
    );

    // Act
    log.whenAUseCaseLogs('info', 'Login finished', { ms: 4 });

    // Assert
    log.thenTheLineIs(
      'log',
      'Login finished {"ms":4} instance=6f1c2b1e-0000-4000-8000-000000000001',
    );
  });

  it('should_end_the_line_with_a_dash_when_no_request_is_being_served', () => {
    // Arrange
    const log = new LogAdaptersTestApi();

    // Act
    log.whenAUseCaseLogs('debug', 'PublishBundledLevels started');

    // Assert
    log.thenTheLineIs('debug', 'PublishBundledLevels started instance=-');
  });

  it('should_write_a_mark_instead_of_the_data_when_the_data_cannot_be_printed', () => {
    // Arrange
    const log = new LogAdaptersTestApi();

    // Act
    log.whenAUseCaseLogsDataThatCannotBePrinted('Login finished');

    // Assert
    log.thenTheLineIs('log', 'Login finished {"unprintable":true} instance=-');
  });

  it('should_say_debug_lines_are_not_written_when_the_nest_logger_leaves_out_debug', () => {
    // Arrange
    const log = new LogAdaptersTestApi().givenTheNestLoggerLeavesOutDebug();

    // Act
    log.whenAskedWhetherDebugLinesAreWritten();

    // Assert
    log.thenTheAnswerAboutDebugIs(false);
  });

  it('should_say_debug_lines_are_written_when_the_nest_logger_writes_debug', () => {
    // Arrange
    const log = new LogAdaptersTestApi();

    // Act
    log.whenAskedWhetherDebugLinesAreWritten();

    // Assert
    log.thenTheAnswerAboutDebugIs(true);
  });

  it('should_write_a_warning_when_a_use_case_warns', () => {
    // Arrange
    const log = new LogAdaptersTestApi().givenARequestWithTheId('id-1');

    // Act
    log.whenAUseCaseLogs('warn', 'Login failed', { error: 'UnauthorizedError' });

    // Assert
    log.thenTheLineIs('warn', 'Login failed {"error":"UnauthorizedError"} instance=id-1');
  });
});

describe('D-247 · LoggerMetrics', () => {
  it('should_write_the_duration_as_a_debug_line_when_a_run_is_measured', () => {
    // Arrange
    const log = new LogAdaptersTestApi().givenARequestWithTheId('id-2');

    // Act
    log.whenARunIsMeasured('SyncProgress', 120);

    // Assert
    log.thenTheLineIs('debug', 'SyncProgress took {"ms":120} instance=id-2');
  });

  it('should_write_a_warning_with_the_budget_when_a_run_goes_over_it', () => {
    // Arrange
    const log = new LogAdaptersTestApi().givenARequestWithTheId('id-3');

    // Act
    log.whenARunGoesOverBudget('GetLeaderboard', 640, 500);

    // Assert
    log.thenTheLineIs('warn', 'GetLeaderboard over budget {"ms":640,"budgetMs":500} instance=id-3');
  });
});
