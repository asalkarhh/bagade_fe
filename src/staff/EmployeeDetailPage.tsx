import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import { isAbortError, isApiClientError } from '../api/errors.ts';
import { formatInrDisplay } from '../utils/inrPrice.ts';
import { EmployeeFormModal } from './components/EmployeeFormModal.tsx';
import { LeaveFormModal } from './components/LeaveFormModal.tsx';
import { PaymentFormModal } from './components/PaymentFormModal.tsx';
import { StaffUserFormModal } from './components/StaffUserFormModal.tsx';
import { staffApi, type StaffApi } from './staffApi.ts';
import {
  EMPLOYEE_PAYMENT_MODE_LABELS,
  EMPLOYEE_PAYMENT_TYPE_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  type EmployeeDetail,
  type EmployeeLeave,
  type EmployeePayment,
  type EmployeePaymentType,
  type LeaveType,
} from './types.ts';
import '../catalog/ProductsPage.css';
import './Staff.css';

export interface EmployeeDetailPageProps {
  api?: StaffApi;
}

type DetailTab = 'details' | 'leaves' | 'payments';

const TAB_ORDER: readonly DetailTab[] = ['details', 'leaves', 'payments'];

export function EmployeeDetailPage({ api = staffApi }: EmployeeDetailPageProps) {
  const { employeeId } = useParams<{ employeeId: string }>();

  const detailsTabId = useId();
  const leavesTabId = useId();
  const paymentsTabId = useId();
  const leavesTableHeadingId = useId();
  const paymentsTableHeadingId = useId();
  const leaveFromId = useId();
  const leaveToId = useId();
  const leaveTypeFilterId = useId();
  const payFromId = useId();
  const payToId = useId();
  const payTypeFilterId = useId();

  const tabRefs = useRef<Record<DetailTab, HTMLButtonElement | null>>({
    details: null,
    leaves: null,
    payments: null,
  });

  const [activeTab, setActiveTab] = useState<DetailTab>('details');
  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [employeeError, setEmployeeError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Leave state
  const [leaveFromInput, setLeaveFromInput] = useState('');
  const [leaveToInput, setLeaveToInput] = useState('');
  const [leaveTypeInput, setLeaveTypeInput] = useState<LeaveType | ''>('');
  const [appliedLeaveFilters, setAppliedLeaveFilters] = useState<{
    from: string;
    to: string;
    leaveType: LeaveType | '';
  }>({ from: '', to: '', leaveType: '' });
  const [leaveFilterError, setLeaveFilterError] = useState<string | null>(null);
  const [leavePage, setLeavePage] = useState(0);
  const [leavesState, setLeavesState] = useState<{
    items: EmployeeLeave[];
    total: number;
    loading: boolean;
    error: string | null;
  }>({ items: [], total: 0, loading: true, error: null });

  // Payment state
  const [payFromInput, setPayFromInput] = useState('');
  const [payToInput, setPayToInput] = useState('');
  const [payTypeInput, setPayTypeInput] = useState<EmployeePaymentType | ''>('');
  const [appliedPayFilters, setAppliedPayFilters] = useState<{
    from: string;
    to: string;
    paymentType: EmployeePaymentType | '';
  }>({ from: '', to: '', paymentType: '' });
  const [payFilterError, setPayFilterError] = useState<string | null>(null);
  const [payPage, setPayPage] = useState(0);
  const [paymentsState, setPaymentsState] = useState<{
    items: EmployeePayment[];
    total: number;
    loading: boolean;
    error: string | null;
  }>({ items: [], total: 0, loading: true, error: null });

  // Modals & confirmations
  const [editEmployeeOpen, setEditEmployeeOpen] = useState(false);
  const [createLoginOpen, setCreateLoginOpen] = useState(false);
  const [leaveModal, setLeaveModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    leave: EmployeeLeave | null;
  }>({ open: false, mode: 'create', leave: null });
  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    payment: EmployeePayment | null;
  }>({ open: false, mode: 'create', payment: null });

  const [pendingDeleteLeaveId, setPendingDeleteLeaveId] = useState<string | null>(null);
  const [pendingDeletePaymentId, setPendingDeletePaymentId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!employeeId) return;
    const targetId = employeeId;
    const controller = new AbortController();

    async function fetchDetail() {
      try {
        const detail = await api.getEmployee(targetId, controller.signal);
        if (controller.signal.aborted) return;
        setEmployee(detail);
        setEmployeeError(null);
        document.title = `${detail.fullName} | Staff | Bagade Clothing`;
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        setEmployeeError(
          isApiClientError(err)
            ? { message: err.message, requestId: err.requestId }
            : { message: 'Unable to load employee details right now.' },
        );
      }
    }

    void fetchDetail();
    return () => controller.abort();
  }, [api, employeeId, refreshTick]);

  useEffect(() => {
    if (!employeeId) return;
    const controller = new AbortController();

    api
      .listLeaves(
        employeeId,
        {
          from: appliedLeaveFilters.from || undefined,
          to: appliedLeaveFilters.to || undefined,
          leaveType: appliedLeaveFilters.leaveType || undefined,
          page: leavePage,
          size: 25,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setLeavesState({ items: res.items, total: res.total, loading: false, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setLeavesState((prev) => ({
          ...prev,
          loading: false,
          error: isApiClientError(err) ? err.message : 'Unable to load leave records.',
        }));
      });

    return () => controller.abort();
  }, [api, appliedLeaveFilters, employeeId, leavePage, refreshTick]);

  useEffect(() => {
    if (!employeeId) return;
    const controller = new AbortController();

    api
      .listPayments(
        employeeId,
        {
          from: appliedPayFilters.from || undefined,
          to: appliedPayFilters.to || undefined,
          paymentType: appliedPayFilters.paymentType || undefined,
          page: payPage,
          size: 25,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setPaymentsState({ items: res.items, total: res.total, loading: false, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setPaymentsState((prev) => ({
          ...prev,
          loading: false,
          error: isApiClientError(err) ? err.message : 'Unable to load payment history.',
        }));
      });

    return () => controller.abort();
  }, [api, appliedPayFilters, employeeId, payPage, refreshTick]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: DetailTab) => {
    const idx = TAB_ORDER.indexOf(current);
    let nextTab: DetailTab | null = null;
    if (event.key === 'ArrowRight') {
      nextTab = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
    } else if (event.key === 'ArrowLeft') {
      nextTab = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    } else if (event.key === 'Home') {
      nextTab = TAB_ORDER[0];
    } else if (event.key === 'End') {
      nextTab = TAB_ORDER[TAB_ORDER.length - 1];
    }

    if (nextTab) {
      event.preventDefault();
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const handleLeaveFilterSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (leaveFromInput && leaveToInput && leaveFromInput > leaveToInput) {
      setLeaveFilterError('From date must not be after To date.');
      return;
    }
    setLeaveFilterError(null);
    setAppliedLeaveFilters({
      from: leaveFromInput,
      to: leaveToInput,
      leaveType: leaveTypeInput,
    });
    setLeavePage(0);
  };

  const handlePayFilterSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (payFromInput && payToInput && payFromInput > payToInput) {
      setPayFilterError('From date must not be after To date.');
      return;
    }
    setPayFilterError(null);
    setAppliedPayFilters({
      from: payFromInput,
      to: payToInput,
      paymentType: payTypeInput,
    });
    setPayPage(0);
  };

  const handleConfirmDeleteLeave = async (leaveId: string) => {
    if (!employeeId) return;
    setDeletingId(leaveId);
    try {
      await api.deleteLeave(employeeId, leaveId);
      setPendingDeleteLeaveId(null);
      setStatusMessage('Leave record deleted.');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setStatusMessage(
        isApiClientError(err) ? err.message : 'Unable to delete leave record right now.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDeletePayment = async (paymentId: string) => {
    if (!employeeId) return;
    setDeletingId(paymentId);
    try {
      await api.deletePayment(employeeId, paymentId);
      setPendingDeletePaymentId(null);
      setStatusMessage('Payment record deleted.');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setStatusMessage(
        isApiClientError(err) ? err.message : 'Unable to delete payment record right now.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  if (employeeError && !employee) {
    return (
      <section className="staff-shell">
        <div className="staff-breadcrumb">
          <Link to="/staff">Employees</Link>
          <span aria-hidden="true">/</span>
          <span>Employee Details</span>
        </div>
        <div className="alert-banner alert-banner--error" role="alert">
          <div className="alert-banner__content">
            <p>{employeeError.message}</p>
            {employeeError.requestId ? (
              <p className="alert-banner__meta">Request ID: {employeeError.requestId}</p>
            ) : null}
            <div className="alert-banner__actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                Retry
              </button>
              <Link to="/staff" className="btn-secondary">
                Back to Employees
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!employee) {
    return (
      <section className="staff-shell">
        <div className="surface-card">
          <p>Loading employee details…</p>
        </div>
      </section>
    );
  }

  const leaveTotalPages = Math.max(1, Math.ceil(leavesState.total / 25));
  const payTotalPages = Math.max(1, Math.ceil(paymentsState.total / 25));

  return (
    <section className="staff-shell" aria-label={`Employee ${employee.fullName}`}>
      <div className="staff-breadcrumb">
        <Link to="/staff">Employees</Link>
        <span aria-hidden="true">/</span>
        <span>{employee.fullName}</span>
      </div>

      <div className="products-header">
        <div className="products-header__title-group">
          <h2>{employee.fullName}</h2>
          <p className="products-header__subtitle">
            {employee.designation} • Joined {employee.joiningDate} •{' '}
            {employee.active ? 'Active' : 'Inactive'}
          </p>
        </div>

        <div className="products-header__actions">
          {!employee.linkedUser ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCreateLoginOpen(true)}
            >
              Create Billing &amp; Stock Login
            </button>
          ) : (
            <Link to="/staff/accounts" className="btn-secondary">
              Login: @{employee.linkedUser.username}
            </Link>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={() => setEditEmployeeOpen(true)}
          >
            Edit Basic Details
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

      <div className="staff-metrics-grid" aria-label="Employee summary metrics">
        <div className="staff-metric-card">
          <span className="staff-metric-card__label">Monthly Salary</span>
          <span className="staff-metric-card__value">
            {formatInrDisplay(employee.monthlySalary)}
          </span>
          <span className="staff-metric-card__hint">Base monthly pay</span>
        </div>

        <div className="staff-metric-card">
          <span className="staff-metric-card__label">Paid This Month</span>
          <span className="staff-metric-card__value">
            {formatInrDisplay(employee.currentMonthPaidAmount)}
          </span>
          <span className="staff-metric-card__hint">
            Total paid: {formatInrDisplay(employee.totalPaidAmount)}
          </span>
        </div>

        <div className="staff-metric-card">
          <span className="staff-metric-card__label">Leaves This Month</span>
          <span className="staff-metric-card__value">
            {employee.currentMonthApprovedLeaveDays} days
          </span>
          <span className="staff-metric-card__hint">
            All-time approved: {employee.totalApprovedLeaveDays} days
          </span>
        </div>

        <div className="staff-metric-card">
          <span className="staff-metric-card__label">Last Payment</span>
          <span className="staff-metric-card__value">
            {employee.lastPaymentAmount ? formatInrDisplay(employee.lastPaymentAmount) : '—'}
          </span>
          <span className="staff-metric-card__hint">
            {employee.lastPaymentDate ? `On ${employee.lastPaymentDate}` : 'No payments yet'}
          </span>
        </div>
      </div>

      <div className="surface-card catalog-results-card">
        <div className="staff-tablist" role="tablist" aria-label="Employee sections">
          <button
            ref={(el) => {
              tabRefs.current.details = el;
            }}
            id={detailsTabId}
            type="button"
            role="tab"
            className="staff-tab"
            aria-selected={activeTab === 'details'}
            tabIndex={activeTab === 'details' ? 0 : -1}
            onClick={() => setActiveTab('details')}
            onKeyDown={(e) => handleTabKeyDown(e, 'details')}
          >
            Basic Details
          </button>
          <button
            ref={(el) => {
              tabRefs.current.leaves = el;
            }}
            id={leavesTabId}
            type="button"
            role="tab"
            className="staff-tab"
            aria-selected={activeTab === 'leaves'}
            tabIndex={activeTab === 'leaves' ? 0 : -1}
            onClick={() => setActiveTab('leaves')}
            onKeyDown={(e) => handleTabKeyDown(e, 'leaves')}
          >
            Leave History ({leavesState.total})
          </button>
          <button
            ref={(el) => {
              tabRefs.current.payments = el;
            }}
            id={paymentsTabId}
            type="button"
            role="tab"
            className="staff-tab"
            aria-selected={activeTab === 'payments'}
            tabIndex={activeTab === 'payments' ? 0 : -1}
            onClick={() => setActiveTab('payments')}
            onKeyDown={(e) => handleTabKeyDown(e, 'payments')}
          >
            Payment History ({paymentsState.total})
          </button>
        </div>

        {/* Panel 1: Basic Details */}
        <div
          role="tabpanel"
          aria-labelledby={detailsTabId}
          hidden={activeTab !== 'details'}
        >
          <div className="staff-tabpanel-card">
            <div className="staff-inline-panel-header">
              <h3>Personal, Contact &amp; Employment Details</h3>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditEmployeeOpen(true)}
              >
                Edit Details
              </button>
            </div>

            <dl className="staff-detail-grid">
              <div className="staff-detail-item">
                <dt>Full Name</dt>
                <dd>{employee.fullName}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Designation</dt>
                <dd>{employee.designation}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Status</dt>
                <dd>{employee.active ? 'Active' : 'Inactive'}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Primary Phone</dt>
                <dd>{employee.phone}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Alternate Phone</dt>
                <dd>{employee.alternatePhone ?? '—'}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Monthly Salary</dt>
                <dd>{formatInrDisplay(employee.monthlySalary)}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Joining Date</dt>
                <dd>{employee.joiningDate}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>Leaving Date</dt>
                <dd>{employee.leavingDate ?? '—'}</dd>
              </div>
              <div className="staff-detail-item">
                <dt>ID Proof</dt>
                <dd>
                  {employee.idProofType || employee.idProofNumber
                    ? `${employee.idProofType ?? 'ID'}: ${employee.idProofNumber ?? '—'}`
                    : '—'}
                </dd>
              </div>
              <div className="staff-detail-item">
                <dt>Emergency Contact</dt>
                <dd>
                  {employee.emergencyContactName || employee.emergencyContactPhone
                    ? `${employee.emergencyContactName ?? 'Contact'} (${employee.emergencyContactPhone ?? '—'})`
                    : '—'}
                </dd>
              </div>
              <div className="staff-detail-item">
                <dt>Shop Billing &amp; Stock Login</dt>
                <dd>
                  {employee.linkedUser ? (
                    <span>
                      @{employee.linkedUser.username} ({employee.linkedUser.role},{' '}
                      {employee.linkedUser.active ? 'Active' : 'Disabled'})
                    </span>
                  ) : (
                    'No login account linked'
                  )}
                </dd>
              </div>
              <div className="staff-detail-item staff-detail-item--wide">
                <dt>Address</dt>
                <dd>{employee.address ?? '—'}</dd>
              </div>
              <div className="staff-detail-item staff-detail-item--wide">
                <dt>Owner Notes</dt>
                <dd>{employee.notes ?? '—'}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Panel 2: Leave History */}
        <div
          role="tabpanel"
          aria-labelledby={leavesTabId}
          hidden={activeTab !== 'leaves'}
        >
          <div className="staff-tabpanel-card">
            <div className="staff-inline-panel-header">
              <div>
                <h3 id={leavesTableHeadingId}>Leave History</h3>
                <p className="products-header__subtitle">
                  All leave dates, durations, leave types, and approval status.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setLeaveModal({ open: true, mode: 'create', leave: null })}
              >
                Record Leave
              </button>
            </div>

            <form className="catalog-filters-form" onSubmit={handleLeaveFilterSubmit}>
              <div className="catalog-filter-field">
                <label htmlFor={leaveFromId} className="catalog-label">
                  From
                </label>
                <input
                  id={leaveFromId}
                  type="date"
                  className="catalog-input"
                  value={leaveFromInput}
                  onChange={(e) => setLeaveFromInput(e.target.value)}
                />
              </div>
              <div className="catalog-filter-field">
                <label htmlFor={leaveToId} className="catalog-label">
                  To
                </label>
                <input
                  id={leaveToId}
                  type="date"
                  className="catalog-input"
                  value={leaveToInput}
                  onChange={(e) => setLeaveToInput(e.target.value)}
                />
              </div>
              <div className="catalog-filter-field">
                <label htmlFor={leaveTypeFilterId} className="catalog-label">
                  Leave Type
                </label>
                <select
                  id={leaveTypeFilterId}
                  className="catalog-select"
                  value={leaveTypeInput}
                  onChange={(e) => setLeaveTypeInput(e.target.value as LeaveType | '')}
                >
                  <option value="">All Types</option>
                  {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((key) => (
                    <option key={key} value={key}>
                      {LEAVE_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="catalog-filter-actions">
                <button type="submit" className="btn-secondary">
                  Apply Filter
                </button>
                {(appliedLeaveFilters.from ||
                  appliedLeaveFilters.to ||
                  appliedLeaveFilters.leaveType) && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setLeaveFromInput('');
                      setLeaveToInput('');
                      setLeaveTypeInput('');
                      setAppliedLeaveFilters({ from: '', to: '', leaveType: '' });
                      setLeaveFilterError(null);
                      setLeavePage(0);
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </form>

            {leaveFilterError ? (
              <p className="catalog-field-error" role="alert">
                {leaveFilterError}
              </p>
            ) : null}

            {leavesState.error ? (
              <div className="alert-banner alert-banner--error" role="alert">
                <div className="alert-banner__content">
                  <p>{leavesState.error}</p>
                </div>
              </div>
            ) : null}

            {!leavesState.loading && leavesState.items.length === 0 ? (
              <div className="catalog-empty-state">
                <p>No leave records found for this employee.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setLeaveModal({ open: true, mode: 'create', leave: null })}
                >
                  Record Leave
                </button>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={leavesTableHeadingId}
                className="staff-table-wrapper"
              >
                <table className="catalog-table">
                  <thead>
                    <tr>
                      <th scope="col">Dates</th>
                      <th scope="col">Days</th>
                      <th scope="col">Type</th>
                      <th scope="col">Status</th>
                      <th scope="col">Reason</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leavesState.items.map((leave) => (
                      <tr key={leave.leaveId}>
                        <th scope="row">
                          {leave.startDate === leave.endDate
                            ? leave.startDate
                            : `${leave.startDate} to ${leave.endDate}`}
                        </th>
                        <td data-label="Days" className="cell-num">
                          {leave.leaveDays}
                        </td>
                        <td data-label="Type">{LEAVE_TYPE_LABELS[leave.leaveType]}</td>
                        <td data-label="Status">
                          <span
                            className={`staff-leave-status-pill staff-leave-status-pill--${leave.status.toLowerCase()}`}
                          >
                            {LEAVE_STATUS_LABELS[leave.status]}
                          </span>
                        </td>
                        <td data-label="Reason">{leave.reason ?? '—'}</td>
                        <td data-label="Actions" className="cell-actions">
                          {pendingDeleteLeaveId === leave.leaveId ? (
                            <div className="cell-actions__group">
                              <button
                                type="button"
                                className="btn-table-action btn-table-action--danger"
                                disabled={deletingId === leave.leaveId}
                                onClick={() => {
                                  void handleConfirmDeleteLeave(leave.leaveId);
                                }}
                              >
                                {deletingId === leave.leaveId ? 'Deleting…' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                className="btn-table-action"
                                disabled={deletingId === leave.leaveId}
                                onClick={() => setPendingDeleteLeaveId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="cell-actions__group">
                              <button
                                type="button"
                                className="btn-table-action"
                                onClick={() =>
                                  setLeaveModal({ open: true, mode: 'edit', leave })
                                }
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-table-action btn-table-action--danger"
                                onClick={() => setPendingDeleteLeaveId(leave.leaveId)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {leaveTotalPages > 1 ? (
              <div className="catalog-pagination">
                <div className="catalog-pagination__controls">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={leavePage === 0}
                    onClick={() => setLeavePage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {leavePage + 1} of {leaveTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={leavePage + 1 >= leaveTotalPages}
                    onClick={() => setLeavePage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Panel 3: Payment History */}
        <div
          role="tabpanel"
          aria-labelledby={paymentsTabId}
          hidden={activeTab !== 'payments'}
        >
          <div className="staff-tabpanel-card">
            <div className="staff-inline-panel-header">
              <div>
                <h3 id={paymentsTableHeadingId}>Payment History</h3>
                <p className="products-header__subtitle">
                  Salary payouts, advances, bonuses, and reimbursements (visible only to Owner).
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setPaymentModal({ open: true, mode: 'create', payment: null })}
              >
                Record Payment
              </button>
            </div>

            <form className="catalog-filters-form" onSubmit={handlePayFilterSubmit}>
              <div className="catalog-filter-field">
                <label htmlFor={payFromId} className="catalog-label">
                  From
                </label>
                <input
                  id={payFromId}
                  type="date"
                  className="catalog-input"
                  value={payFromInput}
                  onChange={(e) => setPayFromInput(e.target.value)}
                />
              </div>
              <div className="catalog-filter-field">
                <label htmlFor={payToId} className="catalog-label">
                  To
                </label>
                <input
                  id={payToId}
                  type="date"
                  className="catalog-input"
                  value={payToInput}
                  onChange={(e) => setPayToInput(e.target.value)}
                />
              </div>
              <div className="catalog-filter-field">
                <label htmlFor={payTypeFilterId} className="catalog-label">
                  Payment Type
                </label>
                <select
                  id={payTypeFilterId}
                  className="catalog-select"
                  value={payTypeInput}
                  onChange={(e) => setPayTypeInput(e.target.value as EmployeePaymentType | '')}
                >
                  <option value="">All Types</option>
                  {(Object.keys(EMPLOYEE_PAYMENT_TYPE_LABELS) as EmployeePaymentType[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {EMPLOYEE_PAYMENT_TYPE_LABELS[key]}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div className="catalog-filter-actions">
                <button type="submit" className="btn-secondary">
                  Apply Filter
                </button>
                {(appliedPayFilters.from ||
                  appliedPayFilters.to ||
                  appliedPayFilters.paymentType) && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setPayFromInput('');
                      setPayToInput('');
                      setPayTypeInput('');
                      setAppliedPayFilters({ from: '', to: '', paymentType: '' });
                      setPayFilterError(null);
                      setPayPage(0);
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </form>

            {payFilterError ? (
              <p className="catalog-field-error" role="alert">
                {payFilterError}
              </p>
            ) : null}

            {paymentsState.error ? (
              <div className="alert-banner alert-banner--error" role="alert">
                <div className="alert-banner__content">
                  <p>{paymentsState.error}</p>
                </div>
              </div>
            ) : null}

            {!paymentsState.loading && paymentsState.items.length === 0 ? (
              <div className="catalog-empty-state">
                <p>No payments recorded yet for this employee.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setPaymentModal({ open: true, mode: 'create', payment: null })}
                >
                  Record Payment
                </button>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={paymentsTableHeadingId}
                className="staff-table-wrapper"
              >
                <table className="catalog-table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Type</th>
                      <th scope="col">Period</th>
                      <th scope="col">Mode</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Reference / Notes</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsState.items.map((payment) => (
                      <tr key={payment.paymentId}>
                        <th scope="row">{payment.paymentDate}</th>
                        <td data-label="Type">
                          {EMPLOYEE_PAYMENT_TYPE_LABELS[payment.paymentType]}
                        </td>
                        <td data-label="Period">{payment.salaryPeriod ?? '—'}</td>
                        <td data-label="Mode">
                          {EMPLOYEE_PAYMENT_MODE_LABELS[payment.paymentMode]}
                        </td>
                        <td data-label="Amount" className="cell-num">
                          {formatInrDisplay(payment.amount)}
                        </td>
                        <td data-label="Reference / Notes">
                          {[payment.referenceNumber, payment.notes].filter(Boolean).join(' — ') ||
                            '—'}
                        </td>
                        <td data-label="Actions" className="cell-actions">
                          {pendingDeletePaymentId === payment.paymentId ? (
                            <div className="cell-actions__group">
                              <button
                                type="button"
                                className="btn-table-action btn-table-action--danger"
                                disabled={deletingId === payment.paymentId}
                                onClick={() => {
                                  void handleConfirmDeletePayment(payment.paymentId);
                                }}
                              >
                                {deletingId === payment.paymentId ? 'Deleting…' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                className="btn-table-action"
                                disabled={deletingId === payment.paymentId}
                                onClick={() => setPendingDeletePaymentId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="cell-actions__group">
                              <button
                                type="button"
                                className="btn-table-action"
                                onClick={() =>
                                  setPaymentModal({ open: true, mode: 'edit', payment })
                                }
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-table-action btn-table-action--danger"
                                onClick={() => setPendingDeletePaymentId(payment.paymentId)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {payTotalPages > 1 ? (
              <div className="catalog-pagination">
                <div className="catalog-pagination__controls">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={payPage === 0}
                    onClick={() => setPayPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {payPage + 1} of {payTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={payPage + 1 >= payTotalPages}
                    onClick={() => setPayPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {editEmployeeOpen ? (
        <EmployeeFormModal
          key={`edit-${employee.employeeId}-${employee.version}`}
          open={true}
          mode="edit"
          employee={employee}
          api={api}
          onClose={() => setEditEmployeeOpen(false)}
          onSaved={(updated) => {
            setEditEmployeeOpen(false);
            setEmployee(updated);
            setStatusMessage(`Updated details for ${updated.fullName}.`);
          }}
        />
      ) : null}

      {createLoginOpen ? (
        <StaffUserFormModal
          key={`create-login-${employee.employeeId}`}
          open={true}
          mode="create"
          user={null}
          employees={[
            {
              employeeId: employee.employeeId,
              fullName: employee.fullName,
              phone: employee.phone,
              designation: employee.designation,
              joiningDate: employee.joiningDate,
              leavingDate: employee.leavingDate,
              monthlySalary: employee.monthlySalary,
              active: employee.active,
              linkedUser: employee.linkedUser,
              version: employee.version,
            },
          ]}
          initialEmployeeId={employee.employeeId}
          initialDisplayName={employee.fullName}
          api={api}
          onClose={() => setCreateLoginOpen(false)}
          onSaved={(createdUser) => {
            setCreateLoginOpen(false);
            setStatusMessage(
              `Created billing & stock login "@${createdUser.username}" for ${employee.fullName}.`,
            );
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : null}

      {leaveModal.open && employeeId ? (
        <LeaveFormModal
          key={`${leaveModal.mode}-${leaveModal.leave?.leaveId ?? 'new'}`}
          open={true}
          mode={leaveModal.mode}
          employeeId={employeeId}
          leave={leaveModal.leave}
          api={api}
          onClose={() => setLeaveModal({ open: false, mode: 'create', leave: null })}
          onSaved={(_, mode) => {
            setLeaveModal({ open: false, mode: 'create', leave: null });
            setStatusMessage(mode === 'create' ? 'Leave record added.' : 'Leave record updated.');
            setActiveTab('leaves');
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : null}

      {paymentModal.open && employeeId ? (
        <PaymentFormModal
          key={`${paymentModal.mode}-${paymentModal.payment?.paymentId ?? 'new'}`}
          open={true}
          mode={paymentModal.mode}
          employeeId={employeeId}
          defaultSalary={employee.monthlySalary}
          payment={paymentModal.payment}
          api={api}
          onClose={() => setPaymentModal({ open: false, mode: 'create', payment: null })}
          onSaved={(_, mode) => {
            setPaymentModal({ open: false, mode: 'create', payment: null });
            setStatusMessage(mode === 'create' ? 'Payment recorded.' : 'Payment record updated.');
            setActiveTab('payments');
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : null}
    </section>
  );
}
