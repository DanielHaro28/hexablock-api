import { describe, it } from '@jest/globals';
import { TokenTestApi } from '../../../support/api/token.test-api.js';
import { UserMother } from '../../../support/mothers/user.mother.js';

describe('SEC-API-02 · JwtTokenVerifier', () => {
  it('should_return_the_user_id_and_the_role_when_the_token_is_valid', async () => {
    // Arrange
    const tokens = new TokenTestApi().givenATokenFor({ sub: 'user-1', role: 'ADMIN' });

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheCallerIs(UserMother.caller({ userId: 'user-1', role: 'ADMIN' }));
  });

  it('should_reject_the_token_when_it_has_expired', async () => {
    // Arrange
    const tokens = new TokenTestApi().givenATokenThatExpired();

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it('should_reject_the_token_when_the_payload_was_altered', async () => {
    // Arrange: the role is changed to ADMIN but the signature is the old one
    const tokens = new TokenTestApi().givenATokenWhosePayloadWasAltered();

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it('should_reject_the_token_when_it_was_signed_with_another_secret', async () => {
    // Arrange
    const tokens = new TokenTestApi().givenATokenSignedWithAnotherSecret();

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it('should_reject_the_token_when_the_algorithm_is_none', async () => {
    // Arrange: an unsigned token that claims to be an admin
    const tokens = new TokenTestApi().givenAnUnsignedToken();

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it('should_reject_the_token_when_it_was_signed_with_another_hmac_algorithm', async () => {
    // Arrange: same secret, HS512: the algorithm is fixed to HS256 when verifying
    const tokens = new TokenTestApi().givenATokenFor(
      { sub: 'user-1', role: 'USER' },
      { algorithm: 'HS512' },
    );

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it.each([
    ['without a subject', { role: 'USER' }],
    ['with an empty subject', { sub: '', role: 'USER' }],
    ['without a role', { sub: 'user-1' }],
    ['with an unknown role', { sub: 'user-1', role: 'ROOT' }],
  ])('should_reject_the_token_when_the_payload_is_%s', async (_label, payload) => {
    // Arrange
    const tokens = new TokenTestApi().givenATokenFor(payload);

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });

  it('should_reject_the_token_when_it_is_not_a_jwt', async () => {
    // Arrange
    const tokens = new TokenTestApi().givenTheText('not-a-token');

    // Act
    await tokens.whenTheTokenIsVerified();

    // Assert
    tokens.thenTheTokenIsRejectedAsInvalid();
  });
});
