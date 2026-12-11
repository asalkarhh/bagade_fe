import { useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import type { StaffApi } from '../staffApi.ts';
import type { EmployeeSummary, StaffUserAccount } from '../types.ts';
import '../../catalog/ProductsPage.css';
import '../Staff.css';

export interface StaffUserFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  user: StaffUserAccount | null;
  employees: readonly EmployeeSummary[];
  initialEmployeeId?: string | null;
  initialDisplayName?: string;
  api: StaffApi;
  onClose: () => void;
  onSaved: (user: StaffUserAccount, mode: 'create' | 'edit') => void;
}

interface FormFieldErrors {
  username?: string;
  displayName?: string;
  password?: string;
  employeeId?: string;
}

export function StaffUserFormModal({
  open,
  mode,
  user,
  employees,
  initialEmployeeId = null,
  initialDisplayName = '',
  api,
  onClose,
  onSaved,
}: StaffUserFormModalProps) {
  const usernameId = useId();
  const displayNameId = useId();
  const passwordId = useId();
  const employeeSelectId = useId();

  const [username, setUsername] = useState(() => (mode === 'edit' && user ? user.username : ''));
  const [displayName, setDisplayName] = useState(() =>
    mode === 'edit' && user ? user.displayName : initialDisplayName,
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [active, setActive] = useState(() => (mode === 'edit' && user ? user.active : true));
  const [employeeId, setEmployeeId] = useState(() =>
    mode === 'edit' && user ? (user.employeeId ?? '') : (initialEmployeeId ?? ''),
  );

  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [formError, setFormError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Only show employees that are either unlinked or already linked to this user
  const linkableEmployees = employees.filter(
    (emp) => !emp.linkedUser || (mode === 'edit' && user && emp.linkedUser.userId === user.userId),
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: FormFieldErrors = {};
    const trimmedUsername = username.trim();
    const trimmedDisplayName = displayName.trim();

    if (mode === 'create') {
      if (trimmedUsername.length < 3 || trimmedUsername.length > 100) {
        errors.username = 'Username must be between 3 and 100 characters.';
      } else if (/\s/.test(trimmedUsername)) {
        errors.username = 'Username must not contain spaces.';
      }
      if (password.length < 6 || password.length > 100) {
        errors.password = 'Password must be between 6 and 100 characters.';
      }
    }

    if (!trimmedDisplayName) {
      errors.displayName = 'Enter a display name.';
    } else if (trimmedDisplayName.length > 150) {
      errors.displayName = 'Display name must not exceed 150 characters.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await api.createUser({
          username: trimmedUsername,
          displayName: trimmedDisplayName,
          password,
          active,
          employeeId: employeeId || null,
        });
        onSaved(created, 'create');
      } else if (user) {
        const hadEmployee = Boolean(user.employeeId);
        const updated = await api.updateUser(user.userId, {
          displayName: trimmedDisplayName,
          active,
          employeeId: employeeId || undefined,
          clearEmployeeLink: hadEmployee && !employeeId ? true : undefined,
        });
        onSaved(updated, 'edit');
      }
    } catch (err) {
      if (isApiClientError(err)) {
        const nextErrors: FormFieldErrors = {};
        if (err.code === 'DUPLICATE_USERNAME') {
          nextErrors.username = err.message;
        }
        for (const item of err.fieldErrors) {
          if (item.field === 'username') nextErrors.username = item.message;
          if (item.field === 'displayName') nextErrors.displayName = item.message;
          if (item.field === 'password') nextErrors.password = item.message;
          if (item.field === 'employeeId') nextErrors.employeeId = item.message;
        }
        setFieldErrors(nextErrors);
        setFormError({ message: err.message, requestId: err.requestId });
      } else {
        setFormError({ message: 'Unable to save user account right now.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={
        mode === 'create'
          ? 'Create Billing & Stock Login User'
          : 'Edit Billing & Stock Login User'
      }
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="alert-banner alert-banner--info">
          <div className="alert-banner__content">
            <p>
              <strong>Role assigned:</strong> Staff (<code>WORKER</code>) — grants access to{' '}
              <strong>Billing, Customers, Products, Inventory, Stock Counts, and Daily Expenses</strong>{' '}
              while you are away. Purchases, Reports, What to Buy, and Staff remain restricted to
              Owner.
            </p>
          </div>
        </div>

        <div className="catalog-field">
          <label htmlFor={usernameId} className="catalog-label">
            Username
          </label>
          <input
            id={usernameId}
            type="text"
            className="catalog-input"
            value={username}
            disabled={submitting || mode === 'edit'}
            autoFocus={mode === 'create'}
            placeholder="e.g. counter1 or ramesh"
            autoComplete="off"
            aria-invalid={fieldErrors.username ? 'true' : undefined}
            onChange={(e) => {
              setUsername(e.target.value);
              setFieldErrors((p) => ({ ...p, username: undefined }));
            }}
          />
          {fieldErrors.username ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.username}
            </p>
          ) : null}
        </div>

        <div className="catalog-field">
          <label htmlFor={displayNameId} className="catalog-label">
            Display Name
          </label>
          <input
            id={displayNameId}
            type="text"
            className="catalog-input"
            value={displayName}
            disabled={submitting}
            autoFocus={mode === 'edit'}
            placeholder="Name shown on bills and header"
            aria-invalid={fieldErrors.displayName ? 'true' : undefined}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setFieldErrors((p) => ({ ...p, displayName: undefined }));
            }}
          />
          {fieldErrors.displayName ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.displayName}
            </p>
          ) : null}
        </div>

        {mode === 'create' ? (
          <div className="catalog-field">
            <label htmlFor={passwordId} className="catalog-label">
              Password
            </label>
            <div className="staff-password-row">
              <input
                id={passwordId}
                type={showPassword ? 'text' : 'password'}
                className="catalog-input"
                value={password}
                disabled={submitting}
                placeholder="Minimum 6 characters"
                autoComplete="new-password"
                aria-invalid={fieldErrors.password ? 'true' : undefined}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>
        ) : null}

        {linkableEmployees.length > 0 || employeeId ? (
          <div className="catalog-field">
            <label htmlFor={employeeSelectId} className="catalog-label">
              Link to Employee Profile (optional)
            </label>
            <select
              id={employeeSelectId}
              className="catalog-select"
              value={employeeId}
              disabled={submitting}
              aria-invalid={fieldErrors.employeeId ? 'true' : undefined}
              onChange={(e) => {
                const nextId = e.target.value;
                setEmployeeId(nextId);
                if (!displayName.trim() && nextId) {
                  const chosen = linkableEmployees.find((item) => item.employeeId === nextId);
                  if (chosen) {
                    setDisplayName(chosen.fullName);
                  }
                }
                setFieldErrors((p) => ({ ...p, employeeId: undefined }));
              }}
            >
              <option value="">No employee linked</option>
              {linkableEmployees.map((emp) => (
                <option key={emp.employeeId} value={emp.employeeId}>
                  {emp.fullName} ({emp.designation})
                </option>
              ))}
            </select>
            {fieldErrors.employeeId ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.employeeId}
              </p>
            ) : null}
          </div>
        ) : null}

        <label className="staff-checkbox-row">
          <input
            type="checkbox"
            checked={active}
            disabled={submitting}
            onChange={(e) => setActive(e.target.checked)}
          />
          Account active (can sign in)
        </label>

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
                ? 'Create User'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
