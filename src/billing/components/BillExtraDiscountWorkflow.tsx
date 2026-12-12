import { useId, useRef, useState, type FormEvent } from 'react';
import { isApiClientError } from '../../api/errors.ts';
import {
  formatInrDisplay,
  formatPaiseToInr,
  normalizeInrPriceInput,
  parseInrToPaise,
} from '../../utils/inrPrice.ts';
import type { BillingApi } from '../billingApi.ts';
import { generateBillIdempotencyKey } from '../cartUtils.ts';
import type {
  ApplyExtraDiscountInput,
  ApplyExtraDiscountResponse,
  BillDetail,
} from '../types.ts';

export interface BillExtraDiscountWorkflowProps {
  bill: BillDetail;
  api: BillingApi;
  onReloadBill: () => Promise<BillDetail | null>;
  onSuccess: (info: {
    message: string;
    result: ApplyExtraDiscountResponse;
    stockChanged: boolean;
  }) => void;
  onCancelWorkflow: () => void;
}

interface PendingDiscountSubmit {
  payloadKey: string;
  payload: ApplyExtraDiscountInput;
  idempotencyKey: string;
}

export function BillExtraDiscountWorkflow({
  bill,
  api,
  onReloadBill,
  onSuccess,
  onCancelWorkflow,
}: BillExtraDiscountWorkflowProps) {
  const headingId = useId();
  const amountId = useId();
  const amountErrorId = useId();
  const reasonId = useId();
  const submittingRef = useRef(false);

  const [amountRaw, setAmountRaw] = useState(bill.balanceDue);
  const [amountTouched, setAmountTouched] = useState(false);
  const [reasonRaw, setReasonRaw] = useState('');
  const [showValidation, setShowValidation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState<PendingDiscountSubmit | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{
    message: string;
    requestId?: string | null;
    isUnknownOutcome?: boolean;
  } | null>(null);

  const currentBalancePaise = parseInrToPaise(bill.balanceDue) ?? 0;
  const currentTotalPaise = parseInrToPaise(bill.total) ?? 0;
  const currentDiscountPaise = parseInrToPaise(bill.discountTotal) ?? 0;

  let amountError: string | null = null;
  let normalizedAmount: string | null = null;
  let discountPaise = 0;

  const trimmedAmount = amountRaw.trim();
  if (!trimmedAmount) {
    amountError = 'Enter the extra discount amount to apply.';
  } else {
    const parsed = normalizeInrPriceInput(trimmedAmount);
    if (!parsed.ok) {
      amountError = parsed.error;
    } else {
      const paise = parseInrToPaise(parsed.value);
      if (paise === null || paise <= 0) {
        amountError = 'Extra discount amount must be greater than ₹0.00.';
      } else if (paise > currentBalancePaise) {
        amountError = `Extra discount (${formatInrDisplay(parsed.value)}) exceeds current balance due (${formatInrDisplay(bill.balanceDue)}).`;
      } else {
        normalizedAmount = parsed.value;
        discountPaise = paise;
      }
    }
  }

  const reasonError =
    reasonRaw.trim().length > 500 ? 'Reason must not exceed 500 characters.' : null;

  const invalidatePending = () => {
    setPendingSubmit(null);
    setSubmitError(null);
    setConflictNotice(null);
  };

  const executeDiscount = async (attempt: PendingDiscountSubmit) => {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setConflictNotice(null);

    try {
      const result = await api.applyExtraDiscount(
        bill.billId,
        attempt.payload,
        attempt.idempotencyKey,
      );
      setPendingSubmit(null);
      onSuccess({
        message: `Extra discount of ${formatInrDisplay(attempt.payload.amount)} applied on ${bill.billNumber}. New total: ${formatInrDisplay(result.total)}, remaining due: ${formatInrDisplay(result.balanceDue)}.`,
        result,
        stockChanged: false,
      });
    } catch (error) {
      if (isApiClientError(error)) {
        if (error.code === 'STALE_VERSION') {
          setPendingSubmit(null);
          const refreshed = await onReloadBill();
          setConflictNotice(
            refreshed
              ? `${error.message} Current outstanding balance on ${refreshed.billNumber} (Version ${refreshed.version}): ${formatInrDisplay(refreshed.balanceDue)}. Review and submit again.`
              : `${error.message} Reloaded bill details; please review before submitting again.`,
          );
        } else if (error.kind === 'network' || error.kind === 'server') {
          setPendingSubmit(attempt);
          setSubmitError({
            message:
              'Network or server error while applying extra discount. Click Retry discount to reuse the exact Idempotency-Key.',
            requestId: error.requestId,
            isUnknownOutcome: true,
          });
        } else {
          setPendingSubmit(null);
          const fieldSummary =
            error.fieldErrors.length > 0
              ? error.fieldErrors.map((f) => f.message).join(' ')
              : '';
          setSubmitError({
            message: fieldSummary || error.message || 'Unable to apply extra discount.',
            requestId: error.requestId,
          });
        }
      } else {
        setPendingSubmit(attempt);
        setSubmitError({
          message: 'Unexpected error while applying extra discount. Retry cleanly below.',
          isUnknownOutcome: true,
        });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    setShowValidation(true);
    setAmountTouched(true);
    if (amountError || reasonError || !normalizedAmount) {
      return;
    }

    const payload: ApplyExtraDiscountInput = {
      expectedVersion: bill.version,
      amount: normalizedAmount,
      ...(reasonRaw.trim() ? { reason: reasonRaw.trim() } : {}),
    };
    const payloadKey = JSON.stringify(payload);
    const attempt: PendingDiscountSubmit =
      pendingSubmit && pendingSubmit.payloadKey === payloadKey
        ? pendingSubmit
        : {
            payloadKey,
            payload,
            idempotencyKey: generateBillIdempotencyKey(),
          };

    void executeDiscount(attempt);
  };

  const previewDiscountPaise = currentDiscountPaise + discountPaise;
  const previewTotalPaise = Math.max(0, currentTotalPaise - discountPaise);
  const previewBalancePaise = Math.max(0, currentBalancePaise - discountPaise);

  return (
    <section className="surface-card billing-workflow-panel" aria-labelledby={headingId}>
      <div className="billing-workflow-header">
        <div>
          <h2 id={headingId}>Extra Discount — {bill.billNumber}</h2>
          <div className="billing-workflow-billref">
            <span>
              Current total: <strong>{formatInrDisplay(bill.total)}</strong>
            </span>
            <span>·</span>
            <span>
              Paid: <strong>{formatInrDisplay(bill.paid)}</strong>
            </span>
            <span>·</span>
            <span>
              Balance due: <strong>{formatInrDisplay(bill.balanceDue)}</strong>
            </span>
            <span>·</span>
            <span>Version {bill.version}</span>
          </div>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={isSubmitting}
          onClick={onCancelWorkflow}
        >
          Close
        </button>
      </div>

      {conflictNotice ? (
        <div className="alert-banner alert-banner--warning" role="alert">
          <div className="alert-banner__content">
            <p>{conflictNotice}</p>
          </div>
        </div>
      ) : null}

      <form className="po-form" onSubmit={handleSubmit} noValidate>
        <div className="catalog-field">
          <div className="catalog-label-row">
            <label htmlFor={amountId} className="catalog-label">
              Extra discount amount (₹) <span aria-hidden="true">*</span>
            </label>
            <button
              type="button"
              className="catalog-inline-link"
              disabled={isSubmitting || currentBalancePaise <= 0}
              onClick={() => {
                invalidatePending();
                setAmountRaw(formatPaiseToInr(currentBalancePaise));
              }}
            >
              Waive full due ({formatInrDisplay(bill.balanceDue)})
            </button>
          </div>
          <input
            id={amountId}
            type="text"
            inputMode="decimal"
            className="catalog-input"
            required
            placeholder="0.00"
            value={amountRaw}
            disabled={isSubmitting}
            onBlur={() => setAmountTouched(true)}
            onChange={(event) => {
              invalidatePending();
              setAmountRaw(event.target.value);
            }}
            aria-invalid={(showValidation || amountTouched) && amountError ? 'true' : 'false'}
            aria-describedby={amountErrorId}
          />
          {(showValidation || amountTouched) && amountError ? (
            <p id={amountErrorId} className="catalog-field-error" role="alert">
              {amountError}
            </p>
          ) : null}
        </div>

        <div className="catalog-field">
          <label htmlFor={reasonId} className="catalog-label">
            Discount note / reason (optional)
          </label>
          <input
            id={reasonId}
            type="text"
            className="catalog-input"
            maxLength={500}
            placeholder="e.g. Customer paid less; agreed final settlement"
            value={reasonRaw}
            disabled={isSubmitting}
            onChange={(event) => {
              invalidatePending();
              setReasonRaw(event.target.value);
            }}
            aria-invalid={reasonError ? 'true' : 'false'}
          />
          {reasonError ? (
            <p className="catalog-field-error" role="alert">
              {reasonError}
            </p>
          ) : null}
        </div>

        <div className="billing-totals-card">
          <div className="billing-total-row">
            <span>Updated total discount</span>
            <span>-{formatInrDisplay(formatPaiseToInr(previewDiscountPaise))}</span>
          </div>
          <div className="billing-total-row">
            <span>Updated bill total</span>
            <span>{formatInrDisplay(formatPaiseToInr(previewTotalPaise))}</span>
          </div>
          <div className="billing-total-row billing-total-row--grand">
            <span>Remaining balance due</span>
            <span>{formatInrDisplay(formatPaiseToInr(previewBalancePaise))}</span>
          </div>
        </div>

        {submitError ? (
          <div className="alert-banner alert-banner--error" role="alert">
            <div className="alert-banner__content">
              <p>{submitError.message}</p>
              {submitError.requestId ? (
                <p className="alert-banner__meta">Request ID: {submitError.requestId}</p>
              ) : null}
              {submitError.isUnknownOutcome && pendingSubmit ? (
                <div className="alert-banner__actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isSubmitting}
                    onClick={() => {
                      void executeDiscount(pendingSubmit);
                    }}
                  >
                    Retry discount
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="po-form-footer">
          <button
            type="button"
            className="btn-secondary"
            disabled={isSubmitting}
            onClick={onCancelWorkflow}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? 'Applying discount…' : 'Apply Extra Discount'}
          </button>
        </div>
      </form>
    </section>
  );
}
