import { describe, it } from '@jest/globals';
import { AspectsTestApi } from '../../support/api/aspects.test-api.js';

describe('D-247 · MetricsAspect', () => {
  it('should_measure_the_run_and_not_report_it_when_it_takes_the_budget_or_less', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenABudgetOf(500).givenTheUseCaseTakes(500);

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenItAnswersWhatTheUseCaseAnswered();
    aspects.thenTheMeasureIs(500);
    aspects.thenNothingIsOverBudget();
  });

  it('should_report_the_run_over_budget_when_it_takes_longer_than_the_budget', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenABudgetOf(500).givenTheUseCaseTakes(501);

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenItIsReportedOverBudget(501);
  });

  it('should_measure_the_run_too_when_the_use_case_fails', async () => {
    // Arrange
    const error = new Error('the database is down');
    const aspects = new AspectsTestApi()
      .givenABudgetOf(100)
      .givenTheUseCaseTakes(250)
      .givenTheUseCaseFailsWith(error);

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenTheSameErrorReachesTheCaller(error);
    aspects.thenTheMeasureIs(250);
    aspects.thenItIsReportedOverBudget(250);
  });

  it('should_answer_what_the_use_case_answered_when_the_metrics_are_broken', async () => {
    // Arrange
    const aspects = new AspectsTestApi()
      .givenABudgetOf(100)
      .givenTheUseCaseTakes(250)
      .givenTheMetricsAreBroken();

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenItAnswersWhatTheUseCaseAnswered();
  });

  it('should_throw_the_error_of_the_use_case_when_it_fails_and_the_metrics_are_broken', async () => {
    // Arrange
    const error = new Error('the database is down');
    const aspects = new AspectsTestApi().givenTheMetricsAreBroken().givenTheUseCaseFailsWith(error);

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenTheSameErrorReachesTheCaller(error);
  });

  it('should_log_the_measured_use_case_too_when_it_runs_measured', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenTheUseCaseTakes(7);

    // Act
    await aspects.whenItRunsMeasured();

    // Assert
    aspects.thenALineSays('info', 'Login finished', { ms: 7 });
  });

  it('should_measure_nothing_when_the_use_case_is_only_logged', async () => {
    // Arrange
    const aspects = new AspectsTestApi().givenTheUseCaseTakes(900);

    // Act
    await aspects.whenItRunsLogged();

    // Assert
    aspects.thenNothingWasMeasured();
  });
});
