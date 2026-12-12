import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isAbortError, isApiClientError } from '../../api/errors.ts';
import { ModalDialog } from '../../components/ModalDialog.tsx';
import { formatInrDisplay, parseInrToPaise } from '../../utils/inrPrice.ts';
import { formatShopTimestamp } from '../../utils/shopDate.ts';
import type { BillingApi } from '../billingApi.ts';
import { getBillStatusDisplay } from '../statusLabels.ts';
import type { BillDetail, BillSummary } from '../types.ts';
import { BillExtraDiscountWorkflow } from './BillExtraDiscountWorkflow.tsx';
import { CollectCreditPaymentWorkflow } from './CollectCreditPaymentWorkflow.tsx';

export interface BillPaymentStatusModalProps {
  billSummary: BillSummary | null;
  api: BillingApi;
  onClose: () => void;
  onBillUpdated: (message: string) => void;
}

type ModalActionTab = 'payment' | 'discount';

function BillPaymentStatusModalContent({
  billSummary,
  api,
  onClose,
  onBillUpdated,
}: {
  billSummary: BillSummary;
  api: BillingApi;
  onClose: () => void;
  onBillUpdated: (message: string) => void;
}) {
  const [billState, setBillState] = useState<{
    key: string;
    bill: BillDetail | null;
    error: string | null;
  } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [actionTab, setActionTab] = useState<ModalActionTab>('payment');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchKey = `${billSummary.billId}:${refreshTick}`;

  useEffect(() => {
    const controller = new AbortController();

    api
      .getBill(billSummary.billId, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) {
          setBillState({ key: fetchKey, bill: detail, error: null });
        }
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) {
          return;
        }
        setBillState({
          key: fetchKey,
          bill: null,
          error: isApiClientError(error)
            ? error.message
            : 'Unable to load payment details for this bill.',
        });
      });

    return () => {
      controller.abort();
    };
  }, [api, billSummary.billId, fetchKey]);

  const bill = billState?.bill ?? null;
  const loadError = billState?.key === fetchKey ? billState.error : null;
  const isLoading = billState?.key !== fetchKey && !loadError;

  const reloadBill = useCallback(async (): Promise<BillDetail | null> => {
    try {
      const fresh = await api.getBill(billSummary.billId);
      setBillState({ key: fetchKey, bill: fresh, error: null });
      return fresh;
    } catch {
      return null;
    }
  }, [api, billSummary.billId, fetchKey]);

  if (isLoading && !bill) {
    return (
      <div className="catalog-empty-state" aria-busy="true">
        <p>Loading payment history for {billSummary.billNumber}…</p>
        <progress className="state-progress" aria-label="Loading bill payments" />
      </div>
    );
  }

  if (loadError && !bill) {
    return (
      <div className="alert-banner alert-banner--error" role="alert">
        <div className="alert-banner__content">
          <p>{loadError}</p>
          <div className="alert-banner__actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setRefreshTick((prev) => prev + 1)}
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!bill) {
    return null;
  }

  const statusDisplay = getBillStatusDisplay(bill.status, bill.balanceDue);
  const balanceDuePaise = parseInrToPaise(bill.balanceDue) ?? 0;
  const canUpdatePayment = bill.status !== 'CANCELLED' && balanceDuePaise > 0;

  return (
    <div className="billing-status-modal-content">
      <div className="billing-status-modal__summary">
        <div className="billing-status-modal__meta">
          <span>
            Customer:{' '}
            <strong>
              {bill.customerName
                ? `${bill.customerName}${bill.customerContact ? ` (${bill.customerContact})` : ''}`
                : 'Walk-in customer'}
            </strong>
          </span>
          <span className={`bill-status-pill bill-status-pill--${statusDisplay.variant}`}>
            <span aria-hidden="true">{statusDisplay.symbol}</span>
            <span>{statusDisplay.label}</span>
          </span>
        </div>

        <dl className="billing-detail-dl">
          <div>
            <dt>Bill total</dt>
            <dd>{formatInrDisplay(bill.total)}</dd>
          </div>
          <div>
            <dt>Paid</dt>
            <dd>{formatInrDisplay(bill.paid)}</dd>
          </div>
          <div>
            <dt>Balance due</dt>
            <dd>{formatInrDisplay(bill.balanceDue)}</dd>
          </div>
          {parseInrToPaise(bill.discountTotal) ? (
            <div>
              <dt>Discount</dt>
              <dd>-{formatInrDisplay(bill.discountTotal)}</dd>
            </div>
          ) : null}
        </dl>
      </div>

      {successMessage ? (
        <div className="alert-banner alert-banner--success" role="status">
          <div className="alert-banner__content">
            <p>
              <strong>{successMessage}</strong>
            </p>
          </div>
        </div>
      ) : null}

      <section className="billing-status-modal__history" aria-label="Payment history">
        <h2 className="po-line-card__title">Payment History ({bill.payments.length})</h2>
        {bill.payments.length === 0 ? (
          <p className="catalog-field-hint">
            No payments recorded yet (balance due: {formatInrDisplay(bill.balanceDue)}).
          </p>
        ) : (
          <div className="catalog-table-wrapper">
            <table className="catalog-table catalog-table--centered">
              <caption className="visually-hidden">
                Payment and refund history for {bill.billNumber}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Mode</th>
                  <th scope="col" className="cell-num">
                    Amount
                  </th>
                  <th scope="col">Reference</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {bill.payments.map((payment) => (
                  <tr key={payment.paymentId}>
                    <th scope="row">{payment.direction}</th>
                    <td data-label="Mode">{payment.mode}</td>
                    <td data-label="Amount" className="cell-num">
                      {payment.direction === 'REFUND' ? '-' : ''}
                      {formatInrDisplay(payment.amount)}
                    </td>
                    <td data-label="Reference">{payment.reference ?? '—'}</td>
                    <td data-label="Date">{formatShopTimestamp(payment.postedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canUpdatePayment ? (
        <div className="billing-status-modal__actions">
          <div className="billing-actions-bar" role="tablist" aria-label="Settlement option">
            <button
              type="button"
              role="tab"
              aria-selected={actionTab === 'payment'}
              className={actionTab === 'payment' ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setActionTab('payment')}
            >
              Add Payment
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={actionTab === 'discount'}
              className={actionTab === 'discount' ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setActionTab('discount')}
            >
              Extra Discount
            </button>
          </div>

          {actionTab === 'payment' ? (
            <CollectCreditPaymentWorkflow
              bill={bill}
              api={api}
              onReloadBill={reloadBill}
              onCancelWorkflow={onClose}
              onSuccess={({ message }) => {
                setSuccessMessage(message);
                void reloadBill();
                onBillUpdated(message);
              }}
            />
          ) : (
            <BillExtraDiscountWorkflow
              bill={bill}
              api={api}
              onReloadBill={reloadBill}
              onCancelWorkflow={onClose}
              onSuccess={({ message }) => {
                setSuccessMessage(message);
                void reloadBill();
                onBillUpdated(message);
              }}
            />
          )}
        </div>
      ) : (
        <div className="billing-actions-bar">
          <p className="catalog-field-hint">
            {bill.status === 'CANCELLED'
              ? 'This bill is cancelled.'
              : 'This bill is fully paid. No remaining balance is due.'}
          </p>
        </div>
      )}

      <div className="po-form-footer">
        <Link to={`/billing/${bill.billId}`} className="btn-secondary" onClick={onClose}>
          Open Full Bill Detail
        </Link>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

export function BillPaymentStatusModal({
  billSummary,
  api,
  onClose,
  onBillUpdated,
}: BillPaymentStatusModalProps) {
  return (
    <ModalDialog
      open={billSummary !== null}
      title={
        billSummary
          ? `Payment & Status — ${billSummary.billNumber}`
          : 'Payment & Status'
      }
      onClose={onClose}
    >
      {billSummary ? (
        <BillPaymentStatusModalContent
          key={billSummary.billId}
          billSummary={billSummary}
          api={api}
          onClose={onClose}
          onBillUpdated={onBillUpdated}
        />
      ) : null}
    </ModalDialog>
  );
}
