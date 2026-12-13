import { describe, it, expect } from 'vitest';
import {
  formatNumericValue,
  formatPackSize,
  formatQuantityWithUnit,
  formatUnitLabel,
} from '../src/utils/units';

describe('unit formatting utilities', () => {
  it('formats quantities with singular and plural units accurately', () => {
    expect(formatQuantityWithUnit(10, 'kg')).toBe('10 kg');
    expect(formatQuantityWithUnit(25, 'packet')).toBe('25 packets');
    expect(formatQuantityWithUnit(1, 'packet')).toBe('1 packet');
    expect(formatQuantityWithUnit(50, 'piece')).toBe('50 pieces');
    expect(formatQuantityWithUnit(1, 'piece')).toBe('1 piece');
    expect(formatQuantityWithUnit(5, 'litre')).toBe('5 litres');
    expect(formatQuantityWithUnit(1, 'litre')).toBe('1 litre');
    expect(formatQuantityWithUnit(2, 'box')).toBe('2 boxes');
    expect(formatQuantityWithUnit(1, 'box')).toBe('1 box');
  });

  it('formats numeric values cleanly without trailing zeros', () => {
    expect(formatNumericValue(10.0)).toBe('10');
    expect(formatNumericValue('2.500')).toBe('2.5');
    expect(formatNumericValue(0.25)).toBe('0.25');
  });

  it('formats bare pack sizes with their corresponding unit', () => {
    expect(formatPackSize('1', 'kg')).toBe('1 kg');
    expect(formatPackSize('25', 'kg')).toBe('25 kg');
    expect(formatPackSize('10', 'kg')).toBe('10 kg');
    expect(formatPackSize('500', 'g')).toBe('500 g');
    expect(formatPackSize('5', 'litre')).toBe('5 litres');
    expect(formatPackSize('500 ml', 'ml')).toBe('500 ml');
    expect(formatPackSize('', 'kg')).toBe('');
  });

  it('returns proper unit label for singular vs plural', () => {
    expect(formatUnitLabel('packet', 1)).toBe('packet');
    expect(formatUnitLabel('packet', 0)).toBe('packets');
    expect(formatUnitLabel('dozen', 3)).toBe('dozens');
  });
});
