import { useEffect, useMemo, useState } from 'react';
import './PurchaseEntryModal.css';

const GST_RATES = [0, 5, 12, 18, 28];

const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function buildInitialState(target) {
  const rawItems = target?.items || [];
  const items = rawItems.length
    ? rawItems.map((line) => {
        const qty = Number(line.quantity || 0);
        const gstRate = GST_RATES.includes(Number(line.gstRate)) ? Number(line.gstRate) : 0;
        let taxableValue = '';
        if (line.taxableValue != null && line.taxableValue !== '') {
          taxableValue = String(line.taxableValue);
        } else if (line.amount != null && line.amount !== '') {
          taxableValue = String(line.amount);
        } else if (rawItems.length === 1 && target?.taxableValue != null) {
          taxableValue = String(target.taxableValue);
        } else if (rawItems.length === 1 && target?.invoiceAmount != null) {
          taxableValue = String(target.invoiceAmount);
        }
        return {
          id: line.id,
          name: line.name || `Item #${line.id}`,
          quantity: qty,
          gstRate,
          taxableValue,
        };
      })
    : [
        {
          id: 'legacy',
          name: target?.itemsSummary || 'Purchase Invoice',
          quantity: 1,
          gstRate: GST_RATES.includes(Number(target?.gstRate)) ? Number(target.gstRate) : 0,
          taxableValue:
            target?.taxableValue != null
              ? String(target.taxableValue)
              : target?.invoiceAmount != null
                ? String(target.invoiceAmount)
                : '',
        },
      ];

  const rawMode = String(target?.settlementMode || 'CASH').toUpperCase();
  return {
    items,
    gstSplitType: target?.gstSplitType === 'IGST' ? 'IGST' : 'CGST_SGST',
    settlementMode: ['CASH', 'BANK', 'CREDIT'].includes(rawMode) ? rawMode : 'CASH',
    remarks: target?.cashierRemarks || '',
  };
}

