import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isAbortError, isApiClientError } from '../api/errors.ts';
import { formatInrDisplay } from '../utils/inrPrice.ts';
import { EmployeeFormModal } from './components/EmployeeFormModal.tsx';
import { staffApi, type StaffApi } from './staffApi.ts';
import type { EmployeeDetail, EmployeeSummary } from './types.ts';
import '../catalog/ProductsPage.css';
import './Staff.css';

export interface EmployeesPageProps {
  api?: StaffApi;
}

const DEFAULT_PAGE_SIZE = 25;

type StatusFilter = 'active' | 'inactive' | 'all';

interface EmployeesQueryState {
  key: string;
  items: EmployeeSummary[];
  total: number;
  error: { message: string; requestId?: string | null } | null;
}

export function EmployeesPage({ api = staffApi }: EmployeesPageProps) {
  const navigate = useNavigate();
  const searchInputId = useId();
  const pageSizeId = useId();
  const tableHeadingId = useId();

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [refreshTick, setRefreshTick] = useState(0);

  const [queryState, setQueryState] = useState<EmployeesQueryState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    employee: EmployeeDetail | null;
    loadingEditId: string | null;
  }>({
    open: false,
    mode: 'create',
    employee: null,
    loadingEditId: null,
  });

  const requestSeqRef = useRef(0);

  useEffect(() => {
    document.title = 'Employees | Bagade Clothing';
  }, []);

  const activeParam = statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : null;

  const currentQueryKey = useMemo(
    () =>
      JSON.stringify({
        search: appliedSearch,
        active: activeParam,
        page,
        size: pageSize,
      }),
    [activeParam, appliedSearch, page, pageSize],
  );

  useEffect(() => {
    const controller = new AbortController();
    const requestSeq = ++requestSeqRef.current;

    async function load() {
      try {
        const result = await api.listEmployees(
          {
            search: appliedSearch || undefined,
            active: activeParam,
            page,
            size: pageSize,
          },
          controller.signal,
        );

        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) {
          return;
        }

        setQueryState({
          key: currentQueryKey,
          items: result.items,
          total: result.total,
          error: null,
        });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err) || requestSeq !== requestSeqRef.current) {
          return;
        }
        setQueryState((prev) => ({
          key: currentQueryKey,
          items: prev?.items ?? [],
          total: prev?.total ?? 0,
          error: isApiClientError(err)
            ? { message: err.message, requestId: err.requestId }
            : { message: 'Unable to load employees right now.' },
        }));
      }
    }

    void load();

    return () => {
      controller.abort();
    };
  }, [activeParam, api, appliedSearch, currentQueryKey, page, pageSize, refreshTick]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(0);
  };

  const handleOpenEdit = useCallback(
    async (employeeId: string) => {
      setModalState((prev) => ({ ...prev, loadingEditId: employeeId }));
      try {
        const detail = await api.getEmployee(employeeId);
        setModalState({
          open: true,
          mode: 'edit',
          employee: detail,
          loadingEditId: null,
        });
      } catch (err) {
        setModalState((prev) => ({ ...prev, loadingEditId: null }));
        setStatusMessage(
          isApiClientError(err) ? err.message : 'Unable to load employee details for editing.',
        );
      }
    },
    [api],
  );

  const items = queryState?.items ?? [];
  const total = queryState?.total ?? 0;
  const isInitialLoading = queryState === null;
  const isRefreshing = queryState !== null && queryState.key !== currentQueryKey;
  const error = queryState?.error ?? null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="staff-shell" aria-label="Shop Employees">
      <div className="products-header">
        <div className="products-header__title-group">
          <h2>Shop Employees</h2>
          <p className="products-header__subtitle">
            Track every employee’s personal details, salary, leaves, and payment history.
          </p>
        </div>

        <div className="products-header__actions">
          <Link to="/staff/accounts" className="btn-secondary">
            Manage Login Users
          </Link>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              setModalState({
                open: true,
                mode: 'create',
                employee: null,
                loadingEditId: null,
              })
            }
          >
            Add Employee
          </button>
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

      <div className="surface-card catalog-filters-card">
        <form className="catalog-filters-form" onSubmit={handleSearchSubmit}>
          <div className="catalog-filter-field catalog-filter-field--search">
            <label htmlFor={searchInputId} className="catalog-label">
              Search Employees
            </label>
            <input
              id={searchInputId}
              type="search"
              className="catalog-input"
              value={searchInput}
              placeholder="Name, phone, or designation…"
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <fieldset className="catalog-status-fieldset">
            <legend>Status</legend>
            <div className="status-radio-group">
              {(
                [
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                  { value: 'all', label: 'All' },
                ] as const
              ).map((option) => (
                <label key={option.value} className="status-radio-option">
                  <input
                    type="radio"
                    name="employeeStatusFilter"
                    value={option.value}
                    checked={statusFilter === option.value}
                    onChange={() => {
                      setStatusFilter(option.value);
                      setPage(0);
                    }}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="catalog-filter-actions">
            <button type="submit" className="btn-primary">
              Search
            </button>
            {appliedSearch ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                  setPage(0);
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </form>
      </div>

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
            {isInitialLoading
              ? 'Loading employees…'
              : `${total} ${total === 1 ? 'employee' : 'employees'} found`}
          </span>
          {isRefreshing ? <span className="catalog-refreshing">Refreshing…</span> : null}
        </div>

        {!isInitialLoading && items.length === 0 ? (
          <div className="catalog-empty-state">
            <p>
              {appliedSearch
                ? 'No employees matched your search criteria.'
                : 'No employees added yet. Add your first shop employee to track leaves and payments.'}
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                setModalState({
                  open: true,
                  mode: 'create',
                  employee: null,
                  loadingEditId: null,
                })
              }
            >
              Add Employee
            </button>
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
                  <th scope="col">Employee</th>
                  <th scope="col">Designation</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Joining Date</th>
                  <th scope="col">Monthly Salary</th>
                  <th scope="col">Login Access</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((emp) => (
                  <tr key={emp.employeeId}>
                    <th scope="row">
                      <Link to={`/staff/employees/${emp.employeeId}`}>{emp.fullName}</Link>
                    </th>
                    <td data-label="Designation">{emp.designation}</td>
                    <td data-label="Phone">{emp.phone}</td>
                    <td data-label="Joining Date">{emp.joiningDate}</td>
                    <td data-label="Monthly Salary" className="cell-num">
                      {formatInrDisplay(emp.monthlySalary)}
                    </td>
                    <td data-label="Login Access">
                      {emp.linkedUser ? (
                        <span
                          className={`sku-status-pill ${
                            emp.linkedUser.active
                              ? 'sku-status-pill--active'
                              : 'sku-status-pill--inactive'
                          }`}
                        >
                          @{emp.linkedUser.username}
                        </span>
                      ) : (
                        'No login'
                      )}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`sku-status-pill ${
                          emp.active ? 'sku-status-pill--active' : 'sku-status-pill--inactive'
                        }`}
                      >
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-label="Actions" className="cell-actions">
                      <div className="cell-actions__group">
                        <Link
                          to={`/staff/employees/${emp.employeeId}`}
                          className="btn-table-action"
                        >
                          View Details
                        </Link>
                        <button
                          type="button"
                          className="btn-table-action"
                          disabled={modalState.loadingEditId === emp.employeeId}
                          onClick={() => {
                            void handleOpenEdit(emp.employeeId);
                          }}
                        >
                          {modalState.loadingEditId === emp.employeeId ? 'Loading…' : 'Edit'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="catalog-pagination">
          <div className="catalog-filter-field">
            <label htmlFor={pageSizeId} className="catalog-label">
              Rows per page
            </label>
            <select
              id={pageSizeId}
              className="catalog-select"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
            >
              {[10, 25, 50].map((sizeOption) => (
                <option key={sizeOption} value={sizeOption}>
                  {sizeOption}
                </option>
              ))}
            </select>
          </div>

          <div className="catalog-pagination__controls">
            <button
              type="button"
              className="btn-secondary"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <button
              type="button"
              className="btn-secondary"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {modalState.open ? (
        <EmployeeFormModal
          key={`${modalState.mode}-${modalState.employee?.employeeId ?? 'new'}`}
          open={modalState.open}
          mode={modalState.mode}
          employee={modalState.employee}
          api={api}
          onClose={() =>
            setModalState({
              open: false,
              mode: 'create',
              employee: null,
              loadingEditId: null,
            })
          }
          onSaved={(saved, mode) => {
            setModalState({
              open: false,
              mode: 'create',
              employee: null,
              loadingEditId: null,
            });
            setRefreshTick((t) => t + 1);
            if (mode === 'create') {
              void navigate(`/staff/employees/${saved.employeeId}`);
            } else {
              setStatusMessage(`Updated details for ${saved.fullName}.`);
            }
          }}
        />
      ) : null}
    </section>
  );
}
