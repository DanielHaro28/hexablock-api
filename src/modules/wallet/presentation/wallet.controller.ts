import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import type { UseCase } from '../../../common/application/use-case.js';
import type { AuthenticatedUser } from '../../auth/application/token-verifier.js';
import { CurrentUser } from '../../auth/presentation/current-user.decorator.js';
import type { GetWalletInput } from '../application/get-wallet.use-case.js';
import type { RecordSpendsInput, SpendResult } from '../application/record-spends.use-case.js';
import type { WalletView } from '../application/wallet-calculator.js';
import { GET_WALLET, RECORD_SPENDS } from '../wallet.tokens.js';

/**
 * Thin controller of `/v1/me/wallet`. The path says `me` on purpose: the user is the one of the token and no route,
 * query or body names another (SEC-API-01). Every route here needs a valid token (the guard denies by default).
 */
@Controller('v1/me/wallet')
export class WalletController {
  constructor(
    @Inject(GET_WALLET) private readonly getWallet: UseCase<GetWalletInput, WalletView>,
    @Inject(RECORD_SPENDS) private readonly recordSpends: UseCase<RecordSpendsInput, SpendResult>,
  ) {}

  /** The honey, the inventory and the history of the caller (RN-ECO-21, 31, 34). */
  @Get()
  wallet(@CurrentUser() user: AuthenticatedUser): Promise<WalletView> {
    return this.getWallet.execute({ userId: user.userId });
  }

  /**
   * A batch of spends, each one accepted or rejected with its reason (RN-ECO-30 to 33). The body is received as it
   * comes: the use case validates it against `spendBatch`, so it is never trusted here.
   */
  @Post('spends')
  @HttpCode(HttpStatus.OK)
  spends(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<SpendResult> {
    return this.recordSpends.execute({ userId: user.userId, body });
  }
}
