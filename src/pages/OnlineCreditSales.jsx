import './Invoice.css';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import Header from '../components/layout/Header';
import Sidebar from '../components/layout/Sidebar';
import {
  getCashierCreditSales,
  getCashierCreditSalePaymentHistory,
  getCashierOnlineSales,
  reconcileCashierOnlineSales,
  settleCashierCreditSale,
} from '../services/cashierApi';

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function OnlineCreditSales() {
  const [dateRange, setDateRange] = useState(() => {
    const today = todayIso();
    return { startDate: today, endDate: today };
  });
  const [activeTab, setActiveTab] = useState('online'); // 'online' | 'credit'
  const [loading, setLoading] = useState(false);

  const [onlineData, setOnlineData] = useState({
    summary: { onlineSalesCount: 0, expectedTotal: 0, totalReceivedFromIoc: 0, pendingDifference: 0 },
    sales: [],
    reconciliations: [],
  });

  const [creditSales, setCreditSales] = useState([]);

  // Reconciliation form
  const [receivedAmount, setReceivedAmount] = useState('');
  const [reconDate, setReconDate] = useState(todayIso());
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [reconSaving, setReconSaving] = useState(false);

  // Credit settle + history modals
  const [settleTarget, setSettleTarget] = useState(null);
  const [settleAmt, setSettleAmt] = useState('');
  const [settleMode, setSettleMode] = useState('CASH');
  const [settleNotes, setSettleNotes] = useState('');
  const [settleSaving, setSettleSaving] = useState(false);

  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [onlineRes, creditRes] = await Promise.all([
        getCashierOnlineSales(dateRange),
        getCashierCreditSales(dateRange, 'ALL'),
      ]);
      if (onlineRes?.data) {
        setOnlineData(onlineRes.data);
      }
      setCreditSales(creditRes?.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load online / credit sales');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveReconciliation = async (e) => {
    e.preventDefault();
    if (receivedAmount === '' || Number(receivedAmount) < 0) {
      toast.error('Please enter valid amount received from IOC');
      return;
    }
    setReconSaving(true);
    try {
      const res = await reconcileCashierOnlineSales({
        reconciliation_date: reconDate,
        period_start: dateRange?.startDate || reconDate,
        period_end: dateRange?.endDate || reconDate,
        received_amount: Number(receivedAmount),
        reference_no: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(res?.message || 'Reconciliation saved');
      setReceivedAmount('');
      setReferenceNo('');
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to save reconciliation');
    } finally {
      setReconSaving(false);
    }
  };

  const handleOpenHistory = async (sale) => {
    setHistoryTarget(sale);
    setHistoryLoading(true);
    try {
      const res = await getCashierCreditSalePaymentHistory(sale.id || sale.saleId);
      setHistoryRows(res?.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load payment history');
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveCreditSettle = async (e) => {
    e.preventDefault();
    if (!settleTarget) return;
    setSettleSaving(true);
    try {
      await settleCashierCreditSale(settleTarget.id || settleTarget.saleId, {
        amount: Number(settleAmt),
        payment_method: settleMode,
        notes: settleNotes.trim() || undefined,
      });
      toast.success('Credit payment recorded');
      setSettleTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to settle credit sale');
    } finally {
      setSettleSaving(false);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="page-content">
        <Header dateRange={dateRange} onApplyRange={setDateRange} />
        <main className="page-main">
          <div style={{ marginBottom: '16px' }}>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Online / Credit Sales</h1>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Bulk IOC online sales reconciliation and customer credit sales tracking
            </p>
          </div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button
          type="button"
          className={activeTab === 'online' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('online')}
        >
          Online Sales (IOC) — {onlineData.summary?.onlineSalesCount || 0}
        </button>
        <button
          type="button"
          className={activeTab === 'credit' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('credit')}
        >
          Credit Sales — {creditSales.length}
        </button>
      </div>

      {loading && <div className="card" style={{ padding: '18px' }}>Loading sales...</div>}

      {!loading && activeTab === 'online' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-label">Expected Online Sales (IOC)</div>
              <div className="metric-value">{formatCurrency(onlineData.summary?.expectedTotal || 0)}</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Bulk Amount Received from IOC</div>
              <div className="metric-value" style={{ color: '#15803d' }}>
                {formatCurrency(onlineData.summary?.totalReceivedFromIoc || 0)}
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Difference / Receivable</div>
              <div className="metric-value" style={{ color: Number(onlineData.summary?.pendingDifference || 0) > 0 ? '#c2410c' : '#15803d' }}>
                {formatCurrency(onlineData.summary?.pendingDifference || 0)}
              </div>
            </div>
          </div>

          {/* Bulk IOC Reconciliation Form */}
          <form className="card" style={{ padding: '16px' }} onSubmit={handleSaveReconciliation}>
            <h3 style={{ marginTop: 0 }}>Reconcile Total Online Amount Received from IOC</h3>
            <p style={{ fontSize: '13px', color: '#475569', marginTop: 0 }}>
              Enter the bulk amount received from IOC for the selected period ({dateRange?.startDate} to {dateRange?.endDate}).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
              <div>
                <label className="form-label">Amount Received from IOC (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={receivedAmount}
                  onChange={(e) => setReceivedAmount(e.target.value)}
                  placeholder="Enter bulk amount"
                  required
                />
              </div>
              <div>
                <label className="form-label">Reconciliation Date *</label>
                <input
                  type="date"
                  className="form-input"
                  value={reconDate}
                  onChange={(e) => setReconDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="form-label">Bank / IOC Reference #</label>
                <input className="form-input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Notes</label>
                <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn-primary" disabled={reconSaving}>
                {reconSaving ? 'Saving...' : 'Save Reconciliation'}
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Reconciliation History</h3>
            <table className="table" style={{ width: '100%' }}>
              <thead>
                <tr><th>Date</th><th>Period</th><th>Expected</th><th>Received</th><th>Difference</th><th>Status</th><th>Reference</th><th>Recorded By</th></tr>
              </thead>
              <tbody>
                {!(onlineData.reconciliations || []).length ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '16px' }}>No reconciliations recorded yet.</td></tr>
                ) : onlineData.reconciliations.map((r) => (
                  <tr key={r.id}>
                    <td>{String(r.reconciliationDate).slice(0, 10)}</td>
                    <td>{String(r.periodStart).slice(0, 10)} to {String(r.periodEnd).slice(0, 10)}</td>
                    <td>{formatCurrency(r.expectedAmount)}</td>
                    <td>{formatCurrency(r.receivedAmount)}</td>
                    <td>{formatCurrency(r.differenceAmount)}</td>
                    <td><strong>{r.status}</strong></td>
                    <td>{r.referenceNo}</td>
                    <td>{r.recordedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Online Sales Entries ({(onlineData.sales || []).length})</h3>
            <table className="table invoice-table" style={{ width: '100%' }}>
              <thead>
                <tr><th>Date</th><th>Booking #</th><th>Customer</th><th>Consumer #</th><th>Driver</th><th>Items</th><th>Cylinder (₹)</th><th>Transport incl. tax (₹)</th><th>Expected from IOC</th></tr>
              </thead>
              <tbody>
                {!(onlineData.sales || []).length ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', padding: '16px' }}>No online sales in this range.</td></tr>
                ) : onlineData.sales.map((s) => (
                  <tr key={s.id}>
                    <td>{s.saleDate}</td>
                    <td>{s.bookingNumber}</td>
                    <td>{s.customerName}</td>
                    <td>{s.consumerNumber}</td>
                    <td>{s.driverName}</td>
                    <td>{s.itemsSummary}</td>
                    <td>{s.cylinderAmount == null ? '—' : formatCurrency(s.cylinderAmount)}</td>
                    <td>
                      {formatCurrency(Number(s.transportationCharge || 0) + Number(s.transportationTax || 0))}
                      {s.transportationCash && <div><small>Cash with driver</small></div>}
                    </td>
                    <td><strong>{formatCurrency(s.totalAmount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && activeTab === 'credit' && (
        <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
          <h3 style={{ marginTop: 0 }}>Credit Sales</h3>
          <table className="table" style={{ width: '100%' }}>
            <thead>
              <tr><th>Date</th><th>Customer</th><th>Driver</th><th>Total</th><th>Received</th><th>Pending</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {!creditSales.length ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '16px' }}>No credit sales found in this range.</td></tr>
              ) : creditSales.map((s) => {
                const pending = Number(s.pendingAmount ?? s.pending_amount ?? 0);
                const received = Number(s.amountReceived ?? s.amount_received ?? 0);
                const total = Number(s.totalAmount ?? s.total_amount ?? 0);
                return (
                  <tr key={s.id || s.saleId}>
                    <td>{s.date || s.sale_date || String(s.createdAt || s.created_at || '').slice(0, 10)}</td>
                    <td>{s.customerName || s.customer_name || '-'}</td>
                    <td>{s.driverName || s.driver_name || '-'}</td>
                    <td>{formatCurrency(total)}</td>
                    <td>{formatCurrency(received)}</td>
                    <td style={{ color: '#c2410c', fontWeight: 700 }}>{formatCurrency(pending)}</td>
                    <td>{s.creditStatus || s.credit_status || 'PENDING'}</td>
                    <td style={{ display: 'flex', gap: '6px' }}>
                      {pending > 0 && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                          onClick={() => {
                            setSettleTarget(s);
                            setSettleAmt(String(pending));
                            setSettleMode('CASH');
                            setSettleNotes('');
                          }}
                        >
                          Collect
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '5px 10px', fontSize: '12px' }}
                        onClick={() => handleOpenHistory(s)}
                      >
                        History
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {settleTarget && (
        <div className="modal-overlay" onClick={() => !settleSaving && setSettleTarget(null)}>
          <div className="modal-card" style={{ maxWidth: '420px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Collect Credit Payment</h3>
            <form onSubmit={handleSaveCreditSettle} style={{ display: 'grid', gap: '10px' }}>
              <div>
                <label className="form-label">Amount (₹)</label>
                <input type="number" step="0.01" min="0.01" className="form-input" value={settleAmt} onChange={(e) => setSettleAmt(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Payment Mode</label>
                <select className="form-input" value={settleMode} onChange={(e) => setSettleMode(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="form-label">Notes</label>
                <input className="form-input" value={settleNotes} onChange={(e) => setSettleNotes(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn-secondary" onClick={() => setSettleTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={settleSaving}>{settleSaving ? 'Saving...' : 'Confirm'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyTarget && (
        <div className="modal-overlay" onClick={() => setHistoryTarget(null)}>
          <div className="modal-card" style={{ maxWidth: '580px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Payment History</h3>
            {historyLoading ? <p>Loading...</p> : !historyRows.length ? <p>No payments recorded yet.</p> : (
              <table className="table" style={{ width: '100%' }}>
                <thead><tr><th>Date</th><th>Amount</th><th>Mode</th><th>Notes</th><th>Recorded By</th></tr></thead>
                <tbody>
                  {historyRows.map((p) => (
                    <tr key={p.id}>
                      <td>{p.paymentDate || p.payment_date || p.createdAtFormatted || '-'}</td>
                      <td>{formatCurrency(p.amount)}</td>
                      <td>{p.paymentMethod || p.payment_method || '-'}</td>
                      <td>{p.notes || '—'}</td>
                      <td>{p.recordedBy || p.recorded_by || 'Cashier'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
              <button type="button" className="btn-secondary" onClick={() => setHistoryTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
        </main>
      </div>
    </div>
  );
}
