import { useEffect, useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { useOptionalSession } from '../../auth/useSession.ts';
import { billingApi } from '../../billing/billingApi.ts';
import type { Customer, PaymentMode } from '../../billing/types.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { staffApi } from '../../staff/staffApi.ts';
import type { EmployeeSummary } from '../../staff/types.ts';
import { formatInrDisplay, normalizeInrPriceInput, parseInrToPaise } from '../../utils/inrPrice.ts';
import { getShopLocalDateIso, isValidIsoDate } from '../../utils/shopDate.ts';
import type { ExpensesApi } from '../expensesApi.ts';
import {
  EXPENSE_RELATED_TO_LABELS,
  OPERATING_EXPENSE_CATEGORY_SUGGESTIONS,
  type Expense,
  type ExpenseRelatedToType,
  type UpdateExpenseInput,
} from '../types.ts';
import '../../catalog/ProductsPage.css';

export interface ExpenseFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  expense: Expense | null;
  presetCategory?: string;
  presetRelatedToType?: ExpenseRelatedToType;
  api: ExpensesApi;
  categorySuggestions?: readonly string[];
  onClose: () => void;
  onSaved: (expense: Expense, mode: 'create' | 'edit') => void;
  onRefreshList: () => Promise<readonly Expense[]>;
}

interface FormFieldErrors {
  expenseDate?: string;
  category?: string;
  amount?: string;
  relatedPartyName?: string;
  notes?: string;
}