export default function PurchaseEntryModal({
  target,
  mode = 'driver', // 'driver' | 'return'
  availableCash = null,
  saving = false,
  onClose,
  onConfirm,
}) {
  const isReturn = mode === 'return';
  const [lines, setLines] = useState([]);
  const [gstSplitType, setGstSplitType] = useState('CGST_SGST');
  const [settlementMode, setSettlementMode] = useState('CASH');
  const [remarks, setRemarks] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!target) return;
    const init = buildInitialState(target);
    setLines(init.items);
    setGstSplitType(init.gstSplitType);
    setSettlementMode(init.settlementMode);
    setRemarks(init.remarks);
    setValidationError('');
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, saving, onClose]);

  const computed = useMemo(() => {
    const rows = lines.map((line) => {
      const qty = Number(line.quantity || 0);
      const rawTaxable = line.taxableValue === '' ? 0 : Number(line.taxableValue);
      const taxable = Number.isFinite(rawTaxable) && rawTaxable >= 0 ? round2(rawTaxable) : 0;
      const gstRate = Number(line.gstRate || 0);
      const gstAmount = round2((taxable * gstRate) / 100);
      const totalValue = round2(taxable + gstAmount);
      const rate = qty > 0 ? round2(taxable / qty) : 0;
      return { ...line, taxable, gstAmount, totalValue, rate };
    });

    const totalTaxable = round2(rows.reduce((s, r) => s + r.taxable, 0));
    const totalGst = round2(rows.reduce((s, r) => s + r.gstAmount, 0));
    const totalAmount = round2(totalTaxable + totalGst);
    const cgst = round2(totalGst / 2);
    const sgst = round2(totalGst - cgst);
    const igst = totalGst;
    return { rows, totalTaxable, totalGst, totalAmount, cgst, sgst, igst };
  }, [lines]);

  if (!target) return null;

  const stateLabel = target.agencyState ? String(target.agencyState).trim() : 'Kerala';
  const hasRealItems = (target.items || []).length > 0;
  const legacyUnitemizedTotal =
    target.invoiceAmount != null &&
    hasRealItems &&
    target.items.every((line) => line.taxableValue == null && line.amount == null);

  // Estimate additional cash needed when switching/updating a driver purchase to CASH.
  // Backend performs the exact authoritative check against the open drawer window.
  const todayStr = (() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  })();
  const alreadyDeductedToday =
    !isReturn &&
    String(target.settlementMode || '').toUpperCase() === 'CASH' &&
    target.invoiceAmount != null &&
    String(target.settledAt || '').slice(0, 10) === todayStr
      ? Number(target.invoiceAmount || 0)
      : 0;
  const requiredCash = round2(Math.max(0, computed.totalAmount - alreadyDeductedToday));
  const hasLiveCash = !isReturn && settlementMode === 'CASH' && availableCash !== null && Number.isFinite(Number(availableCash));
  const isCashInsufficient = hasLiveCash && requiredCash > Number(availableCash) + 0.001;
  const insufficientMsg = isCashInsufficient
    ? `Insufficient cash balance. Available ${formatCurrency(availableCash)}, required ${formatCurrency(requiredCash)}. Please try again later when the balance is available, or select Bank / Credit.`
    : '';

  const handleLineChange = (index, field, value) => {
    setValidationError('');
    setLines((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleReset = () => {
    const init = buildInitialState(target);
    setLines(init.items);
    setGstSplitType(init.gstSplitType);
    setSettlementMode(init.settlementMode);
    setRemarks(init.remarks);
    setValidationError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    for (const row of computed.rows) {
      const val = row.taxableValue === '' ? NaN : Number(row.taxableValue);
      if (!Number.isFinite(val) || val < 0) {
        setValidationError(`Enter a valid non-negative taxable value for ${row.name}.`);
        return;
      }
    }
    if (computed.totalAmount <= 0) {
      setValidationError('Total amount must be greater than ₹0.00.');
      return;
    }
    if (isCashInsufficient) {
      setValidationError(insufficientMsg);
      return;
    }

    const payload = {
      invoice_amount: computed.totalAmount,
      taxable_value: computed.totalTaxable,
      gst_amount: computed.totalGst,
      gst_split_type: gstSplitType,
      settlement_mode: settlementMode,
      cashier_remarks: remarks.trim() || undefined,
      items: hasRealItems
        ? computed.rows.map((r) => ({
            id: r.id,
            quantity: r.quantity,
            taxableValue: r.taxable,
            gstRate: r.gstRate,
          }))
        : undefined,
    };

    const serverError = await onConfirm?.(payload);
    if (typeof serverError === 'string' && serverError) {
      setValidationError(serverError);
    }
  };

  return (
    <div
      className="pe-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pe-modal-title"
      onClick={(e) => {
        if (!saving && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="pe-modal">
        <div className="pe-header">
          <div className="pe-header-left">
            <div className="pe-header-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1.2" />
                <circle cx="19" cy="21" r="1.2" />
                <path d="M1.5 2h3.5l2.5 12.2a2 2 0 0 0 2 1.6h9.2a2 2 0 0 0 1.9-1.5L22.5 6H6" />
              </svg>
            </div>
            <div>
              <h2 id="pe-modal-title" className="pe-title">
                {isReturn ? 'Purchase Return' : 'Purchase Entry'} – {target.loadLabel}
              </h2>
              <p className="pe-subtitle">
                {target.driverName || 'Driver'} &nbsp;|&nbsp; Invoice {target.invoiceNumber || target.ervNumber || '-'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pe-close-btn"
            aria-label="Close purchase modal"
            disabled={saving}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form className="pe-body" onSubmit={handleSubmit}>
          {legacyUnitemizedTotal && (
            <div className="pe-notice">
              Previous invoice total was {formatCurrency(target.invoiceAmount)}. Enter per-item taxable value and GST rate below.
            </div>
          )}

          <div className="pe-table-wrap">
            <table className="pe-table">
              <thead>
                <tr>
                  <th className="pe-col-idx">#</th>
                  <th className="pe-col-item">Item</th>
                  <th className="pe-col-center">Qty</th>
                  <th className="pe-col-center">Rate (₹)</th>
                  <th className="pe-col-gst">GST Rate</th>
                  <th className="pe-col-input">Taxable Value (₹)</th>
                  <th className="pe-col-center">Total Value (₹)</th>
                </tr>
              </thead>
              <tbody>
                {computed.rows.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="pe-col-idx">{idx + 1}</td>
                    <td className="pe-item-name">{row.name}</td>
                    <td className="pe-col-center">{row.quantity}</td>
                    <td className="pe-col-center">{formatCurrency(row.rate)}</td>
                    <td className="pe-col-gst">
                      <select
                        className="pe-select pe-select-center"
                        aria-label={`GST rate for ${row.name}`}
                        value={row.gstRate}
                        disabled={saving}
                        onChange={(e) => handleLineChange(idx, 'gstRate', Number(e.target.value))}
                      >
                        {GST_RATES.map((r) => (
                          <option key={r} value={r}>{r}%</option>
                        ))}
                      </select>
                    </td>
                    <td className="pe-col-input">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        className="pe-input pe-input-center"
                        aria-label={`Taxable value for ${row.name}`}
                        placeholder="0.00"
                        disabled={saving}
                        value={row.taxableValue}
                        onChange={(e) => handleLineChange(idx, 'taxableValue', e.target.value)}
                      />
                    </td>
                    <td className="pe-col-center pe-total-cell">{formatCurrency(row.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pe-kpi-row">
            <div className="pe-kpi-card">
              <div className="pe-kpi-icon-bare" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
                  <ellipse cx="12" cy="5.5" rx="8.5" ry="2.8" />
                  <path d="M3.5 8.1v2.6c0 1.55 3.8 2.8 8.5 2.8s8.5-1.25 8.5-2.8V8.1c-1.85 1.25-5 1.9-8.5 1.9s-6.65-.65-8.5-1.9z" />
                  <path d="M3.5 12.8v2.6c0 1.55 3.8 2.8 8.5 2.8s8.5-1.25 8.5-2.8v-2.6c-1.85 1.25-5 1.9-8.5 1.9s-6.65-.65-8.5-1.9z" />
                  <path d="M3.5 17.5v1.6c0 1.55 3.8 2.8 8.5 2.8s8.5-1.25 8.5-2.8v-1.6c-1.85 1.25-5 1.9-8.5 1.9s-6.65-.65-8.5-1.9z" />
                </svg>
              </div>
              <div className="pe-kpi-content">
                <div className="pe-kpi-label">
                  {isReturn ? 'Total Return Amount (₹)' : 'Total Purchase Amount (₹)'}
                </div>
                <div className="pe-kpi-value">{formatCurrency(computed.totalAmount)}</div>
              </div>
            </div>

            <div className="pe-kpi-card">
              <div className="pe-kpi-icon-bare" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v17" />
                  <path d="M8.5 20h7" />
                  <path d="M4.5 7h15" />
                  <path d="M4.5 7L2 13.5h5L4.5 7z" />
                  <path d="M19.5 7L17 13.5h5L19.5 7z" />
                </svg>
              </div>
              <div className="pe-kpi-content">
                <div className="pe-kpi-label">Total Taxable Value (₹)</div>
                <div className="pe-kpi-value">{formatCurrency(computed.totalTaxable)}</div>
              </div>
            </div>

            <div className="pe-kpi-card">
              <div className="pe-kpi-icon-circle" aria-hidden="true">%</div>
              <div className="pe-kpi-content">
                <div className="pe-kpi-label">Total GST (₹)</div>
                <div className="pe-kpi-value">{formatCurrency(computed.totalGst)}</div>
              </div>
            </div>
          </div>

          <div className="pe-split-box">
            <div className="pe-split-header">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#c0151b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4v16" />
                <path d="M8.5 20h7" />
                <path d="M5 8h14" />
                <path d="M5 8l-2 5.5h4L5 8z" />
                <path d="M19 8l-2 5.5h4L19 8z" />
              </svg>
              <span>GST Split Option</span>
            </div>

            <div className="pe-split-grid">
              <button
                type="button"
                className={`pe-split-card ${gstSplitType === 'CGST_SGST' ? 'active' : ''}`}
                disabled={saving}
                onClick={() => setGstSplitType('CGST_SGST')}
                aria-pressed={gstSplitType === 'CGST_SGST'}
              >
                <div className="pe-split-icon-bare pe-icon-red" aria-hidden="true">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v17" />
                    <path d="M8.5 20h7" />
                    <path d="M4.5 7h15" />
                    <path d="M4.5 7L2 13.5h5L4.5 7z" />
                    <path d="M19.5 7L17 13.5h5L19.5 7z" />
                  </svg>
                </div>
                <div className="pe-split-card-body">
                  <strong>CGST + SGST</strong>
                  <span className="pe-split-region">(Within {stateLabel})</span>
                  <div className="pe-split-detail">CGST : {formatCurrency(computed.cgst)}</div>
                  <div className="pe-split-detail">SGST : {formatCurrency(computed.sgst)}</div>
                </div>
                <span className={`pe-radio ${gstSplitType === 'CGST_SGST' ? 'checked' : ''}`} aria-hidden="true">
                  {gstSplitType === 'CGST_SGST' ? '✓' : ''}
                </span>
              </button>

              <button
                type="button"
                className={`pe-split-card ${gstSplitType === 'IGST' ? 'active' : ''}`}
                disabled={saving}
                onClick={() => setGstSplitType('IGST')}
                aria-pressed={gstSplitType === 'IGST'}
              >
                <div className="pe-split-card-icon pe-icon-blue" aria-hidden="true">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M2 12h20" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                  </svg>
                </div>
                <div className="pe-split-card-body">
                  <strong>IGST</strong>
                  <span className="pe-split-region">(Outside {stateLabel})</span>
                  <div className="pe-split-detail">IGST : {formatCurrency(computed.igst)}</div>
                </div>
                <span className={`pe-radio ${gstSplitType === 'IGST' ? 'checked' : ''}`} aria-hidden="true">
                  {gstSplitType === 'IGST' ? '✓' : ''}
                </span>
              </button>
            </div>
          </div>

          <div className="pe-field-row">
            <label htmlFor="pe-settlement-mode" className="pe-field-label">
              Settlement Mode <span className="pe-req">*</span>
            </label>
            <div className="pe-mode-wrap">
              <select
                id="pe-settlement-mode"
                className="pe-select pe-field-control pe-mode-control"
                disabled={saving}
                value={settlementMode}
                onChange={(e) => {
                  setValidationError('');
                  setSettlementMode(e.target.value);
                }}
              >
                <option value="CASH">
                  {isReturn ? 'Cash (Adds to Cash Balance)' : 'Cash (Reduces Cash Balance)'}
                </option>
                <option value="BANK">
                  {isReturn ? 'Bank (Adds to Bank Balance)' : 'Bank (Reduces Bank Balance)'}
                </option>
                <option value="CREDIT">
                  {isReturn ? 'Credit (Receive Later)' : 'Credit (Settle Later)'}
                </option>
              </select>
              {hasLiveCash && (
                <span className={`pe-balance-hint ${isCashInsufficient ? 'low' : ''}`}>
                  Available Cash: {formatCurrency(availableCash)}
                </span>
              )}
            </div>
          </div>

          <div className="pe-field-row">
            <label htmlFor="pe-remarks" className="pe-field-label">Remarks</label>
            <input
              id="pe-remarks"
              type="text"
              className="pe-input pe-field-control"
              placeholder="Enter remarks (Optional)..."
              disabled={saving}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          {(validationError || insufficientMsg) && (
            <div className="pe-error" role="alert">{validationError || insufficientMsg}</div>
          )}

          <div className="pe-footer">
            <button
              type="button"
              className="pe-btn-reset"
              disabled={saving}
              onClick={handleReset}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              Reset
            </button>
            <button
              type="submit"
              className="pe-btn-confirm"
              disabled={saving || computed.totalAmount <= 0}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              {saving ? 'Saving...' : isReturn ? 'Confirm Return' : 'Confirm Purchase'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
