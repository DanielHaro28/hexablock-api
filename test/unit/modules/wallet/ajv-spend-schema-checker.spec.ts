import { describe, it } from '@jest/globals';
import { SpendSchemaTestApi } from '../../../support/api/spend-schema.test-api.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';
import { WalletMother } from '../../../support/mothers/wallet.mother.js';

describe('RN-ECO-30 · AjvSpendSchemaChecker (wallet.schema.json)', () => {
  const avatar = () => SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });

  it('should_accept_the_batch_of_E-TND-3', async () => {
    // Arrange
    const schema = new SpendSchemaTestApi();

    // Act
    await schema.whenTheBatchIsChecked(...WalletMother.tnd3Batch());

    // Assert
    schema.thenItIsAccepted();
  });

  it('should_accept_a_batch_of_100_entries', async () => {
    // Arrange
    const schema = new SpendSchemaTestApi();

    // Act
    await schema.whenABatchOfIsChecked(100, avatar());

    // Assert
    schema.thenItIsAccepted();
  });

  it('should_report_too_long_when_the_batch_has_101_entries', async () => {
    // Arrange
    const schema = new SpendSchemaTestApi();

    // Act
    await schema.whenABatchOfIsChecked(101, avatar());

    // Assert
    schema.thenItReports({ pointer: '/entries', code: 'too-long' });
  });

  it.each([
    ['no entries', {}, '/entries', 'required'],
    ['an empty batch', { entries: [] }, '/entries', 'too-short'],
    ['a field that is not allowed', { entries: [], userId: 'x' }, '/userId', 'not-allowed'],
  ])('should_report_the_body_when_it_has_%s', async (_case, body, pointer, code) => {
    // Arrange
    const schema = new SpendSchemaTestApi();

    // Act
    await schema.whenTheBodyIsChecked(body);

    // Assert
    schema.thenItReports({ pointer, code });
  });

  it.each([
    ['an unknown kind', { kind: 'gift' }, '/entries/0/kind', 'invalid-value'],
    ['an id that is not a UUID', { id: 'a1' }, '/entries/0/id', 'invalid-format'],
    ['earned honey', { earned: 10 }, '/entries/0/earned', 'not-allowed'],
    [
      'a date without zone',
      { createdAt: '2026-12-10T15:00:00' },
      '/entries/0/createdAt',
      'invalid-format',
    ],
  ])('should_report_the_entry_when_it_has_%s', async (_case, change, pointer, code) => {
    // Arrange
    const schema = new SpendSchemaTestApi();

    // Act
    await schema.whenTheBatchIsChecked({ ...avatar(), ...change });

    // Assert
    schema.thenItReports({ pointer, code });
  });
});
