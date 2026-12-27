import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './Invoice.css';
import { toast } from 'sonner';
import Header from '../components/layout/Header';
import Sidebar from '../components/layout/Sidebar';
import {
  createCashierOfficePurchase,
  getCashierDriverPurchases,
  getCashierOfficePurchases,
  getCashierPurchaseCatalog,
  getCashierPurchaseCreditHistory,
  settleCashierDriverPurchase,
  settleCashierPurchaseCredit,
} from '../services/cashierApi';

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function Purchases() {
  const [dateRange, setDateRange] = useState(() => {
    const today = todayIso();
    return { startDate: today, endDate: today };
  });
  const [activeTab, setActiveTab] = useState('driver'); // 'driver' | 'office' | 'credit'
  const [loading, setLoading] = useState(false);

  const [catalog, setCatalog] = useState([]);
  const [driverPurchases, setDriverPurchases] = useState([]);
  const [officePurchases, setOfficePurchases] = useState([]);

  // Driver purchase settlement modal state
  const [driverTarget, setDriverTarget] = useState(null);
  const dialog = useRef(null);
  useEffect(() => {
    if (driverTarget) dialog.current?.showModal();
  }, [driverTarget]);
  const [legacyAmount, setLegacyAmount] = useState('');
  const [lineAmounts, setLineAmounts] = useState({});
  const driverItems = driverTarget?.items || [];
  const drvAmount = driverItems.length
    ? (driverItems.reduce((sum, item) => sum + Math.round(Number(lineAmounts[item.id] || 0) * 100), 0) / 100).toFixed(2)
    : legacyAmount;
  const [drvTaxable, setDrvTaxable] = useState('');
  const [drvGst, setDrvGst] = useState('');
  const [drvMode, setDrvMode] = useState('CASH');
  const [drvRemarks, setDrvRemarks] = useState('');
  const [drvSaving, setDrvSaving] = useState(false);

  // Office purchase form state
  const [partyName, setPartyName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [customItemName, setCustomItemName] = useState('');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [rate, setRate] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [gstRate, setGstRate] = useState('18');
  const [officeMode, setOfficeMode] = useState('CASH');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [officeNotes, setOfficeNotes] = useState('');
  const [updateStock, setUpdateStock] = useState(true);
  const [officeSaving, setOfficeSaving] = useState(false);

  // Credit settlement modal state
  const [creditTarget, setCreditTarget] = useState(null);
  const [creditPayAmt, setCreditPayAmt] = useState('');
  const [creditPayMode, setCreditPayMode] = useState('CASH');
  const [creditPayRef, setCreditPayRef] = useState('');
  const [creditPayDate, setCreditPayDate] = useState(todayIso());
  const [creditPayNotes, setCreditPayNotes] = useState('');
  const [creditSaving, setCreditSaving] = useState(false);

  // Credit history modal state
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, drvRes, offRes] = await Promise.all([
        getCashierPurchaseCatalog(),
        getCashierDriverPurchases(dateRange),
        getCashierOfficePurchases(dateRange),
      ]);
      setCatalog(catRes?.data || []);
      setDriverPurchases(drvRes?.data || []);
      setOfficePurchases(offRes?.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const officeCalc = useMemo(() => {
    const r = Number(rate || 0);
    const q = Number(quantity || 0);
    const g = Number(gstRate || 0);
    const taxable = Math.round(r * q * 100) / 100;
    const gst = Math.round(((taxable * g) / 100) * 100) / 100;
    const total = Math.round((taxable + gst) * 100) / 100;
    return { taxable, gst, total };
  }, [rate, quantity, gstRate]);

  const creditItems = useMemo(() => {
    const drv = driverPurchases
      .filter((p) => p.invoiceAmount !== null && p.pendingAmount > 0 && p.settlementMode === 'CREDIT')
      .map((p) => ({
        key: `DRIVER-${p.id}`,
        sourceType: 'DRIVER',
        referenceId: p.id,
        label: `${p.loadLabel} (${p.driverName})`,
        party: p.driverName,
        invoice: p.invoiceNumber,
        items: p.itemsSummary,
        total: p.invoiceAmount,
        paid: p.amountPaid,
        pending: p.pendingAmount,
        status: p.settlementStatus,
        date: p.createdAt ? String(p.createdAt).slice(0, 10) : '-',
      }));
    const off = officePurchases
      .filter((p) => p.pendingAmount > 0 && p.settlementMode === 'CREDIT')
      .map((p) => ({
        key: `OFFICE-${p.id}`,
        sourceType: 'OFFICE',
        referenceId: p.id,
        label: p.purchaseNumber,
        party: p.partyName,
        invoice: p.invoiceNumber,
        items: `${p.categoryName} - ${p.itemName} x ${p.quantity}`,
        total: p.totalAmount,
        paid: p.amountPaid,
        pending: p.pendingAmount,
        status: p.settlementStatus,
        date: p.purchaseDate ? String(p.purchaseDate).slice(0, 10) : '-',
      }));
    return [...drv, ...off];
  }, [driverPurchases, officePurchases]);

  const summary = useMemo(() => {
    const driverPendingCount = driverPurchases.filter((d) => d.invoiceAmount === null).length;
    const officeTotal = officePurchases.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const creditPendingTotal = creditItems.reduce((s, c) => s + Number(c.pending || 0), 0);
    const settledCashBank =
      driverPurchases
        .filter((d) => d.settlementMode === 'CASH' || d.settlementMode === 'BANK')
        .reduce((s, d) => s + Number(d.invoiceAmount || 0), 0) +
      officePurchases
        .filter((o) => o.settlementMode === 'CASH' || o.settlementMode === 'BANK')
        .reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    return { driverPendingCount, officeTotal, creditPendingTotal, settledCashBank };
  }, [driverPurchases, officePurchases, creditItems]);

  const handleOpenDriverSettle = (item) => {
    setDriverTarget(item);
    setLegacyAmount(item.invoiceAmount !== null ? String(item.invoiceAmount) : '');
    const lines = item.items || [];
    setLineAmounts(Object.fromEntries(lines.map(line => [
      line.id, line.amount ?? (lines.length === 1 ? item.invoiceAmount : null) ?? '',
    ])));
    setDrvTaxable(item.taxableValue !== null ? String(item.taxableValue) : '');
    setDrvGst(item.gstAmount !== null ? String(item.gstAmount) : '');
    setDrvMode(item.settlementMode || 'CASH');
    setDrvRemarks(item.cashierRemarks || '');
  };

  const handleSaveDriverSettle = async (e) => {
    e.preventDefault();
    if (!driverTarget) return;
    if (!Number(drvAmount) || Number(drvAmount) <= 0) {
      toast.error('Please enter a valid purchase amount');
      return;
    }
    setDrvSaving(true);
    try {
      const res = await settleCashierDriverPurchase(driverTarget.id, {
        invoice_amount: Number(drvAmount),
        items: driverItems.length ? driverItems.map(({ id, quantity }) => ({
          id, quantity, amount: Number(lineAmounts[id]),
        })) : undefined,
        taxable_value: drvTaxable !== '' ? Number(drvTaxable) : undefined,
        gst_amount: drvGst !== '' ? Number(drvGst) : undefined,
        settlement_mode: drvMode,
        cashier_remarks: drvRemarks,
      });
      toast.success(res?.message || 'Driver purchase updated');
      setDriverTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Failed to save driver purchase');
    } finally {
      setDrvSaving(false);
    }
  };

  const handleSelectCatalogProduct = (pid) => {
    setSelectedProductId(pid);
    const prod = catalog.find((p) => String(p.id) === String(pid));
    if (prod) {
      setCustomItemName(prod.name);
      setCustomCategoryName(prod.categoryName);
      if (!rate && prod.price > 0) setRate(String(prod.price));
    }
  };

  const handleCreateOfficePurchase = async (e) => {
    e.preventDefault();
    if (!partyName.trim() || !customItemName.trim()) {
      toast.error('Party name and item name are required');
      return;
    }
    if (!Number(rate) || Number(rate) <= 0 || !Number(quantity) || Number(quantity) <= 0) {
      toast.error('Enter valid rate and quantity');
      return;
    }
    setOfficeSaving(true);
    try {
      const res = await createCashierOfficePurchase({
        party_name: partyName.trim(),
        invoice_number: invoiceNumber.trim() || undefined,
        product_id: selectedProductId ? Number(selectedProductId) : undefined,
        category_name: customCategoryName.trim() || undefined,
        item_name: customItemName.trim(),
        rate: Number(rate),
        quantity: Number(quantity),
        gst_rate: Number(gstRate || 0),
        settlement_mode: officeMode,
        purchase_date: purchaseDate,
        notes: officeNotes.trim() || undefined,
        update_stock: Boolean(selectedProductId && updateStock),
      });
      toast.success(res?.message || 'Office purchase saved');
      setPartyName('');
      setInvoiceNumber('');
      setSelectedProductId('');
      setCustomItemName('');
      setCustomCategoryName('');
      setRate('');
      setQuantity('1');
      setOfficeNotes('');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Failed to create office purchase');
    } finally {
      setOfficeSaving(false);
    }
  };

  const handleOpenCreditSettle = (item) => {
    setCreditTarget(item);
    setCreditPayAmt(String(item.pending));
    setCreditPayMode('CASH');
    setCreditPayRef('');
    setCreditPayDate(todayIso());
    setCreditPayNotes('');
  };

  const handleSaveCreditSettle = async (e) => {
    e.preventDefault();
    if (!creditTarget) return;
    setCreditSaving(true);
    try {
      const res = await settleCashierPurchaseCredit({
        source_type: creditTarget.sourceType,
        reference_id: creditTarget.referenceId,
        amount: Number(creditPayAmt),
        payment_mode: creditPayMode,
        payment_reference: creditPayRef.trim() || undefined,
        payment_date: creditPayDate,
        notes: creditPayNotes.trim() || undefined,
      });
      toast.success(res?.message || 'Credit settled');
      setCreditTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Failed to settle credit');
    } finally {
      setCreditSaving(false);
    }
  };

  const handleOpenCreditHistory = async (sourceType, referenceId, label) => {
    setHistoryTarget({ label, sourceType, referenceId });
    setHistoryLoading(true);
    try {
      const res = await getCashierPurchaseCreditHistory(sourceType, referenceId);
      setHistoryRows(res?.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load payment history');
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="page-content">
        <Header dateRange={dateRange} onApplyRange={setDateRange} />
        <main className="page-main">
          <div style={{ marginBottom: '16px' }}>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Purchases</h1>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Manage driver purchase invoices, office purchases, GST &amp; credit settlements
            </p>
          </div>
      {/* KPI Cards */}
      <div className="metrics-grid" style={{ marginBottom: '20px' }}>
        <div className="metric-card">
          <div className="metric-label">Driver Invoices Awaiting Amount</div>
          <div className="metric-value">{summary.driverPendingCount}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Office Purchases (Range)</div>
          <div className="metric-value">{formatCurrency(summary.officeTotal)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Pending Credit Payable</div>
          <div className="metric-value" style={{ color: '#c2410c' }}>
            {formatCurrency(summary.creditPendingTotal)}
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Settled (Cash / Bank)</div>
          <div className="metric-value" style={{ color: '#15803d' }}>
            {formatCurrency(summary.settledCashBank)}
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          { key: 'driver', label: `Driver Purchases (${driverPurchases.length})` },
          { key: 'office', label: `Office Purchases (${officePurchases.length})` },
          { key: 'credit', label: `Credit Settlements (${creditItems.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            className={activeTab === t.key ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <div className="card" style={{ padding: '18px' }}>Loading purchases...</div>}

      {/* Driver Purchases Tab */}
      {!loading && activeTab === 'driver' && (
        <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
          <h3 style={{ marginTop: 0 }}>Driver Submitted Purchase Invoices</h3>
          <table className="table invoice-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Load / Trip</th>
                <th>Driver</th>
                <th>Items</th>
                <th>Invoice #</th>
                <th>Amount (₹)</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!driverPurchases.length ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '18px' }}>No driver purchase loads found for this range.</td></tr>
              ) : driverPurchases.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.loadLabel}</strong><br /><small>{item.tripLabel}</small></td>
                  <td>{item.driverName}</td>
                  <td>{item.items?.some(line => line.amount != null)
                    ? item.items.map(line => <div key={line.id}>{line.name} × {line.quantity} · {formatCurrency(line.amount)} ({formatCurrency(line.rate)}/unit)</div>)
                    : item.itemsSummary}</td>
                  <td>
                    {item.invoiceNumber}
                    {item.invoiceUrl && (
                      <>
                        <br />
                        <a href={item.invoiceUrl} target="_blank" rel="noreferrer" style={{ fontSize: '12px' }}>
                          View Invoice
                        </a>
                      </>
                    )}
                  </td>
                  <td>{item.invoiceAmount !== null ? formatCurrency(item.invoiceAmount) : <em>Not Entered</em>}</td>
                  <td>{item.settlementMode || '-'}</td>
                  <td>{item.settlementStatus}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '6px 10px', fontSize: '12px' }}
                      onClick={() => handleOpenDriverSettle(item)}
                    >
                      {item.invoiceAmount === null ? 'Enter Amount' : 'Update'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Office Purchases Tab */}
      {!loading && activeTab === 'office' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <form className="card" style={{ padding: '18px' }} onSubmit={handleCreateOfficePurchase}>
            <h3 style={{ marginTop: 0 }}>New Office Purchase Entry</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
              <div>
                <label className="form-label">Party Name *</label>
                <input className="form-input" value={partyName} onChange={(e) => setPartyName(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Invoice Number</label>
                <input className="form-input" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Stock Management Item (Category)</label>
                <select
                  className="form-input"
                  value={selectedProductId}
                  onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                >
                  <option value="">-- Select Stock Item / Custom --</option>
                  {catalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.categoryName} - {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Item Name *</label>
                <input className="form-input" value={customItemName} onChange={(e) => setCustomItemName(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Category</label>
                <input className="form-input" value={customCategoryName} onChange={(e) => setCustomCategoryName(e.target.value)} placeholder="e.g. NFRA" />
              </div>
              <div>
                <label className="form-label">Rate (₹) *</label>
                <input type="number" step="0.01" min="0" className="form-input" value={rate} onChange={(e) => setRate(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Quantity *</label>
                <input type="number" step="0.01" min="0.01" className="form-input" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">GST Rate (%)</label>
                <select className="form-input" value={gstRate} onChange={(e) => setGstRate(e.target.value)}>
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>
              <div>
                <label className="form-label">Settlement Mode *</label>
                <select className="form-input" value={officeMode} onChange={(e) => setOfficeMode(e.target.value)}>
                  <option value="CASH">Cash (Reduces Cash Balance)</option>
                  <option value="BANK">Bank (Reduces Bank Balance)</option>
                  <option value="CREDIT">Credit (Pay Later)</option>
                </select>
              </div>
              <div>
                <label className="form-label">Purchase Date *</label>
                <input type="date" className="form-input" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} required />
              </div>
            </div>

            {selectedProductId && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '10px', fontSize: '13px' }}>
                <input type="checkbox" checked={updateStock} onChange={(e) => setUpdateStock(e.target.checked)} />
                Add purchased quantity to stock inventory
              </label>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '14px', padding: '12px', background: '#f8fafc', borderRadius: '8px' }}>
              <div>Taxable Value: <strong>{formatCurrency(officeCalc.taxable)}</strong></div>
              <div>GST ({gstRate}%): <strong>{formatCurrency(officeCalc.gst)}</strong></div>
              <div style={{ fontSize: '16px' }}>Total Amount: <strong>{formatCurrency(officeCalc.total)}</strong></div>
              <button type="submit" className="btn-primary" disabled={officeSaving}>
                {officeSaving ? 'Saving...' : 'Save Office Purchase'}
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Office Purchase Register</h3>
            <table className="table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Purchase #</th>
                  <th>Party</th>
                  <th>Category / Item</th>
                  <th>Rate × Qty</th>
                  <th>Taxable</th>
                  <th>GST</th>
                  <th>Total</th>
                  <th>Mode / Status</th>
                  <th>History</th>
                </tr>
              </thead>
              <tbody>
                {!officePurchases.length ? (
                  <tr><td colSpan={10} style={{ textAlign: 'center', padding: '18px' }}>No office purchases recorded yet.</td></tr>
                ) : officePurchases.map((op) => (
                  <tr key={op.id}>
                    <td>{String(op.purchaseDate).slice(0, 10)}</td>
                    <td><strong>{op.purchaseNumber}</strong></td>
                    <td>{op.partyName}</td>
                    <td>{op.categoryName} — {op.itemName}</td>
                    <td>{formatCurrency(op.rate)} × {op.quantity}</td>
                    <td>{formatCurrency(op.taxableValue)}</td>
                    <td>{formatCurrency(op.gstAmount)} ({op.gstRate}%)</td>
                    <td><strong>{formatCurrency(op.totalAmount)}</strong></td>
                    <td>{op.settlementMode} / {op.settlementStatus}</td>
                    <td>
                      {op.settlementMode === 'CREDIT' && (
                        <button type="button" className="btn-secondary" style={{ padding: '4px 8px', fontSize: '12px' }} onClick={() => handleOpenCreditHistory('OFFICE', op.id, op.purchaseNumber)}>
                          History
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Credit Settlements Tab */}
      {!loading && activeTab === 'credit' && (
        <div className="card" style={{ padding: '16px', overflowX: 'auto' }}>
          <h3 style={{ marginTop: 0 }}>Pending Credit Purchases</h3>
          <table className="table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Type</th>
                <th>Ref</th>
                <th>Date</th>
                <th>Party / Driver</th>
                <th>Items</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Pending</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!creditItems.length ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '18px' }}>No pending credit purchases.</td></tr>
              ) : creditItems.map((item) => (
                <tr key={item.key}>
                  <td>{item.sourceType}</td>
                  <td><strong>{item.label}</strong></td>
                  <td>{item.date}</td>
                  <td>{item.party}</td>
                  <td>{item.items}</td>
                  <td>{formatCurrency(item.total)}</td>
                  <td>{formatCurrency(item.paid)}</td>
                  <td style={{ color: '#c2410c', fontWeight: 700 }}>{formatCurrency(item.pending)}</td>
                  <td style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="btn-primary" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => handleOpenCreditSettle(item)}>
                      Settle
                    </button>
                    <button type="button" className="btn-secondary" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => handleOpenCreditHistory(item.sourceType, item.referenceId, item.label)}>
                      History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Driver Purchase Amount Modal */}
      {driverTarget && (
        <dialog ref={dialog} className="invoice-dialog" aria-labelledby="invoice-heading"
          onCancel={e => drvSaving ? e.preventDefault() : setDriverTarget(null)}
          onClick={e => { if (!drvSaving && e.target === e.currentTarget) setDriverTarget(null); }}>
          <div className="invoice-content">
            <h3 id="invoice-heading" style={{ marginTop: 0 }}>Purchase amounts · {driverTarget.loadLabel}</h3>
            <p style={{ fontSize: '13px', color: '#475569' }}>
              {driverTarget.driverName} · Invoice {driverTarget.invoiceNumber}
            </p>
            <form onSubmit={handleSaveDriverSettle} style={{ display: 'grid', gap: '10px' }}>
              {driverItems.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  {driverTarget.invoiceAmount != null && driverItems.every(item => item.amount == null) && (
                    <p>Previous invoice total {formatCurrency(driverTarget.invoiceAmount)}. Enter the breakdown below.</p>
                  )}
                  <table className="table" style={{ width: '100%' }}>
                    <thead><tr><th>Item</th><th>Qty</th><th>Amount (₹)</th><th>Rate (₹/unit)</th></tr></thead>
                    <tbody>{driverItems.map(item => (
                      <tr key={item.id}>
                        <td>{item.name}</td><td>{item.quantity}</td>
                        <td><input type="number" min="0" step="0.01" required className="form-input"
                          aria-label={`Amount for ${item.name}`} style={{ minWidth: 100 }}
                          value={lineAmounts[item.id] ?? ''}
                          onChange={e => setLineAmounts({ ...lineAmounts, [item.id]: e.target.value })} /></td>
                        <td>{lineAmounts[item.id] !== '' && item.quantity > 0
                          ? formatCurrency(Number(lineAmounts[item.id]) / item.quantity) : '—'}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              <div>
                <label className="form-label" htmlFor="driver-invoice-total">Total Purchase Amount (₹)</label>
                <input id="driver-invoice-total" type="number" step="0.01" min="0.01" className="form-input"
                  readOnly={driverItems.length > 0} value={drvAmount} onChange={e => setLegacyAmount(e.target.value)} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="form-label">Taxable Value (Optional)</label>
                  <input type="number" step="0.01" min="0" className="form-input" value={drvTaxable} onChange={(e) => setDrvTaxable(e.target.value)} />
                </div>
                <div>
                  <label className="form-label">GST Amount (Optional)</label>
                  <input type="number" step="0.01" min="0" className="form-input" value={drvGst} onChange={(e) => setDrvGst(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="form-label">Settlement Mode *</label>
                <select className="form-input" value={drvMode} onChange={(e) => setDrvMode(e.target.value)}>
                  <option value="CASH">Cash (Reduces Cash Balance)</option>
                  <option value="BANK">Bank (Reduces Bank Balance)</option>
                  <option value="CREDIT">Credit (Settle Later)</option>
                </select>
              </div>
              <div>
                <label className="form-label">Remarks</label>
                <input className="form-input" value={drvRemarks} onChange={(e) => setDrvRemarks(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="btn-secondary" disabled={drvSaving} onClick={() => setDriverTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={drvSaving}>{drvSaving ? 'Saving...' : 'Save Settlement'}</button>
              </div>
            </form>
          </div>
        </dialog>
      )}

      {/* Credit Settlement Modal */}
      {creditTarget && (
        <div className="modal-overlay" onClick={() => !creditSaving && setCreditTarget(null)}>
          <div className="modal-card" style={{ maxWidth: '440px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Settle Purchase Credit — {creditTarget.label}</h3>
            <p style={{ fontSize: '13px', color: '#475569' }}>Pending Balance: <strong>{formatCurrency(creditTarget.pending)}</strong></p>
            <form onSubmit={handleSaveCreditSettle} style={{ display: 'grid', gap: '10px' }}>
              <div>
                <label className="form-label">Amount (₹) *</label>
                <input type="number" step="0.01" min="0.01" max={creditTarget.pending} className="form-input" value={creditPayAmt} onChange={(e) => setCreditPayAmt(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Payment Mode *</label>
                <select className="form-input" value={creditPayMode} onChange={(e) => setCreditPayMode(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank Transfer / UPI</option>
                </select>
              </div>
              <div>
                <label className="form-label">Payment Date *</label>
                <input type="date" className="form-input" value={creditPayDate} onChange={(e) => setCreditPayDate(e.target.value)} required />
              </div>
              <div>
                <label className="form-label">Reference #</label>
                <input className="form-input" value={creditPayRef} onChange={(e) => setCreditPayRef(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Notes</label>
                <input className="form-input" value={creditPayNotes} onChange={(e) => setCreditPayNotes(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="btn-secondary" onClick={() => setCreditTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={creditSaving}>{creditSaving ? 'Saving...' : 'Confirm Settlement'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit Payment History Modal */}
      {historyTarget && (
        <div className="modal-overlay" onClick={() => setHistoryTarget(null)}>
          <div className="modal-card" style={{ maxWidth: '580px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Credit Payment History — {historyTarget.label}</h3>
            {historyLoading ? <p>Loading...</p> : !historyRows.length ? <p>No payments recorded yet.</p> : (
              <table className="table" style={{ width: '100%' }}>
                <thead>
                  <tr><th>Date</th><th>Amount</th><th>Mode</th><th>Ref</th><th>Notes</th><th>By</th></tr>
                </thead>
                <tbody>
                  {historyRows.map((h) => (
                    <tr key={h.id}>
                      <td>{String(h.paymentDate).slice(0, 10)}</td>
                      <td>{formatCurrency(h.amount)}</td>
                      <td>{h.paymentMode}</td>
                      <td>{h.paymentReference}</td>
                      <td>{h.notes || '-'}</td>
                      <td>{h.recordedByName}</td>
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
