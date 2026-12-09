import { describe, it } from '@jest/globals';
import { CacheTestApi } from '../../support/api/cache.test-api.js';

describe('D-42 · CacheAspect', () => {
  it('should_answer_from_the_cache_when_the_same_input_comes_again_within_the_time', async () => {
    // Arrange
    const cache = new CacheTestApi().givenItWasAskedFor('a').givenSecondsPass(29);

    // Act
    await cache.whenItIsAskedFor('a');

    // Assert
    cache.thenTheAnswerIs('a#1');
    cache.thenTheUseCaseRan(1);
  });

  it('should_run_the_use_case_again_when_the_time_has_passed', async () => {
    // Arrange
    const cache = new CacheTestApi().givenItWasAskedFor('a').givenSecondsPass(30);

    // Act
    await cache.whenItIsAskedFor('a');

    // Assert
    cache.thenTheAnswerIs('a#2');
    cache.thenTheUseCaseRan(2);
  });

  it('should_keep_one_answer_per_input_when_the_inputs_differ', async () => {
    // Arrange
    const cache = new CacheTestApi();

    // Act
    await cache.whenItIsAskedFor('a', 'b');

    // Assert
    cache.thenTheAnswersAre('a#1', 'b#2');
    cache.thenTheUseCaseRan(2);
  });

  it('should_run_the_use_case_once_when_the_same_input_arrives_twice_at_the_same_time', async () => {
    // Arrange
    const cache = new CacheTestApi();

    // Act
    await cache.whenItIsAskedAtTheSameTimeFor('a', 'a');

    // Assert
    cache.thenTheAnswersAre('a#1', 'a#1');
    cache.thenTheUseCaseRan(1);
  });

  it('should_not_keep_an_error_when_the_use_case_fails', async () => {
    // Arrange
    const cache = new CacheTestApi().givenTheUseCaseFailsTheNextTime().givenItWasAskedFor('a');

    // Act
    await cache.whenItIsAskedFor('a');

    // Assert
    cache.thenTheEarlierCallFailedWith('the database is down');
    cache.thenTheAnswerIs('a#2');
  });

  it('should_forget_the_oldest_answer_when_the_cache_is_full', async () => {
    // Arrange: room for two answers
    const cache = new CacheTestApi()
      .givenRoomFor(2)
      .givenItWasAskedFor('a')
      .givenItWasAskedFor('b');

    // Act
    await cache.whenItIsAskedFor('c', 'a');

    // Assert: `a` was forgotten, so it ran again
    cache.thenTheUseCaseRan(4);
  });
});
