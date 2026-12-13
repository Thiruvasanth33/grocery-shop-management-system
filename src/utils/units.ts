import type { ProductUnit } from '../types/database';

const PLURAL_UNITS: Record<string, { singular: string; plural: string }> = {
  kg: { singular: 'kg', plural: 'kg' },
  g: { singular: 'g', plural: 'g' },
  ml: { singular: 'ml', plural: 'ml' },
  litre: { singular: 'litre', plural: 'litres' },
  packet: { singular: 'packet', plural: 'packets' },
  piece: { singular: 'piece', plural: 'pieces' },
  box: { singular: 'box', plural: 'boxes' },
  dozen: { singular: 'dozen', plural: 'dozens' },
};

export function formatNumericValue(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return Number(num.toFixed(3)).toString();
}

export function formatUnitLabel(
  unit: ProductUnit | string | null | undefined,
  quantity: number | string = 1
): string {
  const cleanUnit = (unit ?? '').toString().trim().toLowerCase();
  if (!cleanUnit) return '';
  const num = Math.abs(Number(quantity));
  const entry = PLURAL_UNITS[cleanUnit];
  if (!entry) return cleanUnit;
  return num === 1 ? entry.singular : entry.plural;
}

export function formatQuantityWithUnit(
  quantity: number | string | null | undefined,
  unit: ProductUnit | string | null | undefined
): string {
  const numStr = formatNumericValue(quantity);
  const unitStr = formatUnitLabel(unit, Number(quantity ?? 0));
  return unitStr ? `${numStr} ${unitStr}` : numStr;
}

export function formatPackSize(
  sizeQuantity: string | null | undefined,
  unit: ProductUnit | string | null | undefined
): string {
  const raw = (sizeQuantity ?? '').trim();
  if (!raw) return '';
  // If user entered a bare number like "10" or "25", append the formatted unit
  if (/^\d+(\.\d+)?$/.test(raw)) {
    return formatQuantityWithUnit(Number(raw), unit);
  }
  return raw;
}
