import { parseInrToPaise } from '../utils/inrPrice.ts';
import type { BillStatus } from './types.ts';

export interface BillStatusDisplay {
  label: string;
  symbol: string;
  variant: 'issued' | 'partial' | 'returned' | 'cancelled';
}

export function getBillStatusDisplay(
  status: BillStatus,
  balanceDue?: string | null,
): BillStatusDisplay {
  if (status === 'CANCELLED') {
    return { label: 'Cancelled', symbol: '✕', variant: 'cancelled' };
  }
  if (status === 'RETURNED') {
    return { label: 'Returned', symbol: '↺', variant: 'returned' };
  }
  if (balanceDue !== undefined && balanceDue !== null) {
    const duePaise = parseInrToPaise(balanceDue) ?? 0;
    if (duePaise > 0) {
      return { label: 'Pending', symbol: '◔', variant: 'partial' };
    }
    return { label: 'Paid', symbol: '✓', variant: 'issued' };
  }
  return status === 'PARTIALLY_RETURNED'
    ? { label: 'Pending', symbol: '◔', variant: 'partial' }
    : { label: 'Paid', symbol: '✓', variant: 'issued' };
}
