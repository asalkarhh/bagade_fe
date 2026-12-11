import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RequireAuth, RequireRole } from '../auth/RouteGuards.tsx';
import { SessionProvider } from '../auth/SessionContext.tsx';
import type { ApiClient } from '../api/client.ts';
import { EmployeesPage } from './EmployeesPage.tsx';
import { EmployeeDetailPage } from './EmployeeDetailPage.tsx';
import { StaffAccountsPage } from './StaffAccountsPage.tsx';
import { StaffLayout } from './StaffLayout.tsx';
import type { StaffApi } from './staffApi.ts';
import type {
  EmployeeDetail,
  EmployeeLeave,
  EmployeePayment,
  StaffUserAccount,
} from './types.ts';

function makeStubClient(role: 'OWNER' | 'WORKER'): ApiClient {
  return {
    get: vi.fn(async (path: string) => {
      if (path === '/auth/session') {
        return { userId: 'u-session', name: role === 'OWNER' ? 'Owner' : 'Worker', role };
      }
      return {};
    }),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    request: vi.fn(),
    getBlob: vi.fn(),
    ensureCsrfToken: vi.fn(),
    refreshCsrfToken: vi.fn(),
    clearCsrfToken: vi.fn(),
    hasCsrfToken: vi.fn(() => true),
    setUnauthorizedHandler: vi.fn(() => () => {}),
  } as unknown as ApiClient;
}

