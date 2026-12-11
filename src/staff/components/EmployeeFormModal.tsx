import { useId, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { normalizeInrPriceInput } from '../../utils/inrPrice.ts';
import { getShopLocalDateIso, isValidIsoDate } from '../../utils/shopDate.ts';
import type { StaffApi } from '../staffApi.ts';
import type { EmployeeDetail, UpdateEmployeeInput } from '../types.ts';
import '../../catalog/ProductsPage.css';
import '../Staff.css';

export interface EmployeeFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  employee: EmployeeDetail | null;
  api: StaffApi;
  onClose: () => void;
  onSaved: (employee: EmployeeDetail, mode: 'create' | 'edit') => void;
}

interface FormFieldErrors {
  fullName?: string;
  phone?: string;
  alternatePhone?: string;
  designation?: string;
  joiningDate?: string;
  leavingDate?: string;
  monthlySalary?: string;
  address?: string;
  notes?: string;
  loginUsername?: string;
  loginPassword?: string;
}

const DESIGNATION_SUGGESTIONS = [
  'Billing Counter',
  'Sales Associate',
  'Stock Helper',
  'Shop Manager',
  'Tailor & Alteration',
  'Cashier',
] as const;

const ID_PROOF_SUGGESTIONS = ['Aadhaar', 'PAN', 'Voter ID', 'Driving License', 'Passport'] as const;

