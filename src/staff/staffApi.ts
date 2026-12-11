import { apiClient, type ApiClient } from '../api/client.ts';
import type { PagedResponse } from '../catalog/types.ts';
import type {
  CreateEmployeeInput,
  CreateEmployeeLeaveInput,
  CreateEmployeePaymentInput,
  CreateStaffUserInput,
  EmployeeDetail,
  EmployeeLeave,
  EmployeeLeaveSearchParams,
  EmployeePayment,
  EmployeePaymentSearchParams,
  EmployeeSearchParams,
  EmployeeSummary,
  StaffUserAccount,
  UpdateEmployeeInput,
  UpdateEmployeeLeaveInput,
  UpdateEmployeePaymentInput,
  UpdateStaffUserInput,
} from './types.ts';

function normalizeOptional(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function patchOptionalText(value: string | null | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value === null ? '' : value.trim();
}

export interface StaffApi {
  listUsers(signal?: AbortSignal): Promise<StaffUserAccount[]>;
  createUser(input: CreateStaffUserInput): Promise<StaffUserAccount>;
  updateUser(userId: string, input: UpdateStaffUserInput): Promise<StaffUserAccount>;
  resetUserPassword(userId: string, newPassword: string): Promise<StaffUserAccount>;

  listEmployees(
    params: EmployeeSearchParams,
    signal?: AbortSignal,
  ): Promise<PagedResponse<EmployeeSummary>>;
  getEmployee(employeeId: string, signal?: AbortSignal): Promise<EmployeeDetail>;
  createEmployee(input: CreateEmployeeInput): Promise<EmployeeDetail>;
  updateEmployee(employeeId: string, input: UpdateEmployeeInput): Promise<EmployeeDetail>;

  listLeaves(
    employeeId: string,
    params: EmployeeLeaveSearchParams,
    signal?: AbortSignal,
  ): Promise<PagedResponse<EmployeeLeave>>;
  createLeave(employeeId: string, input: CreateEmployeeLeaveInput): Promise<EmployeeLeave>;
  updateLeave(
    employeeId: string,
    leaveId: string,
    input: UpdateEmployeeLeaveInput,
  ): Promise<EmployeeLeave>;
  deleteLeave(employeeId: string, leaveId: string): Promise<void>;

  listPayments(
    employeeId: string,
    params: EmployeePaymentSearchParams,
    signal?: AbortSignal,
  ): Promise<PagedResponse<EmployeePayment>>;
  createPayment(employeeId: string, input: CreateEmployeePaymentInput): Promise<EmployeePayment>;
  updatePayment(
    employeeId: string,
    paymentId: string,
    input: UpdateEmployeePaymentInput,
  ): Promise<EmployeePayment>;
  deletePayment(employeeId: string, paymentId: string): Promise<void>;
}

export function createStaffApi(client: ApiClient = apiClient): StaffApi {
  return {
    async listUsers(signal?: AbortSignal): Promise<StaffUserAccount[]> {
      return client.get<StaffUserAccount[]>('/staff/users', { signal });
    },

    async createUser(input: CreateStaffUserInput): Promise<StaffUserAccount> {
      const body: Record<string, unknown> = {
        username: input.username.trim(),
        displayName: input.displayName.trim(),
        password: input.password,
      };
      if (input.active !== undefined) {
        body.active = input.active;
      }
      if (input.employeeId) {
        body.employeeId = input.employeeId;
      }
      return client.post<StaffUserAccount>('/staff/users', body);
    },

    async updateUser(userId: string, input: UpdateStaffUserInput): Promise<StaffUserAccount> {
      const body: Record<string, unknown> = {};
      if (input.displayName !== undefined) {
        body.displayName = input.displayName.trim();
      }
      if (input.active !== undefined) {
        body.active = input.active;
      }
      if (input.clearEmployeeLink) {
        body.clearEmployeeLink = true;
      } else if (input.employeeId !== undefined && input.employeeId !== null) {
        body.employeeId = input.employeeId;
      }
      return client.patch<StaffUserAccount>(
        `/staff/users/${encodeURIComponent(userId)}`,
        body,
      );
    },

    async resetUserPassword(userId: string, newPassword: string): Promise<StaffUserAccount> {
      return client.post<StaffUserAccount>(
        `/staff/users/${encodeURIComponent(userId)}/reset-password`,
        { newPassword },
      );
    },

    async listEmployees(
      params: EmployeeSearchParams,
      signal?: AbortSignal,
    ): Promise<PagedResponse<EmployeeSummary>> {
      const trimmedSearch = params.search?.trim();
      return client.get<PagedResponse<EmployeeSummary>>('/staff/employees', {
        query: {
          search: trimmedSearch || undefined,
          active:
            params.active === null || params.active === undefined
              ? undefined
              : params.active,
          page: params.page,
          size: params.size,
        },
        signal,
      });
    },

    async getEmployee(employeeId: string, signal?: AbortSignal): Promise<EmployeeDetail> {
      return client.get<EmployeeDetail>(
        `/staff/employees/${encodeURIComponent(employeeId)}`,
        { signal },
      );
    },

    async createEmployee(input: CreateEmployeeInput): Promise<EmployeeDetail> {
      const body: Record<string, unknown> = {
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        designation: input.designation.trim(),
        joiningDate: input.joiningDate.trim(),
        monthlySalary: input.monthlySalary.trim(),
        active: input.active ?? true,
      };
      const alternatePhone = normalizeOptional(input.alternatePhone);
      if (alternatePhone !== null) body.alternatePhone = alternatePhone;
      const address = normalizeOptional(input.address);
      if (address !== null) body.address = address;
      const leavingDate = normalizeOptional(input.leavingDate);
      if (leavingDate !== null) body.leavingDate = leavingDate;
      const idProofType = normalizeOptional(input.idProofType);
      if (idProofType !== null) body.idProofType = idProofType;
      const idProofNumber = normalizeOptional(input.idProofNumber);
      if (idProofNumber !== null) body.idProofNumber = idProofNumber;
      const emergencyContactName = normalizeOptional(input.emergencyContactName);
      if (emergencyContactName !== null) body.emergencyContactName = emergencyContactName;
      const emergencyContactPhone = normalizeOptional(input.emergencyContactPhone);
      if (emergencyContactPhone !== null) body.emergencyContactPhone = emergencyContactPhone;
      const notes = normalizeOptional(input.notes);
      if (notes !== null) body.notes = notes;
      if (input.userAccountId) body.userAccountId = input.userAccountId;

      return client.post<EmployeeDetail>('/staff/employees', body);
    },

    async updateEmployee(
      employeeId: string,
      input: UpdateEmployeeInput,
    ): Promise<EmployeeDetail> {
      const body: Record<string, unknown> = {
        expectedVersion: input.expectedVersion,
      };
      if (input.fullName !== undefined) body.fullName = input.fullName.trim();
      if (input.phone !== undefined) body.phone = input.phone.trim();
      if (input.alternatePhone !== undefined) {
        body.alternatePhone = patchOptionalText(input.alternatePhone);
      }
      if (input.address !== undefined) body.address = patchOptionalText(input.address);
      if (input.designation !== undefined) body.designation = input.designation.trim();
      if (input.joiningDate !== undefined) body.joiningDate = input.joiningDate.trim();
      if (input.clearLeavingDate) {
        body.clearLeavingDate = true;
      } else if (input.leavingDate !== undefined && input.leavingDate !== null) {
        body.leavingDate = input.leavingDate.trim();
      }
      if (input.monthlySalary !== undefined) body.monthlySalary = input.monthlySalary.trim();
      if (input.idProofType !== undefined) body.idProofType = patchOptionalText(input.idProofType);
      if (input.idProofNumber !== undefined) {
        body.idProofNumber = patchOptionalText(input.idProofNumber);
      }
      if (input.emergencyContactName !== undefined) {
        body.emergencyContactName = patchOptionalText(input.emergencyContactName);
      }
      if (input.emergencyContactPhone !== undefined) {
        body.emergencyContactPhone = patchOptionalText(input.emergencyContactPhone);
      }
      if (input.notes !== undefined) body.notes = patchOptionalText(input.notes);
      if (input.active !== undefined) body.active = input.active;

      return client.patch<EmployeeDetail>(
        `/staff/employees/${encodeURIComponent(employeeId)}`,
        body,
      );
    },

    async listLeaves(
      employeeId: string,
      params: EmployeeLeaveSearchParams,
      signal?: AbortSignal,
    ): Promise<PagedResponse<EmployeeLeave>> {
      return client.get<PagedResponse<EmployeeLeave>>(
        `/staff/employees/${encodeURIComponent(employeeId)}/leaves`,
        {
          query: {
            from: params.from?.trim() || undefined,
            to: params.to?.trim() || undefined,
            leaveType: params.leaveType || undefined,
            status: params.status || undefined,
            page: params.page,
            size: params.size,
          },
          signal,
        },
      );
    },

    async createLeave(
      employeeId: string,
      input: CreateEmployeeLeaveInput,
    ): Promise<EmployeeLeave> {
      const body: Record<string, unknown> = {
        startDate: input.startDate.trim(),
        endDate: input.endDate.trim(),
        leaveType: input.leaveType,
        status: input.status ?? 'APPROVED',
      };
      const leaveDays = normalizeOptional(input.leaveDays);
      if (leaveDays !== null) body.leaveDays = leaveDays;
      const reason = normalizeOptional(input.reason);
      if (reason !== null) body.reason = reason;

      return client.post<EmployeeLeave>(
        `/staff/employees/${encodeURIComponent(employeeId)}/leaves`,
        body,
      );
    },

    async updateLeave(
      employeeId: string,
      leaveId: string,
      input: UpdateEmployeeLeaveInput,
    ): Promise<EmployeeLeave> {
      const body: Record<string, unknown> = {
        expectedVersion: input.expectedVersion,
      };
      if (input.startDate !== undefined) body.startDate = input.startDate.trim();
      if (input.endDate !== undefined) body.endDate = input.endDate.trim();
      if (input.leaveDays !== undefined) body.leaveDays = input.leaveDays.trim();
      if (input.leaveType !== undefined) body.leaveType = input.leaveType;
      if (input.status !== undefined) body.status = input.status;
      if (input.reason !== undefined) body.reason = patchOptionalText(input.reason);

      return client.patch<EmployeeLeave>(
        `/staff/employees/${encodeURIComponent(employeeId)}/leaves/${encodeURIComponent(leaveId)}`,
        body,
      );
    },

    async deleteLeave(employeeId: string, leaveId: string): Promise<void> {
      await client.delete<void>(
        `/staff/employees/${encodeURIComponent(employeeId)}/leaves/${encodeURIComponent(leaveId)}`,
      );
    },

    async listPayments(
      employeeId: string,
      params: EmployeePaymentSearchParams,
      signal?: AbortSignal,
    ): Promise<PagedResponse<EmployeePayment>> {
      return client.get<PagedResponse<EmployeePayment>>(
        `/staff/employees/${encodeURIComponent(employeeId)}/payments`,
        {
          query: {
            from: params.from?.trim() || undefined,
            to: params.to?.trim() || undefined,
            paymentType: params.paymentType || undefined,
            page: params.page,
            size: params.size,
          },
          signal,
        },
      );
    },

    async createPayment(
      employeeId: string,
      input: CreateEmployeePaymentInput,
    ): Promise<EmployeePayment> {
      const body: Record<string, unknown> = {
        paymentDate: input.paymentDate.trim(),
        amount: input.amount.trim(),
        paymentType: input.paymentType,
        paymentMode: input.paymentMode,
      };
      const salaryPeriod = normalizeOptional(input.salaryPeriod);
      if (salaryPeriod !== null) body.salaryPeriod = salaryPeriod;
      const referenceNumber = normalizeOptional(input.referenceNumber);
      if (referenceNumber !== null) body.referenceNumber = referenceNumber;
      const notes = normalizeOptional(input.notes);
      if (notes !== null) body.notes = notes;

      return client.post<EmployeePayment>(
        `/staff/employees/${encodeURIComponent(employeeId)}/payments`,
        body,
      );
    },

    async updatePayment(
      employeeId: string,
      paymentId: string,
      input: UpdateEmployeePaymentInput,
    ): Promise<EmployeePayment> {
      const body: Record<string, unknown> = {
        expectedVersion: input.expectedVersion,
      };
      if (input.paymentDate !== undefined) body.paymentDate = input.paymentDate.trim();
      if (input.amount !== undefined) body.amount = input.amount.trim();
      if (input.paymentType !== undefined) body.paymentType = input.paymentType;
      if (input.paymentMode !== undefined) body.paymentMode = input.paymentMode;
      if (input.salaryPeriod !== undefined) {
        body.salaryPeriod = patchOptionalText(input.salaryPeriod);
      }
      if (input.referenceNumber !== undefined) {
        body.referenceNumber = patchOptionalText(input.referenceNumber);
      }
      if (input.notes !== undefined) body.notes = patchOptionalText(input.notes);

      return client.patch<EmployeePayment>(
        `/staff/employees/${encodeURIComponent(employeeId)}/payments/${encodeURIComponent(paymentId)}`,
        body,
      );
    },

    async deletePayment(employeeId: string, paymentId: string): Promise<void> {
      await client.delete<void>(
        `/staff/employees/${encodeURIComponent(employeeId)}/payments/${encodeURIComponent(paymentId)}`,
      );
    },
  };
}

export const staffApi = createStaffApi();