describe('Owner-only Staff & Employee Management UI', () => {
  it('blocks WORKER from accessing /staff routes with Access Denied', async () => {
    const client = makeStubClient('WORKER');

    render(
      <SessionProvider client={client}>
        <MemoryRouter initialEntries={['/staff']}>
          <Routes>
            <Route element={<RequireAuth />}>
              <Route element={<RequireRole allowedRoles={['OWNER']} moduleName="Staff" />}>
                <Route path="/staff" element={<StaffLayout />}>
                  <Route index element={<EmployeesPage />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(
      screen.getByText(/Staff is restricted to accounts with the OWNER role/i),
    ).toBeInTheDocument();
  });

  it('lets Owner view employee details, record leaves and payment history, and create billing/stock users', async () => {
    const user = userEvent.setup();
    const employeeDetail: EmployeeDetail = {
      employeeId: 'emp-1',
      fullName: 'Ramesh Kulkarni',
      phone: '9876543210',
      alternatePhone: '9988776655',
      address: 'Pune Shop Lane',
      designation: 'Billing Counter',
      joiningDate: '2025-04-01',
      leavingDate: null,
      monthlySalary: '15000.00',
      idProofType: 'Aadhaar',
      idProofNumber: 'XXXX-4321',
      emergencyContactName: 'Suresh',
      emergencyContactPhone: '9000011111',
      notes: 'Evening shift',
      active: true,
      linkedUser: null,
      totalApprovedLeaveDays: '1.0',
      currentMonthApprovedLeaveDays: '1.0',
      totalPaidAmount: '15000.00',
      currentMonthPaidAmount: '15000.00',
      lastPaymentDate: '2026-12-01',
      lastPaymentAmount: '15000.00',
      createdAt: '2025-04-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      version: 0,
    };

    const leaves: EmployeeLeave[] = [
      {
        leaveId: 'leave-1',
        employeeId: 'emp-1',
        startDate: '2026-12-03',
        endDate: '2026-12-03',
        leaveDays: '1.0',
        leaveType: 'CASUAL',
        status: 'APPROVED',
        reason: 'Family function',
        createdAt: '2026-12-03T00:00:00Z',
        updatedAt: '2026-12-03T00:00:00Z',
        version: 0,
      },
    ];

    const payments: EmployeePayment[] = [
      {
        paymentId: 'pay-1',
        employeeId: 'emp-1',
        paymentDate: '2026-12-01',
        amount: '15000.00',
        paymentType: 'SALARY',
        paymentMode: 'UPI',
        salaryPeriod: '2026-11',
        referenceNumber: 'UTR-77',
        notes: 'November salary',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        version: 0,
      },
    ];

    const users: StaffUserAccount[] = [
      {
        userId: 'owner-1',
        username: 'owner1',
        displayName: 'Shop Owner',
        role: 'OWNER',
        active: true,
        createdAt: '2025-01-01T00:00:00Z',
        employeeId: null,
        employeeName: null,
      },
    ];

    const mockApi: StaffApi = {
      listUsers: vi.fn(async () => [...users]),
      createUser: vi.fn(async (input) => {
        const created: StaffUserAccount = {
          userId: 'worker-new',
          username: input.username,
          displayName: input.displayName,
          role: 'WORKER',
          active: input.active ?? true,
          createdAt: '2026-12-11T00:00:00Z',
          employeeId: input.employeeId ?? null,
          employeeName: input.employeeId === 'emp-1' ? 'Ramesh Kulkarni' : null,
        };
        users.push(created);
        return created;
      }),
      updateUser: vi.fn(async (userId, input) => {
        const target = users.find((u) => u.userId === userId)!;
        if (input.active !== undefined) target.active = input.active;
        if (input.displayName !== undefined) target.displayName = input.displayName;
        return { ...target };
      }),
      resetUserPassword: vi.fn(async (userId) => users.find((u) => u.userId === userId)!),
      listEmployees: vi.fn(async () => ({
        items: [
          {
            employeeId: employeeDetail.employeeId,
            fullName: employeeDetail.fullName,
            phone: employeeDetail.phone,
            designation: employeeDetail.designation,
            joiningDate: employeeDetail.joiningDate,
            leavingDate: employeeDetail.leavingDate,
            monthlySalary: employeeDetail.monthlySalary,
            active: employeeDetail.active,
            linkedUser: employeeDetail.linkedUser,
            version: employeeDetail.version,
          },
        ],
        page: 0,
        size: 25,
        total: 1,
      })),
      getEmployee: vi.fn(async () => ({ ...employeeDetail })),
      createEmployee: vi.fn(async () => ({ ...employeeDetail })),
      updateEmployee: vi.fn(async () => ({ ...employeeDetail })),
      listLeaves: vi.fn(async () => ({ items: [...leaves], page: 0, size: 25, total: leaves.length })),
      createLeave: vi.fn(async (_empId, input) => {
        const created: EmployeeLeave = {
          leaveId: 'leave-2',
          employeeId: 'emp-1',
          startDate: input.startDate,
          endDate: input.endDate,
          leaveDays: input.leaveDays ?? '1.0',
          leaveType: input.leaveType,
          status: input.status ?? 'APPROVED',
          reason: input.reason ?? null,
          createdAt: '2026-12-11T00:00:00Z',
          updatedAt: '2026-12-11T00:00:00Z',
          version: 0,
        };
        leaves.unshift(created);
        return created;
      }),
      updateLeave: vi.fn(async () => leaves[0]),
      deleteLeave: vi.fn(async () => {}),
      listPayments: vi.fn(async () => ({
        items: [...payments],
        page: 0,
        size: 25,
        total: payments.length,
      })),
      createPayment: vi.fn(async (_empId, input) => {
        const created: EmployeePayment = {
          paymentId: 'pay-2',
          employeeId: 'emp-1',
          paymentDate: input.paymentDate,
          amount: input.amount,
          paymentType: input.paymentType,
          paymentMode: input.paymentMode,
          salaryPeriod: input.salaryPeriod ?? null,
          referenceNumber: input.referenceNumber ?? null,
          notes: input.notes ?? null,
          createdAt: '2026-12-11T00:00:00Z',
          updatedAt: '2026-12-11T00:00:00Z',
          version: 0,
        };
        payments.unshift(created);
        return created;
      }),
      updatePayment: vi.fn(async () => payments[0]),
      deletePayment: vi.fn(async () => {}),
    };

    render(
      <MemoryRouter initialEntries={['/staff']}>
        <Routes>
          <Route path="/staff" element={<StaffLayout />}>
            <Route index element={<EmployeesPage api={mockApi} />} />
            <Route path="employees/:employeeId" element={<EmployeeDetailPage api={mockApi} />} />
            <Route path="accounts" element={<StaffAccountsPage api={mockApi} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    // Employees table renders
    expect(await screen.findByText('Ramesh Kulkarni')).toBeInTheDocument();
    expect(screen.getByText('Billing Counter')).toBeInTheDocument();

    // Open Employee Detail
    await user.click(screen.getByRole('link', { name: 'View Details' }));
    expect(await screen.findByText(/XXXX-4321/)).toBeInTheDocument();

    // Switch to Leave History tab and record a new leave
    await user.click(screen.getByRole('tab', { name: /Leave History/i }));
    expect(screen.getByText('Family function')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record Leave' }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Reason/i), 'Medical checkup');
    await user.click(within(dialog).getByRole('button', { name: 'Save Leave' }));

    expect(await screen.findByText('Medical checkup')).toBeInTheDocument();

    // Switch to Payment History tab and record a bonus
    await user.click(screen.getByRole('tab', { name: /Payment History/i }));
    expect(screen.getByText(/November salary/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record Payment' }));

    const payDialog = screen.getByRole('dialog');
    const amountInput = within(payDialog).getByLabelText(/Amount \(INR\)/i);
    await user.clear(amountInput);
    await user.type(amountInput, '2000');
    await user.selectOptions(within(payDialog).getByLabelText(/Payment Type/i), 'BONUS');
    await user.click(within(payDialog).getByRole('button', { name: 'Save Payment' }));

    expect(await screen.findByText('₹2,000.00')).toBeInTheDocument();

    // Navigate to Billing & Stock Users and create a new WORKER login
    await user.click(screen.getByRole('link', { name: 'Billing & Stock Users' }));
    expect(await screen.findByText('Protected Owner Account')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Billing & Stock User' }));
    const userDialog = screen.getByRole('dialog');
    await user.type(within(userDialog).getByLabelText(/^Username/i), 'counter2');
    await user.type(within(userDialog).getByLabelText(/^Display Name/i), 'Evening Counter');
    await user.type(within(userDialog).getByLabelText(/^Password/i), 'Secret123!');
    await user.click(within(userDialog).getByRole('button', { name: 'Create User' }));

    expect(await screen.findByText('counter2')).toBeInTheDocument();
    expect(screen.getByText('Evening Counter')).toBeInTheDocument();
  }, 15000);

  it('allows creating a staff login username and password directly inside Add Shop Employee modal', async () => {
    const user = userEvent.setup();
    const createEmployee = vi.fn(async (input) => ({
      employeeId: 'emp-new',
      fullName: input.fullName,
      phone: input.phone,
      alternatePhone: null,
      address: null,
      designation: input.designation,
      joiningDate: input.joiningDate,
      leavingDate: null,
      monthlySalary: input.monthlySalary,
      idProofType: null,
      idProofNumber: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      notes: null,
      active: true,
      linkedUser: null,
      totalApprovedLeaveDays: '0.0',
      currentMonthApprovedLeaveDays: '0.0',
      totalPaidAmount: '0.00',
      currentMonthPaidAmount: '0.00',
      lastPaymentDate: null,
      lastPaymentAmount: null,
      createdAt: '2026-12-11T00:00:00Z',
      updatedAt: '2026-12-11T00:00:00Z',
      version: 0,
    }));
    const createUser = vi.fn(async (input) => ({
      userId: 'user-new',
      username: input.username,
      displayName: input.displayName,
      role: 'WORKER' as const,
      active: true,
      createdAt: '2026-12-11T00:00:00Z',
      employeeId: input.employeeId ?? null,
      employeeName: input.displayName,
    }));

    const mockApi: StaffApi = {
      listUsers: vi.fn(async () => []),
      createUser,
      updateUser: vi.fn(),
      resetUserPassword: vi.fn(),
      listEmployees: vi.fn(async () => ({ items: [], page: 0, size: 25, total: 0 })),
      getEmployee: vi.fn(async () => createEmployee.mock.results[0]?.value),
      createEmployee,
      updateEmployee: vi.fn(),
      listLeaves: vi.fn(async () => ({ items: [], page: 0, size: 25, total: 0 })),
      createLeave: vi.fn(),
      updateLeave: vi.fn(),
      deleteLeave: vi.fn(),
      listPayments: vi.fn(async () => ({ items: [], page: 0, size: 25, total: 0 })),
      createPayment: vi.fn(),
      updatePayment: vi.fn(),
      deletePayment: vi.fn(),
    };

    render(
      <MemoryRouter initialEntries={['/staff']}>
        <Routes>
          <Route path="/staff" element={<StaffLayout />}>
            <Route index element={<EmployeesPage api={mockApi} />} />
            <Route path="employees/:employeeId" element={<EmployeeDetailPage api={mockApi} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'Add Employee' }))[0]);
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText('Full Name'), 'Kiran Deshmukh');
    await user.type(within(dialog).getByLabelText('Designation / Role'), 'Billing Counter');
    await user.type(within(dialog).getByLabelText('Phone Number'), '9876501234');
    await user.type(within(dialog).getByLabelText('Monthly Salary (INR)'), '14000');

    await user.click(
      within(dialog).getByRole('checkbox', { name: /Also create username & password/i }),
    );
    await user.type(within(dialog).getByLabelText('Login Username'), 'kiran_counter');
    await user.type(within(dialog).getByLabelText('Login Password'), 'KiranPass123!');

    await user.click(within(dialog).getByRole('button', { name: 'Save Employee' }));

    expect(createEmployee).toHaveBeenCalledTimes(1);
    expect(createUser).toHaveBeenCalledWith({
      username: 'kiran_counter',
      displayName: 'Kiran Deshmukh',
      password: 'KiranPass123!',
      active: true,
      employeeId: 'emp-new',
    });
  }, 15000);
});
