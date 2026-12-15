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

export interface NormalizedPackageSize {
  /** Canonical comparison key (e.g. "volume:100", "weight:500", "packet:10") */
  key: string;
  /** Consistent human-readable label (e.g. "100 ml", "500 g", "1 kg", "1 litre") */
  label: string;
  /** Sort order group + numeric magnitude */
  sortOrder: number;
}

const UNIT_ALIASES: Record<string, string> = {
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  gramme: 'g',
  grammes: 'g',
  ml: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  l: 'litre',
  lt: 'litre',
  ltr: 'litre',
  litre: 'litre',
  litres: 'litre',
  liter: 'litre',
  liters: 'litre',
  pkt: 'packet',
  pkts: 'packet',
  packet: 'packet',
  packets: 'packet',
  pack: 'packet',
  packs: 'packet',
  pc: 'piece',
  pcs: 'piece',
  piece: 'piece',
  pieces: 'piece',
  box: 'box',
  boxes: 'box',
  doz: 'dozen',
  dozen: 'dozen',
  dozens: 'dozen',
};

/**
 * Normalizes a product's package size + unit for accurate filtering.
 * - Weight (kg, g) converts to grams under "weight:<grams>"
 * - Volume (litre, ml) converts to millilitres under "volume:<ml>"
 * - Count units (packet, piece, box, dozen) stay isolated under "<unit>:<count>"
 * Never mixes volume (100 ml) with weight (100 g) or kg with litre.
 */
export function normalizePackageSize(
  sizeQuantity: string | null | undefined,
  fallbackUnit: ProductUnit | string | null | undefined
): NormalizedPackageSize | null {
  const raw = (sizeQuantity ?? '').trim().toLowerCase();
  if (!raw) return null;

  const match = raw.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/);
  if (!match) {
    const cleanRaw = (sizeQuantity ?? '').trim();
    return {
      key: `custom:${cleanRaw.toLowerCase()}`,
      label: cleanRaw,
      sortOrder: 900000,
    };
  }

  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return null;

  const rawUnit = match[2] || (fallbackUnit ?? '').toString().trim().toLowerCase();
  const canonicalUnit = UNIT_ALIASES[rawUnit] || rawUnit;
  if (!canonicalUnit) return null;

  if (canonicalUnit === 'kg' || canonicalUnit === 'g') {
    const grams = Math.round((canonicalUnit === 'kg' ? num * 1000 : num) * 1000) / 1000;
    const label =
      grams >= 1000 && grams % 1000 === 0
        ? `${formatNumericValue(grams / 1000)} kg`
        : `${formatNumericValue(grams)} g`;
    return {
      key: `weight:${grams}`,
      label,
      sortOrder: 100000 + grams,
    };
  }

  if (canonicalUnit === 'litre' || canonicalUnit === 'ml') {
    const ml = Math.round((canonicalUnit === 'litre' ? num * 1000 : num) * 1000) / 1000;
    const label =
      ml >= 1000 && ml % 1000 === 0
        ? formatQuantityWithUnit(ml / 1000, 'litre')
        : `${formatNumericValue(ml)} ml`;
    return {
      key: `volume:${ml}`,
      label,
      sortOrder: 200000 + ml,
    };
  }

  return {
    key: `${canonicalUnit}:${num}`,
    label: formatQuantityWithUnit(num, canonicalUnit),
    sortOrder: 300000 + num,
  };
}
