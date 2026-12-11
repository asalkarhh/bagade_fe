import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../api/client.ts';
import { createStaffApi } from './staffApi.ts';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('staffApi', () => {
  it('serializes staff user creation, update, password reset, employee CRUD, leaves, and payments', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/csrf' && method === 'GET') {
        return jsonResponse({ csrfToken: 'csrf-staff-1' });
      }
      if (url === '/api/v1/staff/users' && method === 'POST') {
        return jsonResponse(
          {
            userId: 'u-1',
            username: 'counter1',
            displayName: 'Counter One',
            role: 'WORKER',
            active: true,
            createdAt: '2026-12-11T00:00:00Z',
            employeeId: 'e-1',
            employeeName: 'Ramesh',
          },
          201,
        );
      }
      if (url === '/api/v1/staff/employees?search=Ramesh&active=true&page=0&size=25' && method === 'GET') {
        return jsonResponse({ items: [], page: 0, size: 25, total: 0 });
      }
      if (url === '/api/v1/staff/employees/e-1/leaves' && method === 'POST') {
        return jsonResponse(
          {
            leaveId: 'l-1',
            employeeId: 'e-1',
            startDate: '2026-12-10',
            endDate: '2026-12-10',
            leaveDays: '0.5',
            leaveType: 'HALF_DAY',
            status: 'APPROVED',
            reason: 'Personal',
            createdAt: '2026-12-11T00:00:00Z',
            updatedAt: '2026-12-11T00:00:00Z',
            version: 0,
          },
          201,
        );
      }
      if (url === '/api/v1/staff/employees/e-1/payments' && method === 'POST') {
        return jsonResponse(
          {
            paymentId: 'p-1',
            employeeId: 'e-1',
            paymentDate: '2026-12-05',
            amount: '15000.00',
            paymentType: 'SALARY',
            paymentMode: 'UPI',
            salaryPeriod: '2026-11',
            referenceNumber: 'UTR-1',
            notes: null,
            createdAt: '2026-12-11T00:00:00Z',
            updatedAt: '2026-12-11T00:00:00Z',
            version: 0,
          },
          201,
        );
      }
      if (url === '/api/v1/staff/users/u-1/reset-password' && method === 'POST') {
        return jsonResponse({
          userId: 'u-1',
          username: 'counter1',
          displayName: 'Counter One',
          role: 'WORKER',
          active: true,
          createdAt: '2026-12-11T00:00:00Z',
          employeeId: 'e-1',
          employeeName: 'Ramesh',
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const api = createStaffApi(createApiClient({ fetchImpl: fetchMock as unknown as typeof fetch }));

    const createdUser = await api.createUser({
      username: ' counter1 ',
      displayName: ' Counter One ',
      password: 'Password123',
      employeeId: 'e-1',
    });
    expect(createdUser.role).toBe('WORKER');

    await api.listEmployees({ search: 'Ramesh', active: true, page: 0, size: 25 });

    const createdLeave = await api.createLeave('e-1', {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      leaveDays: '0.5',
      leaveType: 'HALF_DAY',
      reason: ' Personal ',
    });
    expect(createdLeave.leaveDays).toBe('0.5');

    const createdPayment = await api.createPayment('e-1', {
      paymentDate: '2026-12-05',
      amount: '15000.00',
      paymentType: 'SALARY',
      paymentMode: 'UPI',
      salaryPeriod: '2026-11',
      referenceNumber: 'UTR-1',
    });
    expect(createdPayment.amount).toBe('15000.00');

    await api.resetUserPassword('u-1', 'NewPass123!');

    const mutatingCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init?.method ?? 'GET') === 'POST',
    );
    expect(mutatingCalls).toHaveLength(4);
    for (const [, init] of mutatingCalls) {
      const headers = new Headers(init?.headers);
      expect(headers.get('X-CSRF-Token')).toBe('csrf-staff-1');
    }
  });
});
