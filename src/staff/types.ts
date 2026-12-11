import type { UserRole } from '../auth/types.ts';

export type LeaveType = 'CASUAL' | 'SICK' | 'PAID' | 'UNPAID' | 'HALF_DAY' | 'EMERGENCY';
export type LeaveStatus = 'APPROVED' | 'PENDING' | 'REJECTED';
export type EmployeePaymentType = 'SALARY' | 'ADVANCE' | 'BONUS' | 'REIMBURSEMENT' | 'OTHER';
export type EmployeePaymentMode = 'CASH' | 'UPI' | 'BANK_TRANSFER';

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  CASUAL: 'Casual Leave',
  SICK: 'Sick Leave',
  PAID: 'Paid Leave',
  UNPAID: 'Unpaid Leave',
  HALF_DAY: 'Half Day',
  EMERGENCY: 'Emergency Leave',
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  APPROVED: 'Approved',
  PENDING: 'Pending',
  REJECTED: 'Rejected',
};

export const EMPLOYEE_PAYMENT_TYPE_LABELS: Record<EmployeePaymentType, string> = {
  SALARY: 'Salary',
  ADVANCE: 'Advance',
  BONUS: 'Bonus',
  REIMBURSEMENT: 'Reimbursement',
  OTHER: 'Other',
};

export const EMPLOYEE_PAYMENT_MODE_LABELS: Record<EmployeePaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank Transfer',
};

export interface LinkedUserSummary {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
}

export interface StaffUserAccount {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  employeeId: string | null;
  employeeName: string | null;
}

export interface CreateStaffUserInput {
  username: string;
  displayName: string;
  password: string;
  active?: boolean;
  employeeId?: string | null;
}

export interface UpdateStaffUserInput {
  displayName?: string;
  active?: boolean;
  employeeId?: string | null;
  clearEmployeeLink?: boolean;
}

export interface EmployeeSummary {
  employeeId: string;
  fullName: string;
  phone: string;
  designation: string;
  joiningDate: string;
  leavingDate: string | null;
  monthlySalary: string;
  active: boolean;
  linkedUser: LinkedUserSummary | null;
  version: number;
}

export interface EmployeeDetail {
  employeeId: string;
  fullName: string;
  phone: string;
  alternatePhone: string | null;
  address: string | null;
  designation: string;
  joiningDate: string;
  leavingDate: string | null;
  monthlySalary: string;
  idProofType: string | null;
  idProofNumber: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  notes: string | null;
  active: boolean;
  linkedUser: LinkedUserSummary | null;
  totalApprovedLeaveDays: string;
  currentMonthApprovedLeaveDays: string;
  totalPaidAmount: string;
  currentMonthPaidAmount: string;
  lastPaymentDate: string | null;
  lastPaymentAmount: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface EmployeeSearchParams {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
}

export interface CreateEmployeeInput {
  fullName: string;
  phone: string;
  alternatePhone?: string | null;
  address?: string | null;
  designation: string;
  joiningDate: string;
  leavingDate?: string | null;
  monthlySalary: string;
  idProofType?: string | null;
  idProofNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  notes?: string | null;
  active?: boolean;
  userAccountId?: string | null;
}

export interface UpdateEmployeeInput {
  expectedVersion: number;
  fullName?: string;
  phone?: string;
  alternatePhone?: string | null;
  address?: string | null;
  designation?: string;
  joiningDate?: string;
  leavingDate?: string | null;
  clearLeavingDate?: boolean;
  monthlySalary?: string;
  idProofType?: string | null;
  idProofNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface EmployeeLeave {
  leaveId: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  leaveDays: string;
  leaveType: LeaveType;
  status: LeaveStatus;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface EmployeeLeaveSearchParams {
  from?: string;
  to?: string;
  leaveType?: LeaveType | '';
  status?: LeaveStatus | '';
  page: number;
  size: number;
}

export interface CreateEmployeeLeaveInput {
  startDate: string;
  endDate: string;
  leaveDays?: string | null;
  leaveType: LeaveType;
  status?: LeaveStatus;
  reason?: string | null;
}

export interface UpdateEmployeeLeaveInput {
  expectedVersion: number;
  startDate?: string;
  endDate?: string;
  leaveDays?: string;
  leaveType?: LeaveType;
  status?: LeaveStatus;
  reason?: string | null;
}

export interface EmployeePayment {
  paymentId: string;
  employeeId: string;
  paymentDate: string;
  amount: string;
  paymentType: EmployeePaymentType;
  paymentMode: EmployeePaymentMode;
  salaryPeriod: string | null;
  referenceNumber: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface EmployeePaymentSearchParams {
  from?: string;
  to?: string;
  paymentType?: EmployeePaymentType | '';
  page: number;
  size: number;
}

export interface CreateEmployeePaymentInput {
  paymentDate: string;
  amount: string;
  paymentType: EmployeePaymentType;
  paymentMode: EmployeePaymentMode;
  salaryPeriod?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
}

export interface UpdateEmployeePaymentInput {
  expectedVersion: number;
  paymentDate?: string;
  amount?: string;
  paymentType?: EmployeePaymentType;
  paymentMode?: EmployeePaymentMode;
  salaryPeriod?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
}
