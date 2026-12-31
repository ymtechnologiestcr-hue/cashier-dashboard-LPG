import React, { useEffect, useState } from 'react';
import './CurrentBalanceModal.css';
import { getCashFlowEntries } from '../../services/cashierApi';
import { toast } from 'sonner';

function CurrentBalanceModal({ date, metrics, onClose }) {
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState(null);
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getCashFlowEntries(date)
      .then((res) => {
        if (active) {
          setEntries(res.entries || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load entries');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [date]);

  const cashInEntries = entries.filter((e) => e.direction === 'IN');
  const cashOutEntries = entries.filter((e) => e.direction === 'OUT');

  const getEntryCash = (entry) => {
    if (entry.cash_amount !== undefined && entry.cash_amount !== null) {
      return Number(entry.cash_amount || 0);
    }
    return String(entry.payment_mode || '').toUpperCase() === 'CASH'
      ? Number(entry.amount || 0)
      : 0;
  };

  const totalInAmount = cashInEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalOutAmount = cashOutEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalInCashAmount = cashInEntries.reduce((sum, e) => sum + getEntryCash(e), 0);
  const totalOutCashAmount = cashOutEntries.reduce((sum, e) => sum + getEntryCash(e), 0);

  // Find summary metrics
  const openingStr = metrics.find((m) => m.title === 'Opening Balance')?.value || '₹0';
  const cashInStr = metrics.find((m) => m.title === 'Total Cash In')?.value || '₹0';
  const cashOutStr = metrics.find((m) => m.title === 'Total Cash Out')?.value || '₹0';
  const currentMetric = metrics.find((m) => m.title === 'Current Balance' || m.title === 'Date Range Net Balance');
  const currentStr = currentMetric?.value || '₹0';
  const balanceTitle = currentMetric?.title || 'Current Balance';

  const formatTime = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    return isNaN(d.getTime()) ? String(isoString) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  };

  const getModeClass = (mode) => {
    const normalized = mode?.toUpperCase();
    if (normalized === 'CASH') return 'cash';
    if (normalized === 'SPLIT') return 'split';
    return '';
  };

  const renderModeCell = (entry) => (
    <div className="mode-cell-stack">
      <span className={`mode-pill ${getModeClass(entry.payment_mode)}`}>
        {entry.payment_mode}
      </span>
      {entry.payment_mode?.toUpperCase() === 'SPLIT' &&
        (Array.isArray(entry.split_payments) && entry.split_payments.length > 0 ? (
          <div className="split-breakdown">
            {entry.split_payments.map((leg, legIdx) => (
              <span key={legIdx} className="split-breakdown-item">
                {String(leg.mode || '').replace('_', ' ')}: ₹{Number(leg.amount || 0).toLocaleString('en-IN')}
              </span>
            ))}
          </div>
        ) : entry.split_missing ? (
          <span className="split-missing">Split details unavailable</span>
        ) : null)}
    </div>
  );

  const formatEntryType = (entry) => {
    if (entry.expense_name || entry.type_label) return entry.expense_name || entry.type_label;
    const map = {
      DRIVER_PURCHASE: 'Driver Purchase',
      OFFICE_PURCHASE: 'Office Purchase',
      PURCHASE_CREDIT_PAYMENT: 'Credit Settlement',
      PURCHASE_RETURN: 'Purchase Return',
      PURCHASE_RETURN_SETTLEMENT: 'Return Credit Settlement',
      DRIVER_PURCHASE_EXPENSE: 'Driver Expense',
      OFFICE_EXPENSE: 'Office Expense',
    };
    return map[entry.type] || entry.category || entry.type;
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const { exportCurrentBalancePdf } = await import('../../utils/exportCurrentBalancePdf');
      await exportCurrentBalancePdf({
        date,
        metrics,
        entries,
        balanceTitle,
      });
      toast.success('PDF report exported successfully');
    } catch (err) {
      console.error('Failed to export PDF:', err);
      toast.error(err.message || 'Failed to export PDF');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="cb-modal-overlay">
      <div className="cb-modal-content">
        <div className="cb-modal-header">
          <div>
            <h2>{balanceTitle} · Line Items</h2>
            <p>All cash in and cash out transactions for {date || 'selected period'}</p>
          </div>
          <div className="cb-header-actions">
            <button
              className="btn-export"
              onClick={handleExport}
              disabled={loading || isExporting}
              title="Export to PDF"
            >
              {isExporting ? (
                <span>Exporting...</span>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                  </svg>
                  Export
                </>
              )}
            </button>
            <button className="btn-close" onClick={onClose} title="Close modal">
              ×
            </button>
          </div>
        </div>

        <div className="cb-modal-body">
          <div className="cb-summary-row">
            {metrics.map((metric) => (
              <div className="cb-summary-card" key={metric.title}>
                <span className="cb-summary-label">{metric.title.toUpperCase()}</span>
                <span
                  className={`cb-summary-value ${
                    metric.title.includes('Cash In') || metric.title.includes('Balance')
                      ? 'success'
                      : metric.title.includes('Cash Out')
                      ? 'danger'
                      : 'primary'
                  }`}
                >
                  {metric.value}
                </span>
                {metric.paymentMethods && (
                  <span style={{ fontSize: '0.75rem', opacity: 0.8, marginTop: '2px' }}>
                    Online: ₹{Number(metric.paymentMethods.online || 0).toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            ))}
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>Loading entries...</div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#dc2626' }}>{error}</div>
          ) : (
            <div className="cb-tables-grid">
              {/* Cash In Table */}
              <div className="cb-table-panel">
                <div className="cb-table-header success-bg">
                  <div className="cb-table-title">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline>
                      <polyline points="16 7 22 7 22 13"></polyline>
                    </svg>
                    Cash In
                    <span className="cb-count">- {cashInEntries.length} entries</span>
                  </div>
                  <div className="cb-table-header-amounts">
                    <span>Cash: ₹{totalInCashAmount.toLocaleString('en-IN')}</span>
                    {Math.abs(totalInAmount - totalInCashAmount) > 0.01 && (
                      <span className="cb-sub-total">All: ₹{totalInAmount.toLocaleString('en-IN')}</span>
                    )}
                  </div>
                </div>
                <div className="cb-table-wrapper">
                  <table className="cb-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Ref</th>
                        <th>Source</th>
                        <th>Type</th>
                        <th>Mode</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashInEntries.length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8' }}>
                            No entries found
                          </td>
                        </tr>
                      ) : (
                        cashInEntries.map((entry, idx) => (
                          <tr key={idx}>
                            <td className="col-time">{formatTime(entry.timestamp)}</td>
                            <td className="col-ref">
                              {entry.display_reference || entry.reference_id}
                            </td>
                            <td className="col-source">
                              <span style={{ fontWeight: 600, color: '#1e293b' }}>
                                {entry.source || entry.payee || 'Customer'}
                              </span>
                            </td>
                            <td className="col-type">
                              <span style={{ fontWeight: 600, color: '#0052cc' }}>
                                {formatEntryType(entry)}
                              </span>
                              {entry.description && entry.description !== (entry.expense_name || entry.type) && (
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{entry.description}</div>
                              )}
                            </td>
                            <td className="col-mode">
                              {renderModeCell(entry)}
                            </td>
                            <td className="col-amount success">+{entry.amount}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cash Out Table */}
              <div className="cb-table-panel">
                <div className="cb-table-header danger-bg">
                  <div className="cb-table-title">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 17 13.5 8.5 8.5 13.5 2 7"></polyline>
                      <polyline points="16 17 22 17 22 11"></polyline>
                    </svg>
                    Cash Out
                    <span className="cb-count">- {cashOutEntries.length} entries</span>
                  </div>
                  <div className="cb-table-header-amounts">
                    <span>Cash: ₹{totalOutCashAmount.toLocaleString('en-IN')}</span>
                    {Math.abs(totalOutAmount - totalOutCashAmount) > 0.01 && (
                      <span className="cb-sub-total">All: ₹{totalOutAmount.toLocaleString('en-IN')}</span>
                    )}
                  </div>
                </div>
                <div className="cb-table-wrapper">
                  <table className="cb-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Ref</th>
                        <th>Payee</th>
                        <th>Type</th>
                        <th>Mode</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashOutEntries.length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8' }}>
                            No entries found
                          </td>
                        </tr>
                      ) : (
                        cashOutEntries.map((entry, idx) => (
                          <tr key={idx}>
                            <td className="col-time">{formatTime(entry.timestamp)}</td>
                            <td className="col-ref">
                              {entry.display_reference || entry.reference_id}
                            </td>
                            <td className="col-source">
                              <span style={{ fontWeight: 600, color: '#1e293b' }}>
                                {entry.payee || entry.source || 'N/A'}
                              </span>
                            </td>
                            <td className="col-type">
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <span style={{ fontWeight: 600, color: '#b91c1c' }}>
                                  {formatEntryType(entry)}
                                </span>
                                {entry.description && entry.description !== (entry.expense_name || entry.category) && (
                                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                                    {entry.description}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="col-mode">
                              {renderModeCell(entry)}
                            </td>
                            <td className="col-amount danger">-{entry.amount}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="cb-modal-footer">
          <div className="cb-formula">
            Opening {openingStr} + Cash In {cashInStr} - Cash Out {cashOutStr}
          </div>
          <div className="cb-final-balance">
            {balanceTitle} <span>{currentStr}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CurrentBalanceModal;
