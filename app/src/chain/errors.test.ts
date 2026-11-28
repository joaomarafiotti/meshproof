import { describe, expect, it } from 'vitest';
import { UserFacingError, explainError } from './errors.ts';

describe('explainError', () => {
  it('keeps messages that are already written for the user', () => {
    expect(explainError(new UserFacingError('Plain message.'))).toBe('Plain message.');
  });

  it('recognises a request declined in the wallet', () => {
    expect(explainError(new Error('User rejected the request.'))).toMatch(/declined in the wallet/);
  });

  it('translates program error codes from the IDL', () => {
    // 6007 = InsufficientDeposit, 6006 = LicenseAlreadyActive
    expect(explainError(new Error('failed: custom program error: 0x1777'))).toMatch(/does not cover the price/);
    expect(explainError(JSON.stringify({ InstructionError: [2, { Custom: 6006 }] }))).toMatch(/already active/);
  });

  it('reports an unreachable RPC without claiming an outcome', () => {
    expect(explainError(new TypeError('Failed to fetch'))).toMatch(/did not answer/);
  });

  it('reports missing SOL', () => {
    expect(explainError(new Error('Transfer: insufficient lamports 100, need 2039280'))).toMatch(/enough Devnet SOL/);
  });
});
