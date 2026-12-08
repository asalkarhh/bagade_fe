import type { EligibleBatch } from '../inventory/types.ts';
import { formatPaiseToInr, normalizeInrPriceInput, parseInrToPaise } from '../utils/inrPrice.ts';
import type { BillLineInput } from './types.ts';

export interface CartLine {
  localId: number;
  skuId: string;
  skuCode: string;
  productName: string;
  size: string | null;
  defaultSellingPrice: string;
  batchId: string | null;
  printedMrp: string | null;
  internalBarcode: string | null;
  batchLockedByTag: boolean;
  availableBatches: EligibleBatch[];
  quantityRaw: string;
  discountRaw: string;
  priceOverrideRaw: string;
}

export interface CartLineValidationError {
  quantity?: string;
  discount?: string;
  priceOverride?: string;
}

export interface ValidatedCartLineResult {
  valid: boolean;
  errors: CartLineValidationError;
  apiLine: BillLineInput | null;
}

export interface PriceTotalsSnapshot {
  subtotal: string;
  discountTotal: string;
  total: string;
}

export function generateBillIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bill-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function parsePositiveWholeQuantity(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 1 || num > 1_000_000) {
    return null;
  }
  return num;
}

const PERCENT_INPUT_PATTERN = /^\d{1,3}(?:\.\d{1,2})?$/;

export interface CartLineCalculation {
  quantity: number | null;
  unitPrice: string;
  unitPaise: number;
  lineSubtotalPaise: number;
  discountBps: number;
  discountPercentLabel: string | null;
  discountPaise: number;
  lineTotalPaise: number;
}

export interface CartSummaryCalculation {
  lines: CartLineCalculation[];
  subtotalPaise: number;
  discountTotalPaise: number;
  totalPaise: number;
}

