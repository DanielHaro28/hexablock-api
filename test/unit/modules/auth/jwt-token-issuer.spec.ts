import { describe, it } from '@jest/globals';
import { TokenTestApi } from '../../../support/api/token.test-api.js';
import { UserMother } from '../../../support/mothers/user.mother.js';

describe('SEC-API-02 · JwtTokenIssuer', () => {
  it('should_sign_with_hs256_when_the_token_is_issued', async () => {
    // Arrange
    const tokens = new TokenTestApi();

    // Act
    await tokens.whenATokenIsIssuedFor(UserMother.caller());

    // Assert
    tokens.thenItIsSignedWith('HS256');
  });

  it('should_expire_in_24_hours_and_say_so_when_the_token_is_issued (D-44)', async () => {
    // Arrange
    const tokens = new TokenTestApi();

    // Act
    await tokens.whenATokenIsIssuedFor(UserMother.caller());

    // Assert
    await tokens.thenItLastsAndSaysSo(86_400);
  });

  it('should_carry_only_the_user_id_and_the_role_when_the_token_is_issued (SEC-API-01, SEC-API-03)', async () => {
    // Arrange
    const tokens = new TokenTestApi();
    const admin = UserMother.caller({ userId: 'user-1', role: 'ADMIN' });

    // Act
    await tokens.whenATokenIsIssuedFor(admin);

    // Assert
    await tokens.thenItCarriesOnly(admin);
  });

  it('should_not_verify_with_another_secret_when_the_token_is_issued', async () => {
    // Arrange
    const tokens = new TokenTestApi();

    // Act
    await tokens.whenATokenIsIssuedFor(UserMother.caller());

    // Assert
    await tokens.thenAnotherSecretCannotVerifyIt();
  });
});
