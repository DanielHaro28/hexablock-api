import { describe, expect, it } from '@jest/globals';
import { logLevelsFor } from '../../src/app.setup.js';

// D-231: `logLevelsFor` is a pure function, so it is tested directly.
describe('SEC-WEB-06 · logLevelsFor', () => {
  it('should_leave_out_debug_lines_when_the_api_runs_in_production', () => {
    // Act
    const levels = logLevelsFor('production');

    // Assert
    expect(levels).toEqual(['fatal', 'error', 'warn', 'log']);
  });

  it.each(['development', 'test'] as const)(
    'should_write_debug_lines_when_the_api_runs_in_%s',
    (env) => {
      // Act
      const levels = logLevelsFor(env);

      // Assert
      expect(levels).toContain('debug');
    },
  );
});