export function EmployeeFormModal({
  open,
  mode,
  employee,
  api,
  onClose,
  onSaved,
}: EmployeeFormModalProps) {
  const fullNameId = useId();
  const designationId = useId();
  const designationListId = useId();
  const phoneId = useId();
  const altPhoneId = useId();
  const joiningDateId = useId();
  const leavingDateId = useId();
  const salaryId = useId();
  const addressId = useId();
  const idProofTypeId = useId();
  const idProofListId = useId();
  const idProofNumId = useId();
  const emergencyNameId = useId();
  const emergencyPhoneId = useId();
  const notesId = useId();
  const loginUsernameId = useId();
  const loginPasswordId = useId();

  const [fullName, setFullName] = useState(() =>
    mode === 'edit' && employee ? employee.fullName : '',
  );
  const [designation, setDesignation] = useState(() =>
    mode === 'edit' && employee ? employee.designation : '',
  );
  const [phone, setPhone] = useState(() => (mode === 'edit' && employee ? employee.phone : ''));
  const [alternatePhone, setAlternatePhone] = useState(() =>
    mode === 'edit' && employee ? (employee.alternatePhone ?? '') : '',
  );
  const [joiningDate, setJoiningDate] = useState(() =>
    mode === 'edit' && employee ? employee.joiningDate : getShopLocalDateIso(),
  );
  const [leavingDate, setLeavingDate] = useState(() =>
    mode === 'edit' && employee ? (employee.leavingDate ?? '') : '',
  );
  const [monthlySalary, setMonthlySalary] = useState(() =>
    mode === 'edit' && employee ? employee.monthlySalary : '',
  );
  const [address, setAddress] = useState(() =>
    mode === 'edit' && employee ? (employee.address ?? '') : '',
  );
  const [idProofType, setIdProofType] = useState(() =>
    mode === 'edit' && employee ? (employee.idProofType ?? '') : '',
  );
  const [idProofNumber, setIdProofNumber] = useState(() =>
    mode === 'edit' && employee ? (employee.idProofNumber ?? '') : '',
  );
  const [emergencyContactName, setEmergencyContactName] = useState(() =>
    mode === 'edit' && employee ? (employee.emergencyContactName ?? '') : '',
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(() =>
    mode === 'edit' && employee ? (employee.emergencyContactPhone ?? '') : '',
  );
  const [notes, setNotes] = useState(() =>
    mode === 'edit' && employee ? (employee.notes ?? '') : '',
  );
  const [active, setActive] = useState(() =>
    mode === 'edit' && employee ? employee.active : true,
  );
  const [createLoginAccount, setCreateLoginAccount] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [createdEmployeePendingLogin, setCreatedEmployeePendingLogin] =
    useState<EmployeeDetail | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [formError, setFormError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const errors: FormFieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedDesignation = designation.trim();
    const trimmedJoining = joiningDate.trim();
    const trimmedLeaving = leavingDate.trim();

    if (!trimmedName) {
      errors.fullName = 'Enter the employee full name.';
    } else if (trimmedName.length > 150) {
      errors.fullName = 'Full name must not exceed 150 characters.';
    }

    if (!trimmedDesignation) {
      errors.designation = 'Enter job role or designation.';
    } else if (trimmedDesignation.length > 100) {
      errors.designation = 'Designation must not exceed 100 characters.';
    }

    if (!trimmedPhone) {
      errors.phone = 'Enter primary phone number.';
    } else if (trimmedPhone.length > 30) {
      errors.phone = 'Phone number must not exceed 30 characters.';
    }

    if (alternatePhone.trim().length > 30) {
      errors.alternatePhone = 'Alternate phone must not exceed 30 characters.';
    }

    if (!isValidIsoDate(trimmedJoining)) {
      errors.joiningDate = 'Choose a valid joining date (YYYY-MM-DD).';
    }

    if (trimmedLeaving) {
      if (!isValidIsoDate(trimmedLeaving)) {
        errors.leavingDate = 'Choose a valid leaving date (YYYY-MM-DD).';
      } else if (isValidIsoDate(trimmedJoining) && trimmedLeaving < trimmedJoining) {
        errors.leavingDate = 'Leaving date must not be before joining date.';
      }
    }

    const salaryResult = normalizeInrPriceInput(monthlySalary);
    if (!salaryResult.ok) {
      errors.monthlySalary = salaryResult.error;
    }

    if (address.trim().length > 500) {
      errors.address = 'Address must not exceed 500 characters.';
    }
    if (notes.trim().length > 1000) {
      errors.notes = 'Notes must not exceed 1000 characters.';
    }

    const trimmedLoginUsername = loginUsername.trim();
    if (mode === 'create' && createLoginAccount) {
      if (trimmedLoginUsername.length < 3 || trimmedLoginUsername.length > 100) {
        errors.loginUsername = 'Username must be between 3 and 100 characters.';
      } else if (/\s/.test(trimmedLoginUsername)) {
        errors.loginUsername = 'Username must not contain spaces.';
      }
      if (loginPassword.length < 6 || loginPassword.length > 100) {
        errors.loginPassword = 'Password must be between 6 and 100 characters.';
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0 || !salaryResult.ok) {
      return null;
    }

    return {
      fullName: trimmedName,
      phone: trimmedPhone,
      alternatePhone: alternatePhone.trim(),
      designation: trimmedDesignation,
      joiningDate: trimmedJoining,
      leavingDate: trimmedLeaving,
      monthlySalary: salaryResult.value,
      address: address.trim(),
      idProofType: idProofType.trim(),
      idProofNumber: idProofNumber.trim(),
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergencyContactPhone.trim(),
      notes: notes.trim(),
      active,
      loginUsername: trimmedLoginUsername,
      loginPassword,
    };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const validated = validate();
    if (!validated) {
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created =
          createdEmployeePendingLogin ??
          (await api.createEmployee({
            fullName: validated.fullName,
            phone: validated.phone,
            alternatePhone: validated.alternatePhone || null,
            address: validated.address || null,
            designation: validated.designation,
            joiningDate: validated.joiningDate,
            leavingDate: validated.leavingDate || null,
            monthlySalary: validated.monthlySalary,
            idProofType: validated.idProofType || null,
            idProofNumber: validated.idProofNumber || null,
            emergencyContactName: validated.emergencyContactName || null,
            emergencyContactPhone: validated.emergencyContactPhone || null,
            notes: validated.notes || null,
            active: validated.active,
          }));

        if (createLoginAccount) {
          setCreatedEmployeePendingLogin(created);
          const createdUser = await api.createUser({
            username: validated.loginUsername,
            displayName: validated.fullName,
            password: validated.loginPassword,
            active: validated.active,
            employeeId: created.employeeId,
          });
          onSaved(
            {
              ...created,
              linkedUser: {
                userId: createdUser.userId,
                username: createdUser.username,
                displayName: createdUser.displayName,
                role: createdUser.role,
                active: createdUser.active,
              },
            },
            'create',
          );
          return;
        }

        onSaved(created, 'create');
        return;
      }

      if (!employee) {
        return;
      }

      const patch: UpdateEmployeeInput = {
        expectedVersion: employee.version,
        fullName: validated.fullName,
        phone: validated.phone,
        alternatePhone: validated.alternatePhone,
        address: validated.address,
        designation: validated.designation,
        joiningDate: validated.joiningDate,
        monthlySalary: validated.monthlySalary,
        idProofType: validated.idProofType,
        idProofNumber: validated.idProofNumber,
        emergencyContactName: validated.emergencyContactName,
        emergencyContactPhone: validated.emergencyContactPhone,
        notes: validated.notes,
        active: validated.active,
      };
      if (validated.leavingDate) {
        patch.leavingDate = validated.leavingDate;
      } else if (employee.leavingDate) {
        patch.clearLeavingDate = true;
      }

      const updated = await api.updateEmployee(employee.employeeId, patch);
      onSaved(updated, 'edit');
    } catch (err) {
      if (isApiClientError(err)) {
        if (err.fieldErrors.length > 0) {
          const nextErrors: FormFieldErrors = {};
          for (const item of err.fieldErrors) {
            if (item.field === 'fullName') nextErrors.fullName = item.message;
            if (item.field === 'phone') nextErrors.phone = item.message;
            if (item.field === 'designation') nextErrors.designation = item.message;
            if (item.field === 'joiningDate') nextErrors.joiningDate = item.message;
            if (item.field === 'leavingDate') nextErrors.leavingDate = item.message;
            if (item.field === 'monthlySalary') nextErrors.monthlySalary = item.message;
            if (item.field === 'username') nextErrors.loginUsername = item.message;
            if (item.field === 'password') nextErrors.loginPassword = item.message;
          }
          if (err.code === 'DUPLICATE_USERNAME') {
            nextErrors.loginUsername = err.message;
          }
          setFieldErrors(nextErrors);
        }
        setFormError({
          message: createdEmployeePendingLogin
            ? `Employee profile was saved, but creating the login failed: ${err.message}`
            : err.message,
          requestId: err.requestId,
        });
      } else {
        setFormError({ message: 'Unable to save employee details right now. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={mode === 'create' ? 'Add Shop Employee' : 'Edit Employee Details'}
      onClose={onClose}
      preventClose={submitting}
    >
      <form className="catalog-modal-form" onSubmit={handleSubmit} noValidate>
        <p className="catalog-field-hint">
          Employee profiles, leave logs, and salary payment records are strictly visible to the
          Owner only.
        </p>

        <div className="staff-form-grid">
          <div className="catalog-field">
            <label htmlFor={fullNameId} className="catalog-label">
              Full Name
            </label>
            <input
              id={fullNameId}
              type="text"
              className="catalog-input"
              value={fullName}
              disabled={submitting}
              autoFocus
              aria-invalid={fieldErrors.fullName ? 'true' : undefined}
              onChange={(e) => {
                setFullName(e.target.value);
                setFieldErrors((p) => ({ ...p, fullName: undefined }));
              }}
            />
            {fieldErrors.fullName ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.fullName}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={designationId} className="catalog-label">
              Designation / Role
            </label>
            <input
              id={designationId}
              type="text"
              list={designationListId}
              className="catalog-input"
              value={designation}
              disabled={submitting}
              placeholder="e.g. Billing Counter, Sales Associate"
              aria-invalid={fieldErrors.designation ? 'true' : undefined}
              onChange={(e) => {
                setDesignation(e.target.value);
                setFieldErrors((p) => ({ ...p, designation: undefined }));
              }}
            />
            <datalist id={designationListId}>
              {DESIGNATION_SUGGESTIONS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            {fieldErrors.designation ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.designation}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={phoneId} className="catalog-label">
              Phone Number
            </label>
            <input
              id={phoneId}
              type="tel"
              className="catalog-input"
              value={phone}
              disabled={submitting}
              placeholder="e.g. 9876543210"
              aria-invalid={fieldErrors.phone ? 'true' : undefined}
              onChange={(e) => {
                setPhone(e.target.value);
                setFieldErrors((p) => ({ ...p, phone: undefined }));
              }}
            />
            {fieldErrors.phone ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.phone}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={altPhoneId} className="catalog-label">
              Alternate Phone (optional)
            </label>
            <input
              id={altPhoneId}
              type="tel"
              className="catalog-input"
              value={alternatePhone}
              disabled={submitting}
              aria-invalid={fieldErrors.alternatePhone ? 'true' : undefined}
              onChange={(e) => {
                setAlternatePhone(e.target.value);
                setFieldErrors((p) => ({ ...p, alternatePhone: undefined }));
              }}
            />
            {fieldErrors.alternatePhone ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.alternatePhone}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={salaryId} className="catalog-label">
              Monthly Salary (INR)
            </label>
            <input
              id={salaryId}
              type="text"
              inputMode="decimal"
              className="catalog-input"
              value={monthlySalary}
              disabled={submitting}
              placeholder="e.g. 15000.00"
              aria-invalid={fieldErrors.monthlySalary ? 'true' : undefined}
              onChange={(e) => {
                setMonthlySalary(e.target.value);
                setFieldErrors((p) => ({ ...p, monthlySalary: undefined }));
              }}
            />
            {fieldErrors.monthlySalary ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.monthlySalary}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={joiningDateId} className="catalog-label">
              Joining Date
            </label>
            <input
              id={joiningDateId}
              type="date"
              className="catalog-input"
              value={joiningDate}
              disabled={submitting}
              aria-invalid={fieldErrors.joiningDate ? 'true' : undefined}
              onChange={(e) => {
                setJoiningDate(e.target.value);
                setFieldErrors((p) => ({ ...p, joiningDate: undefined }));
              }}
            />
            {fieldErrors.joiningDate ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.joiningDate}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={leavingDateId} className="catalog-label">
              Leaving Date (optional)
            </label>
            <input
              id={leavingDateId}
              type="date"
              className="catalog-input"
              value={leavingDate}
              disabled={submitting}
              aria-invalid={fieldErrors.leavingDate ? 'true' : undefined}
              onChange={(e) => {
                setLeavingDate(e.target.value);
                setFieldErrors((p) => ({ ...p, leavingDate: undefined }));
              }}
            />
            {fieldErrors.leavingDate ? (
              <p className="catalog-field-error" role="alert">
                {fieldErrors.leavingDate}
              </p>
            ) : null}
          </div>

          <div className="catalog-field">
            <label htmlFor={idProofTypeId} className="catalog-label">
              ID Proof Type (optional)
            </label>
            <input
              id={idProofTypeId}
              type="text"
              list={idProofListId}
              className="catalog-input"
              value={idProofType}
              disabled={submitting}
              placeholder="e.g. Aadhaar, PAN"
              onChange={(e) => setIdProofType(e.target.value)}
            />
            <datalist id={idProofListId}>
              {ID_PROOF_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="catalog-field">
            <label htmlFor={idProofNumId} className="catalog-label">
              ID Proof Number (optional)
            </label>
            <input
              id={idProofNumId}
              type="text"
              className="catalog-input"
              value={idProofNumber}
              disabled={submitting}
              onChange={(e) => setIdProofNumber(e.target.value)}
            />
          </div>

          <div className="catalog-field">
            <label htmlFor={emergencyNameId} className="catalog-label">
              Emergency Contact Name (optional)
            </label>
            <input
              id={emergencyNameId}
              type="text"
              className="catalog-input"
              value={emergencyContactName}
              disabled={submitting}
              onChange={(e) => setEmergencyContactName(e.target.value)}
            />
          </div>

          <div className="catalog-field">
            <label htmlFor={emergencyPhoneId} className="catalog-label">
              Emergency Contact Phone (optional)
            </label>
            <input
              id={emergencyPhoneId}
              type="tel"
              className="catalog-input"
              value={emergencyContactPhone}
              disabled={submitting}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="catalog-field">
          <label htmlFor={addressId} className="catalog-label">
            Address (optional)
          </label>
          <textarea
            id={addressId}
            className="catalog-input"
            rows={2}
            value={address}
            disabled={submitting}
            aria-invalid={fieldErrors.address ? 'true' : undefined}
            onChange={(e) => {
              setAddress(e.target.value);
              setFieldErrors((p) => ({ ...p, address: undefined }));
            }}
          />
          {fieldErrors.address ? (
            <p className="catalog-field-error" role="alert">
              {fieldErrors.address}
            </p>
          ) : null}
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
            placeholder="Shift timings, responsibilities, bank details note, etc."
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

        <label className="staff-checkbox-row">
          <input
            type="checkbox"
            checked={active}
            disabled={submitting || Boolean(createdEmployeePendingLogin)}
            onChange={(e) => setActive(e.target.checked)}
          />
          Currently active employee in shop
        </label>

        {mode === 'create' ? (
          <fieldset className="catalog-inline-fieldset">
            <legend>Shop System Login (Optional)</legend>
            <label className="staff-checkbox-row">
              <input
                type="checkbox"
                checked={createLoginAccount}
                disabled={submitting}
                onChange={(e) => {
                  setCreateLoginAccount(e.target.checked);
                  setFieldErrors((p) => ({
                    ...p,
                    loginUsername: undefined,
                    loginPassword: undefined,
                  }));
                }}
              />
              Also create username &amp; password so this staff member can sign in (Billing &amp;
              Stock access)
            </label>

            {createLoginAccount ? (
              <div className="staff-form-grid">
                <div className="catalog-field">
                  <label htmlFor={loginUsernameId} className="catalog-label">
                    Login Username
                  </label>
                  <input
                    id={loginUsernameId}
                    type="text"
                    className="catalog-input"
                    value={loginUsername}
                    disabled={submitting}
                    placeholder="e.g. ramesh1"
                    autoComplete="off"
                    aria-invalid={fieldErrors.loginUsername ? 'true' : undefined}
                    onChange={(e) => {
                      setLoginUsername(e.target.value);
                      setFieldErrors((p) => ({ ...p, loginUsername: undefined }));
                    }}
                  />
                  {fieldErrors.loginUsername ? (
                    <p className="catalog-field-error" role="alert">
                      {fieldErrors.loginUsername}
                    </p>
                  ) : null}
                </div>

                <div className="catalog-field">
                  <label htmlFor={loginPasswordId} className="catalog-label">
                    Login Password
                  </label>
                  <div className="staff-password-row">
                    <input
                      id={loginPasswordId}
                      type={showLoginPassword ? 'text' : 'password'}
                      className="catalog-input"
                      value={loginPassword}
                      disabled={submitting}
                      placeholder="Minimum 6 characters"
                      autoComplete="new-password"
                      aria-invalid={fieldErrors.loginPassword ? 'true' : undefined}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        setFieldErrors((p) => ({ ...p, loginPassword: undefined }));
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={submitting}
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                    >
                      {showLoginPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  {fieldErrors.loginPassword ? (
                    <p className="catalog-field-error" role="alert">
                      {fieldErrors.loginPassword}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </fieldset>
        ) : null}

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
                ? 'Save Employee'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
