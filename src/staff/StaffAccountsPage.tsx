import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { isAbortError, isApiClientError } from '../api/errors.ts';
import { ResetPasswordModal } from './components/ResetPasswordModal.tsx';
import { StaffUserFormModal } from './components/StaffUserFormModal.tsx';
import { staffApi, type StaffApi } from './staffApi.ts';
import type { EmployeeSummary, StaffUserAccount } from './types.ts';
import '../catalog/ProductsPage.css';
import './Staff.css';

export interface StaffAccountsPageProps {
  api?: StaffApi;
}

export function StaffAccountsPage({ api = staffApi }: StaffAccountsPageProps) {
  const tableHeadingId = useId();
  const [users, setUsers] = useState<StaffUserAccount[] | null>(null);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [error, setError] = useState<{ message: string; requestId?: string | null } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [userModal, setUserModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    user: StaffUserAccount | null;
  }>({ open: false, mode: 'create', user: null });

  const [resetModalUser, setResetModalUser] = useState<StaffUserAccount | null>(null);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Billing & Stock Users | Bagade Clothing';
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setError(null);
      try {
        const [loadedUsers, loadedEmployees] = await Promise.all([
          api.listUsers(controller.signal),
          api
            .listEmployees({ page: 0, size: 100 }, controller.signal)
            .then((res) => res.items)
            .catch(() => [] as EmployeeSummary[]),
        ]);
        if (controller.signal.aborted) {
          return;
        }
        setUsers(loadedUsers);
        setEmployees(loadedEmployees);
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(
          isApiClientError(err)
            ? { message: err.message, requestId: err.requestId }
            : { message: 'Unable to load login accounts right now.' },
        );
      }
    }

    void load();

    return () => {
      controller.abort();
    };
  }, [api, refreshTick]);

  const handleToggleActive = useCallback(
    async (user: StaffUserAccount) => {
      setTogglingUserId(user.userId);
      setStatusMessage(null);
      try {
        const updated = await api.updateUser(user.userId, { active: !user.active });
        setUsers((prev) =>
          prev ? prev.map((item) => (item.userId === updated.userId ? updated : item)) : prev,
        );
        setStatusMessage(
          `${updated.displayName} (@${updated.username}) is now ${
            updated.active ? 'active' : 'disabled'
          }.`,
        );
      } catch (err) {
        setStatusMessage(
          isApiClientError(err) ? err.message : 'Unable to update user status right now.',
        );
      } finally {
        setTogglingUserId(null);
      }
    },
    [api],
  );

  return (
    <section className="staff-shell" aria-label="Billing and Stock Login Accounts">
      <div className="products-header">
        <div className="products-header__title-group">
          <h2>Billing &amp; Stock Login Users</h2>
          <p className="products-header__subtitle">
            Create staff logins so trusted team members can handle counter billing and stock
            management while you are away from the shop.
          </p>
        </div>

        <div className="products-header__actions">
          <button
            type="button"
            className="btn-primary"
            onClick={() => setUserModal({ open: true, mode: 'create', user: null })}
          >
            Create Billing &amp; Stock User
          </button>
        </div>
      </div>

      <div className="alert-banner alert-banner--info">
        <div className="alert-banner__content">
          <p>
            <strong>Staff Account Permissions (WORKER):</strong> Can create &amp; print bills,
            manage customers, products, inventory (direct stock receipts, barcodes, stock counts),
            and daily expenses. Cannot view Purchases, Reports, What to Buy, or Owner-only Staff
            &amp; Employee records.
          </p>
        </div>
      </div>

      {statusMessage ? (
        <div className="alert-banner alert-banner--info" role="status">
          <div className="alert-banner__content">
            <p>{statusMessage}</p>
          </div>
          <button type="button" className="btn-secondary" onClick={() => setStatusMessage(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="alert-banner alert-banner--error" role="alert">
          <div className="alert-banner__content">
            <p>{error.message}</p>
            {error.requestId ? (
              <p className="alert-banner__meta">Request ID: {error.requestId}</p>
            ) : null}
            <div className="alert-banner__actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="surface-card catalog-results-card">
        <div className="catalog-results-bar">
          <span id={tableHeadingId} className="catalog-results-count">
            {users === null
              ? 'Loading login accounts…'
              : `${users.length} ${users.length === 1 ? 'account' : 'accounts'}`}
          </span>
        </div>

        {users !== null && users.length === 0 ? (
          <div className="catalog-empty-state">
            <p>No user accounts found.</p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableHeadingId}
            className="staff-table-wrapper"
          >
            <table className="catalog-table">
              <thead>
                <tr>
                  <th scope="col">Display Name</th>
                  <th scope="col">Username</th>
                  <th scope="col">Access Role</th>
                  <th scope="col">Linked Employee</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(users ?? []).map((user) => (
                  <tr key={user.userId}>
                    <th scope="row">{user.displayName}</th>
                    <td data-label="Username" className="cell-code">
                      <code>{user.username}</code>
                    </td>
                    <td data-label="Access Role">
                      <span
                        className={`staff-role-pill ${
                          user.role === 'OWNER'
                            ? 'staff-role-pill--owner'
                            : 'staff-role-pill--worker'
                        }`}
                      >
                        {user.role === 'OWNER' ? 'OWNER (Full Access)' : 'WORKER (Billing & Stock)'}
                      </span>
                    </td>
                    <td data-label="Linked Employee">
                      {user.employeeId && user.employeeName ? (
                        <Link to={`/staff/employees/${user.employeeId}`}>{user.employeeName}</Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`sku-status-pill ${
                          user.active ? 'sku-status-pill--active' : 'sku-status-pill--inactive'
                        }`}
                      >
                        {user.active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td data-label="Actions" className="cell-actions">
                      {user.role === 'WORKER' ? (
                        <div className="cell-actions__group">
                          <button
                            type="button"
                            className="btn-table-action"
                            onClick={() => setUserModal({ open: true, mode: 'edit', user })}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-table-action"
                            onClick={() => setResetModalUser(user)}
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            className={`btn-table-action ${
                              user.active ? 'btn-table-action--danger' : ''
                            }`}
                            disabled={togglingUserId === user.userId}
                            onClick={() => {
                              void handleToggleActive(user);
                            }}
                          >
                            {togglingUserId === user.userId
                              ? 'Updating…'
                              : user.active
                                ? 'Disable'
                                : 'Enable'}
                          </button>
                        </div>
                      ) : (
                        <span>Protected Owner Account</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {userModal.open ? (
        <StaffUserFormModal
          key={`${userModal.mode}-${userModal.user?.userId ?? 'new'}`}
          open={userModal.open}
          mode={userModal.mode}
          user={userModal.user}
          employees={employees}
          api={api}
          onClose={() => setUserModal({ open: false, mode: 'create', user: null })}
          onSaved={(saved, mode) => {
            setUserModal({ open: false, mode: 'create', user: null });
            setStatusMessage(
              mode === 'create'
                ? `Created billing & stock login user "${saved.username}" (${saved.displayName}).`
                : `Updated login user "${saved.username}".`,
            );
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : null}

      {resetModalUser ? (
        <ResetPasswordModal
          key={resetModalUser.userId}
          open={true}
          user={resetModalUser}
          api={api}
          onClose={() => setResetModalUser(null)}
          onSaved={(updated) => {
            setResetModalUser(null);
            setStatusMessage(`Password updated for "${updated.username}".`);
          }}
        />
      ) : null}
    </section>
  );
}
