import { useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { getShopLocalDateIso, isValidIsoDate } from '../../utils/shopDate.ts';
import type { StaffApi } from '../staffApi.ts';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  type EmployeeLeave,
  type LeaveStatus,
  type LeaveType,
} from '../types.ts';
import '../../catalog/ProductsPage.css';
import '../Staff.css';

export interface LeaveFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  employeeId: string;
  leave: EmployeeLeave | null;
  api: StaffApi;
  onClose: () => void;
  onSaved: (leave: EmployeeLeave, mode: 'create' | 'edit') => void;
}

const LEAVE_DAYS_PATTERN = /^\d{1,3}(\.\d)?$/;

function computeInclusiveDays(start: string, end: string, leaveType: LeaveType): string {
  if (!isValidIsoDate(start) || !isValidIsoDate(end) || end < start) {
    return '';
  }
  if (leaveType === 'HALF_DAY' && start === end) {
    return '0.5';
  }
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  const diffDays = Math.round((endMs - startMs) / 86_400_000) + 1;
  return String(diffDays);
}

export function LeaveFormModal({
  open,
  mode,
  employeeId,
  leave,
  api,
  onClose,
  onSaved,
}: LeaveFormModalProps) {
  const startDateId = useId();
  const endDateId = useId();
  const leaveDaysId = useId();
  const leaveTypeId = useId();
  const statusId = useId();
  const reasonId = useId();

  const defaultDate = getShopLocalDateIso();
  const [startDate, setStartDate] = useState(() =>
    mode === 'edit' && leave ? leave.startDate : defaultDate,
  );
  const [endDate, setEndDate] = useState(() =>
    mode === 'edit' && leave ? leave.endDate : defaultDate,
  );
  const [leaveType, setLeaveType] = useState<LeaveType>(() =>
    mode === 'edit' && leave ? leave.leaveType : 'CASUAL',
  );
  const [leaveDays, setLeaveDays] = useState(() =>
    mode === 'edit' && leave ? leave.leaveDays : '1',
  );
  const [daysManuallyEdited, setDaysManuallyEdited] = useState(mode === 'edit');
  const [status, setStatus] = useState<LeaveStatus>(() =>
    mode === 'edit' && leave ? leave.status : 'APPROVED',
  );
  const [reason, setReason] = useState(() =>
    mode === 'edit' && leave ? (leave.reason ?? '') : '',
  );

  const [fieldErrors, setFieldErrors] = useState<{
    startDate?: string;
    endDate?: string;
    leaveDays?: string;
    reason?: string;
  }>({});
  const [formError, setFormError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const maybeSyncDays = (nextStart: string, nextEnd: string, nextType: LeaveType) => {
    if (!daysManuallyEdited) {
      const computed = computeInclusiveDays(nextStart, nextEnd, nextType);
      if (computed) {
        setLeaveDays(computed);
      }
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: typeof fieldErrors = {};
    const trimmedStart = startDate.trim();
    const trimmedEnd = endDate.trim();
    const trimmedDays = leaveDays.trim();

    if (!isValidIsoDate(trimmedStart)) {
      errors.startDate = 'Choose a valid start date.';
    }
    if (!isValidIsoDate(trimmedEnd)) {
      errors.endDate = 'Choose a valid end date.';
    } else if (isValidIsoDate(trimmedStart) && trimmedEnd < trimmedStart) {
      errors.endDate = 'End date must not be before start date.';
    }

    if (!LEAVE_DAYS_PATTERN.test(trimmedDays) || Number(trimmedDays) <= 0 || Number(trimmedDays) > 365) {
      errors.leaveDays = 'Enter leave days greater than 0 (e.g. 0.5, 1, 2).';
    }

    if (reason.trim().length > 500) {
      errors.reason = 'Reason must not exceed 500 characters.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await api.createLeave(employeeId, {
          startDate: trimmedStart,
          endDate: trimmedEnd,
          leaveDays: trimmedDays,
          leaveType,
          status,
          reason: reason.trim() || null,
        });
        onSaved(created, 'create');
      } else if (leave) {
        const updated = await api.updateLeave(employeeId, leave.leaveId, {
          expectedVersion: leave.version,
          startDate: trimmedStart,
          endDate: trimmedEnd,
          leaveDays: trimmedDays,
          leaveType,
          status,
          reason: reason.trim(),
        });
        onSaved(updated, 'edit');
      }
    } catch (err) {
      if (isApiClientError(err)) {
        setFormError({ message: err.message, requestId: err.requestId });
      } else {
        setFormError({ message: 'Unable to save leave record right now.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={mode === 'create' ? 'Record Employee Leave' : 'Edit Leave Record'}
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="staff-form-grid">
          <div className="catalog-field">
            <label htmlFor={startDateId} className="catalog-label">
              From Date
            </label>
            <input
              id={startDateId}
              type="date"
              className="catalog-input"
              value={startDate}
              disabled={submitting}
              autoFocus
              aria-invalid={fieldErrors.startDate ? 'true' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setStartDate(next);
                if (endDate < next) {
                  setEndDate(next);
                  maybeSyncDays(next, next, leaveType);
                } else {
                  maybeSyncDays(next, endDate, leaveType);
                }
                setFieldErrors((p) => ({ ...p, startDate: undefined }));
              }}
            />
            {fieldErrors.startDate ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.startDate}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={endDateId} className="catalog-label">
              To Date
            </label>
            <input
              id={endDateId}
              type="date"
              className="catalog-input"
              value={endDate}
              disabled={submitting}
              aria-invalid={fieldErrors.endDate ? 'true' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setEndDate(next);
                maybeSyncDays(startDate, next, leaveType);
                setFieldErrors((p) => ({ ...p, endDate: undefined }));
              }}
            />
            {fieldErrors.endDate ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.endDate}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={leaveTypeId} className="catalog-label">
              Leave Type
            </label>
            <select
              id={leaveTypeId}
              className="catalog-select"
              value={leaveType}
              disabled={submitting}
              onChange={(e) => {
                const nextType = e.target.value as LeaveType;
                setLeaveType(nextType);
                maybeSyncDays(startDate, endDate, nextType);
              }}
            >
              {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((key) => (
                <option key={key} value={key}>
                  {LEAVE_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="catalog-field">
            <label htmlFor={leaveDaysId} className="catalog-label">
              Leave Days
            </label>
            <input
              id={leaveDaysId}
              type="text"
              inputMode="decimal"
              className="catalog-input"
              value={leaveDays}
              disabled={submitting}
              placeholder="e.g. 1 or 0.5"
              aria-invalid={fieldErrors.leaveDays ? 'true' : undefined}
              onChange={(e) => {
                setDaysManuallyEdited(true);
                setLeaveDays(e.target.value);
                setFieldErrors((p) => ({ ...p, leaveDays: undefined }));
              }}
            />
            {fieldErrors.leaveDays ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.leaveDays}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={statusId} className="catalog-label">
              Status
            </label>
            <select
              id={statusId}
              className="catalog-select"
              value={status}
              disabled={submitting}
              onChange={(e) => setStatus(e.target.value as LeaveStatus)}
            >
              {(Object.keys(LEAVE_STATUS_LABELS) as LeaveStatus[]).map((key) => (
                <option key={key} value={key}>
                  {LEAVE_STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="catalog-field">
          <label htmlFor={reasonId} className="catalog-label">
            Reason / Notes (optional)
          </label>
          <textarea
            id={reasonId}
            className="catalog-input"
            rows={2}
            value={reason}
            disabled={submitting}
            placeholder="Reason for leave or owner remarks"
            aria-invalid={fieldErrors.reason ? 'true' : undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setFieldErrors((p) => ({ ...p, reason: undefined }));
            }}
          />
          {fieldErrors.reason ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.reason}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div className="alert-banner alert-banner--error" role="alert">
            <div className="alert-banner__content">
              <p>{formError.message}</p>
              {formError.requestId ? (
                <p className="alert-banner__meta">Request ID: {formError.requestId}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="catalog-modal-actions">
          <button type="button" className="btn-secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting
              ? 'Saving…'
              : mode === 'create'
                ? 'Save Leave'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
