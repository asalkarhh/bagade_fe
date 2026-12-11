import { useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import type { StaffApi } from '../staffApi.ts';
import type { StaffUserAccount } from '../types.ts';
import '../../catalog/ProductsPage.css';
import '../Staff.css';

export interface ResetPasswordModalProps {
  open: boolean;
  user: StaffUserAccount | null;
  api: StaffApi;
  onClose: () => void;
  onSaved: (user: StaffUserAccount) => void;
}

export function ResetPasswordModal({
  open,
  user,
  api,
  onClose,
  onSaved,
}: ResetPasswordModalProps) {
  const newPasswordId = useId();
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (newPassword.length < 6 || newPassword.length > 100) {
      setFieldError('Password must be between 6 and 100 characters.');
      return;
    }

    if (!user) {
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.resetUserPassword(user.userId, newPassword);
      onSaved(updated);
    } catch (err) {
      if (isApiClientError(err)) {
        setFormError({ message: err.message, requestId: err.requestId });
      } else {
        setFormError({ message: 'Unable to reset password right now.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={user ? `Reset Password — ${user.displayName}` : 'Reset Password'}
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        {user ? (
          <p className="catalog-field-hint">
            Set a new sign-in password for username <code>{user.username}</code>.
          </p>
        ) : null}

        <div className="catalog-field">
          <label htmlFor={newPasswordId} className="catalog-label">
            New Password
          </label>
          <div className="staff-password-row">
            <input
              id={newPasswordId}
              type={showPassword ? 'text' : 'password'}
              className="catalog-input"
              value={newPassword}
              disabled={submitting}
              autoFocus
              placeholder="Minimum 6 characters"
              autoComplete="new-password"
              aria-invalid={fieldError ? 'true' : undefined}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setFieldError(null);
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
          {fieldError ? (
            <p className="catalog-field-error" role="alert">
              {fieldError}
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
            {submitting ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