export function ExpenseFormModal({
  open,
  mode,
  expense,
  presetCategory = '',
  presetRelatedToType = 'SHOP',
  api,
  categorySuggestions = OPERATING_EXPENSE_CATEGORY_SUGGESTIONS,
  onClose,
  onSaved,
  onRefreshList,
}: ExpenseFormModalProps) {
  const sessionCtx = useOptionalSession();
  const isOwner = sessionCtx?.session?.role === 'OWNER';

  const dateInputId = useId();
  const categoryInputId = useId();
  const categoryListId = useId();
  const amountInputId = useId();
  const employeeSelectId = useId();
  const customerSelectId = useId();
  const partyNameId = useId();
  const notesInputId = useId();

  const [expenseDate, setExpenseDate] = useState(() =>
    mode === 'edit' && expense ? expense.expenseDate : getShopLocalDateIso(),
  );
  const [category, setCategory] = useState(() =>
    mode === 'edit' && expense ? expense.category : presetCategory,
  );
  const [amount, setAmount] = useState(() => (mode === 'edit' && expense ? expense.amount : ''));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(() =>
    mode === 'edit' && expense ? expense.paymentMode : 'CASH',
  );
  const [relatedToType, setRelatedToType] = useState<ExpenseRelatedToType>(() =>
    mode === 'edit' && expense ? (expense.relatedToType ?? 'SHOP') : presetRelatedToType,
  );
  const [employeeId, setEmployeeId] = useState<string>(() =>
    mode === 'edit' && expense ? (expense.employeeId ?? '') : '',
  );
  const [customerId, setCustomerId] = useState<string>(() =>
    mode === 'edit' && expense ? (expense.customerId ?? '') : '',
  );
  const [relatedPartyName, setRelatedPartyName] = useState(() =>
    mode === 'edit' && expense ? (expense.relatedPartyName ?? '') : '',
  );
  const [notes, setNotes] = useState(() =>
    mode === 'edit' && expense ? (expense.notes ?? '') : '',
  );

  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [formError, setFormError] = useState<{
    tone: 'error' | 'warning';
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // When PATCH returns 409 STALE_VERSION, keep user's draft inputs and store refreshed server record here.
  const [staleServerExpense, setStaleServerExpense] = useState<Expense | null>(null);

  const activeServerBaseline = staleServerExpense ?? expense;

  const mergedCategoryOptions = Array.from(
    new Set([...OPERATING_EXPENSE_CATEGORY_SUGGESTIONS, ...categorySuggestions]),
  );

  useEffect(() => {
    if (!open || relatedToType !== 'STAFF' || !isOwner) {
      return;
    }
    const controller = new AbortController();
    staffApi
      .listEmployees({ active: true, page: 0, size: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setEmployees(res.items);
        }
      })
      .catch(() => {
        // Optional dropdown: manual name entry remains available.
      });
    return () => controller.abort();
  }, [isOwner, open, relatedToType]);

  useEffect(() => {
    if (!open || relatedToType !== 'CUSTOMER' || !sessionCtx?.session) {
      return;
    }
    const controller = new AbortController();
    billingApi
      .listCustomers({ page: 0, size: 50 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setCustomers(res.items);
        }
      })
      .catch(() => {
        // Optional dropdown: manual name entry remains available.
      });
    return () => controller.abort();
  }, [open, relatedToType, sessionCtx?.session]);

  const validateInputs = () => {
    const errors: FormFieldErrors = {};
    const trimmedDate = expenseDate.trim();
    const trimmedCategory = category.trim();
    const trimmedPartyName = relatedPartyName.trim();
    const trimmedNotes = notes.trim();

    if (!isValidIsoDate(trimmedDate)) {
      errors.expenseDate = 'Choose a valid expense date (YYYY-MM-DD).';
    }
    if (!trimmedCategory) {
      errors.category = 'Enter an operating expense category.';
    } else if (trimmedCategory.length > 100) {
      errors.category = 'Category must not exceed 100 characters.';
    }

    const priceResult = normalizeInrPriceInput(amount);
    if (!priceResult.ok) {
      errors.amount = priceResult.error;
    } else {
      const paise = parseInrToPaise(priceResult.value);
      if (paise === null || paise <= 0) {
        errors.amount = 'Expense amount must be greater than ₹0.00.';
      }
    }

    if (trimmedPartyName.length > 150) {
      errors.relatedPartyName = 'Person/name must not exceed 150 characters.';
    }

    if (trimmedNotes.length > 500) {
      errors.notes = 'Notes must not exceed 500 characters.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0 || !priceResult.ok) {
      return null;
    }

    return {
      expenseDate: trimmedDate,
      category: trimmedCategory,
      amount: priceResult.value,
      paymentMode,
      relatedToType,
      employeeId: relatedToType === 'STAFF' && employeeId ? employeeId : null,
      customerId: relatedToType === 'CUSTOMER' && customerId ? customerId : null,
      relatedPartyName: trimmedPartyName,
      notes: trimmedNotes,
    };
  };

  const applyServerValues = (serverRow: Expense) => {
    setExpenseDate(serverRow.expenseDate);
    setCategory(serverRow.category);
    setAmount(serverRow.amount);
    setPaymentMode(serverRow.paymentMode);
    setRelatedToType(serverRow.relatedToType ?? 'SHOP');
    setEmployeeId(serverRow.employeeId ?? '');
    setCustomerId(serverRow.customerId ?? '');
    setRelatedPartyName(serverRow.relatedPartyName ?? '');
    setNotes(serverRow.notes ?? '');
    setFieldErrors({});
    setFormError(null);
    setStaleServerExpense(serverRow);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const validated = validateInputs();
    if (!validated) {
      return;
    }

    setSubmitting(true);

    if (mode === 'create') {
      try {
        const payload: Parameters<ExpensesApi['createExpense']>[0] = {
          expenseDate: validated.expenseDate,
          category: validated.category,
          amount: validated.amount,
          paymentMode: validated.paymentMode,
          notes: validated.notes || null,
        };
        if (validated.relatedToType !== 'SHOP') {
          payload.relatedToType = validated.relatedToType;
          if (validated.relatedPartyName) {
            payload.relatedPartyName = validated.relatedPartyName;
          }
          if (validated.employeeId) {
            payload.employeeId = validated.employeeId;
          }
          if (validated.customerId) {
            payload.customerId = validated.customerId;
          }
        }
        const created = await api.createExpense(payload);
        onSaved(created, 'create');
      } catch (err) {
        if (
          isApiClientError(err) &&
          (err.kind === 'network' || err.kind === 'server' || err.retryable)
        ) {
          setFormError({
            tone: 'warning',
            message:
              'Connection interrupted while saving this expense. Because expense creation does not use an idempotency key, check the Expenses list before resubmitting to avoid a duplicate entry.',
            requestId: err.requestId,
          });
        } else if (isApiClientError(err)) {
          if (err.fieldErrors.length > 0) {
            const serverFieldErrors: FormFieldErrors = {};
            for (const item of err.fieldErrors) {
              if (item.field === 'expenseDate') serverFieldErrors.expenseDate = item.message;
              if (item.field === 'category') serverFieldErrors.category = item.message;
              if (item.field === 'amount') serverFieldErrors.amount = item.message;
              if (item.field === 'relatedPartyName') {
                serverFieldErrors.relatedPartyName = item.message;
              }
              if (item.field === 'notes') serverFieldErrors.notes = item.message;
            }
            setFieldErrors(serverFieldErrors);
          }
          setFormError({
            tone: 'error',
            message: err.message,
            requestId: err.requestId,
          });
        } else {
          setFormError({
            tone: 'warning',
            message:
              'Unable to confirm whether this expense was saved. Check the Expenses list before trying again.',
          });
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!activeServerBaseline) {
      setSubmitting(false);
      return;
    }

    const patchPayload: UpdateExpenseInput = {
      expectedVersion: activeServerBaseline.version,
    };
    if (validated.expenseDate !== activeServerBaseline.expenseDate) {
      patchPayload.expenseDate = validated.expenseDate;
    }
    if (validated.category !== activeServerBaseline.category) {
      patchPayload.category = validated.category;
    }
    if (validated.amount !== activeServerBaseline.amount) {
      patchPayload.amount = validated.amount;
    }
    if (validated.paymentMode !== activeServerBaseline.paymentMode) {
      patchPayload.paymentMode = validated.paymentMode;
    }
    if (validated.notes !== (activeServerBaseline.notes ?? '')) {
      patchPayload.notes = validated.notes;
    }
    if (validated.relatedToType !== (activeServerBaseline.relatedToType ?? 'SHOP')) {
      patchPayload.relatedToType = validated.relatedToType;
    }
    if (validated.relatedPartyName !== (activeServerBaseline.relatedPartyName ?? '')) {
      patchPayload.relatedPartyName = validated.relatedPartyName;
    }
    if ((validated.employeeId ?? '') !== (activeServerBaseline.employeeId ?? '')) {
      patchPayload.employeeId = validated.employeeId;
    }
    if ((validated.customerId ?? '') !== (activeServerBaseline.customerId ?? '')) {
      patchPayload.customerId = validated.customerId;
    }

    const hasChanges =
      patchPayload.expenseDate !== undefined ||
      patchPayload.category !== undefined ||
      patchPayload.amount !== undefined ||
      patchPayload.paymentMode !== undefined ||
      patchPayload.notes !== undefined ||
      patchPayload.relatedToType !== undefined ||
      patchPayload.relatedPartyName !== undefined ||
      patchPayload.employeeId !== undefined ||
      patchPayload.customerId !== undefined;

    if (!hasChanges) {
      setFormError({
        tone: 'error',
        message: 'Update at least one field (date, category, amount, payment mode, or notes) before saving.',
      });
      setSubmitting(false);
      return;
    }

    try {
      const updated = await api.updateExpense(activeServerBaseline.expenseId, patchPayload);
      onSaved(updated, 'edit');
    } catch (err) {
      if (isApiClientError(err) && err.code === 'STALE_VERSION') {
        try {
          const refreshedList = await onRefreshList();
          const latestRow =
            refreshedList.find((item) => item.expenseId === activeServerBaseline.expenseId) ?? null;
          setStaleServerExpense(latestRow);
          setFormError({
            tone: 'warning',
            message: latestRow
              ? `Someone else updated this expense to v${latestRow.version} (${latestRow.expenseDate}, ${latestRow.category}, ${formatInrDisplay(latestRow.amount)}, ${latestRow.paymentMode}). Your draft edits have been kept—review and click Save Changes to overwrite.`
              : 'This expense was modified by another request. Latest list values were reloaded; review before saving again.',
            requestId: err.requestId,
          });
        } catch {
          setFormError({
            tone: 'warning',
            message:
              'This expense was updated elsewhere. Refresh the expenses list and review before saving again.',
            requestId: err.requestId,
          });
        }
      } else if (isApiClientError(err)) {
        if (err.fieldErrors.length > 0) {
          const serverFieldErrors: FormFieldErrors = {};
          for (const item of err.fieldErrors) {
            if (item.field === 'expenseDate') serverFieldErrors.expenseDate = item.message;
            if (item.field === 'category') serverFieldErrors.category = item.message;
            if (item.field === 'amount') serverFieldErrors.amount = item.message;
            if (item.field === 'relatedPartyName') {
              serverFieldErrors.relatedPartyName = item.message;
            }
            if (item.field === 'notes') serverFieldErrors.notes = item.message;
          }
          setFieldErrors(serverFieldErrors);
        }
        setFormError({
          tone: 'error',
          message: err.message,
          requestId: err.requestId,
        });
      } else {
        setFormError({
          tone: 'error',
          message: 'Unable to update expense right now. Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={mode === 'create' ? 'Record Daily / Operating Expense' : 'Edit Operating Expense'}
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        <p className="catalog-field-hint">
          Log daily shop costs like staff tea/snacks, customer refreshments, water, transport, or
          rent and utilities.
        </p>

        <fieldset className="catalog-status-fieldset">
          <legend>Related To</legend>
          <div className="status-radio-group">
            {(['SHOP', 'STAFF', 'CUSTOMER'] as const).map((optionType) => (
              <label key={optionType} className="status-radio-option">
                <input
                  type="radio"
                  name="expenseRelatedToType"
                  value={optionType}
                  checked={relatedToType === optionType}
                  disabled={submitting}
                  onChange={() => {
                    setRelatedToType(optionType);
                    if (optionType !== 'STAFF') {
                      setEmployeeId('');
                    }
                    if (optionType !== 'CUSTOMER') {
                      setCustomerId('');
                    }
                  }}
                />
                {EXPENSE_RELATED_TO_LABELS[optionType]}
              </label>
            ))}
          </div>
        </fieldset>

        {relatedToType === 'STAFF' && isOwner && employees.length > 0 ? (
          <div className="catalog-field">
            <label htmlFor={employeeSelectId} className="catalog-label">
              Staff / Employee (optional)
            </label>
            <select
              id={employeeSelectId}
              className="catalog-select"
              value={employeeId}
              disabled={submitting}
              onChange={(event) => {
                const nextId = event.target.value;
                setEmployeeId(nextId);
                const selected = employees.find((item) => item.employeeId === nextId);
                if (selected) {
                  setRelatedPartyName(selected.fullName);
                }
              }}
            >
              <option value="">All staff / specify name below</option>
              {employees.map((emp) => (
                <option key={emp.employeeId} value={emp.employeeId}>
                  {emp.fullName} ({emp.designation})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {relatedToType === 'CUSTOMER' && customers.length > 0 ? (
          <div className="catalog-field">
            <label htmlFor={customerSelectId} className="catalog-label">
              Customer (optional)
            </label>
            <select
              id={customerSelectId}
              className="catalog-select"
              value={customerId}
              disabled={submitting}
              onChange={(event) => {
                const nextId = event.target.value;
                setCustomerId(nextId);
                const selected = customers.find((item) => item.customerId === nextId);
                if (selected) {
                  setRelatedPartyName(selected.name);
                }
              }}
            >
              <option value="">Walk-in / specify customer name below</option>
              {customers.map((cust) => (
                <option key={cust.customerId} value={cust.customerId}>
                  {cust.name} {cust.contact ? `(${cust.contact})` : ''}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {relatedToType !== 'SHOP' ? (
          <div className="catalog-field">
            <label htmlFor={partyNameId} className="catalog-label">
              {relatedToType === 'STAFF'
                ? 'Staff Name / Group (optional)'
                : 'Customer Name / Detail (optional)'}
            </label>
            <input
              id={partyNameId}
              type="text"
              className="catalog-input"
              value={relatedPartyName}
              disabled={submitting}
              placeholder={
                relatedToType === 'STAFF'
                  ? 'e.g. Ramesh, Counter Staff'
                  : 'e.g. Walk-in Customer, Wedding Party'
              }
              aria-invalid={fieldErrors.relatedPartyName ? 'true' : undefined}
              onChange={(event) => {
                setRelatedPartyName(event.target.value);
                setFieldErrors((prev) => ({ ...prev, relatedPartyName: undefined }));
              }}
            />
            {fieldErrors.relatedPartyName ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.relatedPartyName}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="catalog-field">
          <label htmlFor={dateInputId} className="catalog-label">
            Expense Date
          </label>
          <input
            id={dateInputId}
            type="date"
            className="catalog-input"
            value={expenseDate}
            disabled={submitting}
            aria-invalid={fieldErrors.expenseDate ? 'true' : undefined}
            onChange={(event) => {
              setExpenseDate(event.target.value);
              setFieldErrors((prev) => ({ ...prev, expenseDate: undefined }));
            }}
          />
          {fieldErrors.expenseDate ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.expenseDate}
            </p>
          ) : null}
        </div>

        <div className="catalog-field">
          <label htmlFor={categoryInputId} className="catalog-label">
            Category
          </label>
          <input
            id={categoryInputId}
            type="text"
            list={categoryListId}
            className="catalog-input"
            value={category}
            disabled={submitting}
            placeholder="e.g. Staff Tea & Snacks, Customer Tea & Refreshments"
            aria-invalid={fieldErrors.category ? 'true' : undefined}
            onChange={(event) => {
              setCategory(event.target.value);
              setFieldErrors((prev) => ({ ...prev, category: undefined }));
            }}
          />
          <datalist id={categoryListId}>
            {mergedCategoryOptions.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          {fieldErrors.category ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.category}
            </p>
          ) : null}
        </div>

        <div className="catalog-field">
          <label htmlFor={amountInputId} className="catalog-label">
            Amount (INR)
          </label>
          <input
            id={amountInputId}
            type="text"
            inputMode="decimal"
            className="catalog-input"
            value={amount}
            disabled={submitting}
            placeholder="e.g. 120.00"
            aria-invalid={fieldErrors.amount ? 'true' : undefined}
            onChange={(event) => {
              setAmount(event.target.value);
              setFieldErrors((prev) => ({ ...prev, amount: undefined }));
            }}
          />
          {fieldErrors.amount ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.amount}
            </p>
          ) : null}
        </div>

        <fieldset className="catalog-status-fieldset">
          <legend>Payment Mode</legend>
          <div className="status-radio-group">
            {(['CASH', 'UPI'] as const).map((optionMode) => (
              <label key={optionMode} className="status-radio-option">
                <input
                  type="radio"
                  name="expensePaymentMode"
                  value={optionMode}
                  checked={paymentMode === optionMode}
                  disabled={submitting}
                  onChange={() => setPaymentMode(optionMode)}
                />
                {optionMode}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="catalog-field">
          <label htmlFor={notesInputId} className="catalog-label">
            Notes (optional)
          </label>
          <textarea
            id={notesInputId}
            className="catalog-input"
            rows={3}
            value={notes}
            disabled={submitting}
            placeholder="Optional description (e.g. Morning & evening chai, biscuits)"
            aria-invalid={fieldErrors.notes ? 'true' : undefined}
            onChange={(event) => {
              setNotes(event.target.value);
              setFieldErrors((prev) => ({ ...prev, notes: undefined }));
            }}
          />
          {fieldErrors.notes ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.notes}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div
            className={`alert-banner ${
              formError.tone === 'warning' ? 'alert-banner--warning' : 'alert-banner--error'
            }`}
            role="alert"
          >
            <div className="alert-banner__content">
              <p>{formError.message}</p>
              {formError.requestId ? (
                <p className="alert-banner__meta">Request ID: {formError.requestId}</p>
              ) : null}
              {formError.tone === 'warning' && mode === 'create' ? (
                <div className="alert-banner__actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={submitting}
                    onClick={() => {
                      void onRefreshList().finally(() => onClose());
                    }}
                  >
                    Check Expenses List
                  </button>
                </div>
              ) : null}
              {staleServerExpense && mode === 'edit' ? (
                <div className="alert-banner__actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={submitting}
                    onClick={() => applyServerValues(staleServerExpense)}
                  >
                    Use Server Values
                  </button>
                </div>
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
                ? 'Save Expense'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
