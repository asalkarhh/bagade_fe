import { useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { normalizeInrPriceInput, parseInrToPaise } from '../../utils/inrPrice.ts';
import { getShopLocalDateIso, isValidIsoDate } from '../../utils/shopDate.ts';
import type { StaffApi } from '../staffApi.ts';
import {
  EMPLOYEE_PAYMENT_MODE_LABELS,
  EMPLOYEE_PAYMENT_TYPE_LABELS,
  type EmployeePayment,
  type EmployeePaymentMode,
  type EmployeePaymentType,
} from '../types.ts';
import '../../catalog/ProductsPage.css';
import '../Staff.css';

export interface PaymentFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  employeeId: string;
  defaultSalary?: string;
  payment: EmployeePayment | null;
  api: StaffApi;
  onClose: () => void;
  onSaved: (payment: EmployeePayment, mode: 'create' | 'edit') => void;
}

export function PaymentFormModal({
  open,
  mode,
  employeeId,
  defaultSalary,
  payment,
  api,
  onClose,
  onSaved,
}: PaymentFormModalProps) {
  const paymentDateId = useId();
  const amountId = useId();
  const paymentTypeId = useId();
  const paymentModeId = useId();
  const salaryPeriodId = useId();
  const referenceId = useId();
  const notesId = useId();

  const defaultDate = getShopLocalDateIso();
  const [paymentDate, setPaymentDate] = useState(() =>
    mode === 'edit' && payment ? payment.paymentDate : defaultDate,
  );
  const [amount, setAmount] = useState(() =>
    mode === 'edit' && payment ? payment.amount : (defaultSalary ?? ''),
  );
  const [paymentType, setPaymentType] = useState<EmployeePaymentType>(() =>
    mode === 'edit' && payment ? payment.paymentType : 'SALARY',
  );
  const [paymentMode, setPaymentMode] = useState<EmployeePaymentMode>(() =>
    mode === 'edit' && payment ? payment.paymentMode : 'CASH',
  );
  const [salaryPeriod, setSalaryPeriod] = useState(() =>
    mode === 'edit' && payment ? (payment.salaryPeriod ?? '') : defaultDate.slice(0, 7),
  );
  const [referenceNumber, setReferenceNumber] = useState(() =>
    mode === 'edit' && payment ? (payment.referenceNumber ?? '') : '',
  );
  const [notes, setNotes] = useState(() =>
    mode === 'edit' && payment ? (payment.notes ?? '') : '',
  );

  const [fieldErrors, setFieldErrors] = useState<{
    paymentDate?: string;
    amount?: string;
    notes?: string;
  }>({});
  const [formError, setFormError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: typeof fieldErrors = {};
    const trimmedDate = paymentDate.trim();
    if (!isValidIsoDate(trimmedDate)) {
      errors.paymentDate = 'Choose a valid payment date (YYYY-MM-DD).';
    }

    const amountResult = normalizeInrPriceInput(amount);
    if (!amountResult.ok) {
      errors.amount = amountResult.error;
    } else {
      const paise = parseInrToPaise(amountResult.value);
      if (paise === null || paise <= 0) {
        errors.amount = 'Payment amount must be greater than ₹0.00.';
      }
    }

    if (notes.trim().length > 500) {
      errors.notes = 'Notes must not exceed 500 characters.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0 || !amountResult.ok) {
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await api.createPayment(employeeId, {
          paymentDate: trimmedDate,
          amount: amountResult.value,
          paymentType,
          paymentMode,
          salaryPeriod: salaryPeriod.trim() || null,
          referenceNumber: referenceNumber.trim() || null,
          notes: notes.trim() || null,
        });
        onSaved(created, 'create');
      } else if (payment) {
        const updated = await api.updatePayment(employeeId, payment.paymentId, {
          expectedVersion: payment.version,
          paymentDate: trimmedDate,
          amount: amountResult.value,
          paymentType,
          paymentMode,
          salaryPeriod: salaryPeriod.trim(),
          referenceNumber: referenceNumber.trim(),
          notes: notes.trim(),
        });
        onSaved(updated, 'edit');
      }
    } catch (err) {
      if (isApiClientError(err)) {
        setFormError({ message: err.message, requestId: err.requestId });
      } else {
        setFormError({ message: 'Unable to save payment record right now.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={mode === 'create' ? 'Record Employee Payment' : 'Edit Payment Record'}
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="staff-form-grid">
          <div className="catalog-field">
            <label htmlFor={paymentDateId} className="catalog-label">
              Payment Date
            </label>
            <input
              id={paymentDateId}
              type="date"
              className="catalog-input"
              value={paymentDate}
              disabled={submitting}
              autoFocus
              aria-invalid={fieldErrors.paymentDate ? 'true' : undefined}
              onChange={(e) => {
                setPaymentDate(e.target.value);
                setFieldErrors((p) => ({ ...p, paymentDate: undefined }));
              }}
            />
            {fieldErrors.paymentDate ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.paymentDate}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={amountId} className="catalog-label">
              Amount (INR)
            </label>
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              className="catalog-input"
              value={amount}
              disabled={submitting}
              placeholder="e.g. 15000.00"
              aria-invalid={fieldErrors.amount ? 'true' : undefined}
              onChange={(e) => {
                setAmount(e.target.value);
                setFieldErrors((p) => ({ ...p, amount: undefined }));
              }}
            />
            {fieldErrors.amount ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.amount}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={paymentTypeId} className="catalog-label">
              Payment Type
            </label>
            <select
              id={paymentTypeId}
              className="catalog-select"
              value={paymentType}
              disabled={submitting}
              onChange={(e) => setPaymentType(e.target.value as EmployeePaymentType)}
            >
              {(Object.keys(EMPLOYEE_PAYMENT_TYPE_LABELS) as EmployeePaymentType[]).map((key) => (
                <option key={key} value={key}>
                  {EMPLOYEE_PAYMENT_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="catalog-field">
            <label htmlFor={paymentModeId} className="catalog-label">
              Payment Mode
            </label>
            <select
              id={paymentModeId}
              className="catalog-select"
              value={paymentMode}
              disabled={submitting}
              onChange={(e) => setPaymentMode(e.target.value as EmployeePaymentMode)}
            >
              {(Object.keys(EMPLOYEE_PAYMENT_MODE_LABELS) as EmployeePaymentMode[]).map((key) => (
                <option key={key} value={key}>
                  {EMPLOYEE_PAYMENT_MODE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="catalog-field">
            <label htmlFor={salaryPeriodId} className="catalog-label">
              Salary Period (optional)
            </label>
            <input
              id={salaryPeriodId}
              type="text"
              className="catalog-input"
              value={salaryPeriod}
              disabled={submitting}
              placeholder="e.g. 2026-12 or Dec 2026"
              onChange={(e) => setSalaryPeriod(e.target.value)}
            />
          </div>

          <div className="catalog-field">
            <label htmlFor={referenceId} className="catalog-label">
              Reference / UTR (optional)
            </label>
            <input
              id={referenceId}
              type="text"
              className="catalog-input"
              value={referenceNumber}
              disabled={submitting}
              placeholder="UPI or bank reference"
              onChange={(e) => setReferenceNumber(e.target.value)}
            />
          </div>
        </div>

        <div className="catalog-field">
          <label htmlFor={notesId} className="catalog-label">
            Notes (optional)
          </label>
          <textarea
            id={notesId}
            className="catalog-input"
            rows={2}
            value={notes}
            disabled={submitting}
            placeholder="Advance adjustment, overtime note, etc."
            aria-invalid={fieldErrors.notes ? 'true' : undefined}
            onChange={(e) => {
              setNotes(e.target.value);
              setFieldErrors((p) => ({ ...p, notes: undefined }));
            }}
          />
          {fieldErrors.notes ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.notes}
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
                ? 'Save Payment'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
