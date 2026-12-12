import type { UserRole } from '../auth/types.ts';
import type { PaymentMode } from '../billing/types.ts';

export type ExpenseRelatedToType = 'SHOP' | 'STAFF' | 'CUSTOMER';

export const EXPENSE_RELATED_TO_LABELS: Record<ExpenseRelatedToType, string> = {
  SHOP: 'Shop',
  STAFF: 'Staff',
  CUSTOMER: 'Customer',
};

export const OPERATING_EXPENSE_CATEGORY_SUGGESTIONS = [
  'Staff Tea & Snacks',
  'Customer Tea & Refreshments',
  'Drinking Water & Supplies',
  'Shop Cleaning',
  'Transport & Freight',
  'Packing Material',
  'Alteration & Tailoring',
  'Shop Maintenance',
  'Electricity',
  'Rent',
  'Internet & Phone',
  'Stationery',
] as const;

export interface DailyExpensePreset {
  id: string;
  label: string;
  category: string;
  relatedToType: ExpenseRelatedToType;
}

export const DAILY_EXPENSE_PRESETS: readonly DailyExpensePreset[] = [
  {
    id: 'staff-tea',
    label: '+ Staff Tea & Snacks',
    category: 'Staff Tea & Snacks',
    relatedToType: 'STAFF',
  },
  {
    id: 'customer-tea',
    label: '+ Customer Tea & Refreshments',
    category: 'Customer Tea & Refreshments',
    relatedToType: 'CUSTOMER',
  },
  {
    id: 'water-supplies',
    label: '+ Water & Shop Supplies',
    category: 'Drinking Water & Supplies',
    relatedToType: 'SHOP',
  },
  {
    id: 'transport',
    label: '+ Transport / Auto',
    category: 'Transport & Freight',
    relatedToType: 'SHOP',
  },
] as const;

export interface Expense {
  expenseId: string;
  expenseDate: string;
  category: string;
  amount: string;
  paymentMode: PaymentMode;
  notes: string | null;
  relatedToType?: ExpenseRelatedToType;
  relatedPartyName?: string | null;
  employeeId?: string | null;
  customerId?: string | null;
  createdByName?: string | null;
  createdByUsername?: string | null;
  createdByRole?: UserRole | null;
  version: number;
}

export interface ExpenseDailySummary {
  date: string;
  totalAmount: string;
  shopAmount: string;
  staffAmount: string;
  customerAmount: string;
  entryCount: number;
}

export interface ExpenseSearchParams {
  from?: string;
  to?: string;
  category?: string;
  relatedToType?: ExpenseRelatedToType | '';
  createdBy?: string;
  page: number;
  size: number;
}

export interface CreateExpenseInput {
  expenseDate: string;
  category: string;
  amount: string;
  paymentMode: PaymentMode;
  notes?: string | null;
  relatedToType?: ExpenseRelatedToType;
  relatedPartyName?: string | null;
  employeeId?: string | null;
  customerId?: string | null;
}

export interface UpdateExpenseInput {
  expectedVersion: number;
  expenseDate?: string;
  category?: string;
  amount?: string;
  paymentMode?: PaymentMode;
  notes?: string | null;
  relatedToType?: ExpenseRelatedToType;
  relatedPartyName?: string | null;
  employeeId?: string | null;
  customerId?: string | null;
}
