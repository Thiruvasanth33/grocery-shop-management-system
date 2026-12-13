import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  escapeCsvCell,
  parseCsv,
  generateIdempotencyKey,
} from '../src/utils/format';

describe('format utilities', () => {
  it('formats currency with Indian grouping and 2 decimals', () => {
    expect(formatCurrency(1250.5, '₹')).toBe('₹1,250.50');
    expect(formatCurrency(0, '$')).toBe('$0.00');
  });

  it('escapes CSV cells containing commas or quotes', () => {
    expect(escapeCsvCell('Rice, Basmati')).toBe('"Rice, Basmati"');
    expect(escapeCsvCell('500g "Pack"')).toBe('"500g ""Pack"""');
    expect(escapeCsvCell('Sugar')).toBe('Sugar');
  });

  it('parses CSV rows accurately', () => {
    const csv = 'name,product_code,selling_price\n"Basmati Rice, 1kg",RICE-01,120\nSugar,SUG-01,48';
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(['name', 'product_code', 'selling_price']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].name).toBe('Basmati Rice, 1kg');
    expect(parsed.rows[1].product_code).toBe('SUG-01');
  });

  it('generates unique UUID-format idempotency keys', () => {
    const k1 = generateIdempotencyKey();
    const k2 = generateIdempotencyKey();
    expect(k1).not.toBe(k2);
    expect(k1).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