export function parseDiscountPercentBps(
  raw: string,
): { ok: true; bps: number; label: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, bps: 0, label: null };
  }
  if (!PERCENT_INPUT_PATTERN.test(trimmed)) {
    return {
      ok: false,
      error: 'Enter a discount percentage between 0 and 100 (for example, 10 or 12.5).',
    };
  }
  const [rawInt, rawDec = ''] = trimmed.split('.');
  const intNum = Number(rawInt);
  const decNum = Number(rawDec.padEnd(2, '0'));
  const bps = intNum * 100 + decNum;
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10_000) {
    return {
      ok: false,
      error: 'Discount percentage must be between 0% and 100%.',
    };
  }
  if (bps === 0) {
    return { ok: true, bps: 0, label: null };
  }
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  const label =
    frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}%`;
  return { ok: true, bps, label };
}

export function computeDiscountPaiseFromBps(lineSubtotalPaise: number, discountBps: number): number {
  if (lineSubtotalPaise <= 0 || discountBps <= 0) {
    return 0;
  }
  return Math.round((lineSubtotalPaise * discountBps) / 10_000);
}

export function computeLineCalculation(line: CartLine): CartLineCalculation {
  const qty = parsePositiveWholeQuantity(line.quantityRaw);
  const effectiveQty = qty ?? 0;

  const defaultNormalized = normalizeInrPriceInput(line.defaultSellingPrice);
  const defaultPrice = defaultNormalized.ok ? defaultNormalized.value : '0.00';

  const priceInput = line.priceOverrideRaw.trim();
  const parsedPrice = priceInput ? normalizeInrPriceInput(priceInput) : null;
  const unitPrice = parsedPrice && parsedPrice.ok ? parsedPrice.value : defaultPrice;
  const unitPaise = parseInrToPaise(unitPrice) ?? 0;

  const lineSubtotalPaise = effectiveQty * unitPaise;
  const discountResult = parseDiscountPercentBps(line.discountRaw);
  const discountBps = discountResult.ok ? discountResult.bps : 0;
  const discountPercentLabel = discountResult.ok ? discountResult.label : null;
  const discountPaise = computeDiscountPaiseFromBps(lineSubtotalPaise, discountBps);
  const lineTotalPaise = Math.max(0, lineSubtotalPaise - discountPaise);

  return {
    quantity: qty,
    unitPrice,
    unitPaise,
    lineSubtotalPaise,
    discountBps,
    discountPercentLabel,
    discountPaise,
    lineTotalPaise,
  };
}

export function computeCartSummary(lines: readonly CartLine[]): CartSummaryCalculation {
  const lineCalcs = lines.map((line) => computeLineCalculation(line));
  let subtotalPaise = 0;
  let discountTotalPaise = 0;
  for (const calc of lineCalcs) {
    subtotalPaise += calc.lineSubtotalPaise;
    discountTotalPaise += calc.discountPaise;
  }
  return {
    lines: lineCalcs,
    subtotalPaise,
    discountTotalPaise,
    totalPaise: Math.max(0, subtotalPaise - discountTotalPaise),
  };
}

function normalizeOptionalPricingValue(
  raw: string,
  emptyDefault: string | null,
): { ok: true; value: string | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: emptyDefault };
  }
  const parsed = normalizeInrPriceInput(trimmed);
  if (!parsed.ok) {
    return { ok: false };
  }
  return { ok: true, value: parsed.value };
}

/**
 * Merges a scanned or picked item into an existing cart line only when
 * SKU, selected batchId, and pricing inputs (unit price and discount %) match.
 */
export function findMergeableCartLineIndex(
  lines: CartLine[],
  candidate: {
    skuId: string;
    batchId: string | null;
    discountPercent?: string | null;
    unitPriceOverride?: string | null;
  },
): number {
  const targetDiscount = candidate.discountPercent
    ? parseDiscountPercentBps(candidate.discountPercent)
    : { ok: true as const, bps: 0, label: null };
  const targetOverride = candidate.unitPriceOverride
    ? normalizeOptionalPricingValue(candidate.unitPriceOverride, null)
    : { ok: true as const, value: null };

  if (!targetDiscount.ok || !targetOverride.ok) {
    return -1;
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.skuId !== candidate.skuId) {
      continue;
    }
    if ((line.batchId ?? null) !== (candidate.batchId ?? null)) {
      continue;
    }

    const existingDiscount = parseDiscountPercentBps(line.discountRaw);
    const defaultPrice = normalizeInrPriceInput(line.defaultSellingPrice);
    const existingOverride = normalizeOptionalPricingValue(line.priceOverrideRaw, null);
    if (!existingDiscount.ok || !existingOverride.ok) {
      continue;
    }

    const effectiveExistingOverride =
      defaultPrice.ok && existingOverride.value === defaultPrice.value
        ? null
        : existingOverride.value;

    if (
      existingDiscount.bps === targetDiscount.bps &&
      effectiveExistingOverride === targetOverride.value
    ) {
      return i;
    }
  }

  return -1;
}

export function validateCartLine(line: CartLine): ValidatedCartLineResult {
  const errors: CartLineValidationError = {};
  const qty = parsePositiveWholeQuantity(line.quantityRaw);
  if (qty === null) {
    errors.quantity = 'Enter a whole quantity of 1 or more.';
  }

  const defaultNormalized = normalizeInrPriceInput(line.defaultSellingPrice);
  const defaultPrice = defaultNormalized.ok ? defaultNormalized.value : null;

  let overrideNormalized: string | null = null;
  const priceResult = normalizeInrPriceInput(line.priceOverrideRaw);
  if (!priceResult.ok) {
    errors.priceOverride = priceResult.error;
  } else if (defaultPrice === null || priceResult.value !== defaultPrice) {
    overrideNormalized = priceResult.value;
  }

  const discountResult = parseDiscountPercentBps(line.discountRaw);
  let discountAmountNormalized: string | null = null;
  if (!discountResult.ok) {
    errors.discount = discountResult.error;
  } else if (discountResult.bps > 0 && qty !== null && priceResult.ok) {
    const unitPaise = parseInrToPaise(priceResult.value);
    if (unitPaise !== null) {
      const discountPaise = computeDiscountPaiseFromBps(qty * unitPaise, discountResult.bps);
      if (discountPaise > 0) {
        discountAmountNormalized = formatPaiseToInr(discountPaise);
      }
    }
  }

  const valid = !errors.quantity && !errors.discount && !errors.priceOverride;
  return {
    valid,
    errors,
    apiLine:
      valid && qty !== null
        ? {
            skuId: line.skuId,
            quantity: qty,
            ...(line.batchId ? { batchId: line.batchId } : {}),
            ...(discountAmountNormalized !== null ? { discountAmount: discountAmountNormalized } : {}),
            ...(overrideNormalized !== null ? { unitPriceOverride: overrideNormalized } : {}),
          }
        : null,
  };
}

export function parseTotalsSnapshot(raw: unknown): PriceTotalsSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  if (
    typeof record.subtotal === 'string' &&
    typeof record.discountTotal === 'string' &&
    typeof record.total === 'string'
  ) {
    return {
      subtotal: record.subtotal,
      discountTotal: record.discountTotal,
      total: record.total,
    };
  }
  return null;
}
