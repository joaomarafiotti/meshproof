import { describe, expect, it } from 'vitest';
import { dimensions, fileSize, parseAddress, shortAddress, usdc, usdcAmount } from './format.ts';

describe('formatting', () => {
  it('prints USDC base units without floating point', () => {
    expect(usdcAmount(2_000_000n)).toBe('2');
    expect(usdcAmount(1_500_000n)).toBe('1.5');
    expect(usdcAmount(1n)).toBe('0.000001');
    expect(usdcAmount(0n)).toBe('0');
    expect(usdcAmount(123_456_789_012_345_678n)).toBe('123456789012.345678');
    expect(usdc(10_000n)).toBe('0.01 USDC');
  });

  it('shortens addresses and prints sizes', () => {
    expect(shortAddress('D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA', 4)).toBe('D8xB…kWvA');
    expect(fileSize(28484)).toBe('27.8 KiB');
    expect(dimensions([100, 40, 5])).toBe('100 × 40 × 5');
    expect(dimensions([3.9370079040527344, 1.574803113937378, 0.19685041904449463])).toBe('3.937 × 1.5748 × 0.19685');
  });

  it('accepts only valid Solana addresses', () => {
    expect(parseAddress(' D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA ')?.toBase58()).toBe(
      'D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA',
    );
    expect(parseAddress('')).toBeNull();
    expect(parseAddress('not-an-address')).toBeNull();
    expect(parseAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBeNull();
    expect(parseAddress('<script>alert(1)</script>')).toBeNull();
  });
});
