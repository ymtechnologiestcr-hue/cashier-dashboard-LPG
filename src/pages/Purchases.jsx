import { useCallback, useEffect, useMemo, useState } from 'react';
import './Invoice.css';
import './Purchases.css';
import { toast } from 'sonner';
import Header from '../components/layout/Header';
import Sidebar from '../components/layout/Sidebar';
import PurchaseEntryModal from '../components/purchases/PurchaseEntryModal';
import {
  createCashierOfficePurchase,
  getCashierDriverPurchases,
  getCashierOfficePurchases,
  getCashierPurchaseCatalog,
  getCashierPurchaseCreditHistory,
  getCashierPurchaseReturns,
  getTodaysCashFlow,
  settleCashierDriverPurchase,
  settleCashierPurchaseCredit,
  settleCashierPurchaseReturn,
} from '../services/cashierApi';

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const todayIso = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

export default function Purchases() {
  const [dateRange, setDateRange] = useState(() => {
    const today = todayIso();
    return { startDate: today, endDate: today };
  });
  const [activeTab, setActiveTab] = useState('driver'); // 'driver' | 'return' | 'office' | 'credit'
  const [loading, setLoading] = useState(false);

  const [catalog, setCatalog] = useState([]);
  const [driverPurchases, setDriverPurchases] = useState([]);
  const [returnPurchases, setReturnPurchases] = useState([]);
  const [officePurchases, setOfficePurchases] = useState([]);
  const [availableCash, setAvailableCash] = useState(null);

  // Reusable Purchase Entry modal state (driver purchase & purchase return)
  const [entryModal, setEntryModal] = useState(null); // { mode: 'driver' | 'return', target }
  const [entrySaving, setEntrySaving] = useState(false);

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
      const [catRes, drvRes, retRes, offRes, cashRes] = await Promise.all([
        getCashierPurchaseCatalog(),
        getCashierDriverPurchases(dateRange),
        getCashierPurchaseReturns(dateRange),
        getCashierOfficePurchases(dateRange),
        getTodaysCashFlow().catch(() => null),
      ]);
      setCatalog(catRes?.data || []);
      setDriverPurchases(drvRes?.data || []);
      setReturnPurchases(retRes?.data || []);
      setOfficePurchases(offRes?.data || []);
      if (cashRes?.success) {
        setAvailableCash(Number(cashRes.currentBalance ?? 0));
      }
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
    const ret = returnPurchases
      .filter((p) => p.invoiceAmount !== null && p.pendingAmount > 0 && p.settlementMode === 'CREDIT')
      .map((p) => ({
        key: `RETURN-${p.id}`,
        sourceType: 'RETURN',
        referenceId: p.id,
        label: `${p.loadLabel} (${p.driverName})`,
        party: p.driverName,
        invoice: p.invoiceNumber || p.ervNumber || '-',
        items: p.itemsSummary,
        total: p.invoiceAmount,
        paid: p.amountPaid,
        pending: p.pendingAmount,
        status: p.settlementStatus,
        date: p.createdAt ? String(p.createdAt).slice(0, 10) : '-',
      }));
    return [...drv, ...off, ...ret];
  }, [driverPurchases, officePurchases, returnPurchases]);

  const summary = useMemo(() => {
    const driverPendingCount = driverPurchases.filter((d) => d.invoiceAmount === null).length;
    const officeTotal = officePurchases.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const creditPendingTotal = creditItems.reduce((s, c) => s + Number(c.pending || 0), 0);
    const settledCashBank =
      driverPurchases.reduce(
        (s, d) =>
          s +
          (d.settlementMode === 'CASH' || d.settlementMode === 'BANK'
            ? Number(d.invoiceAmount || 0)
            : Number(d.amountPaid || 0)),
        0
      ) +
      officePurchases.reduce(
        (s, o) =>
          s +
          (o.settlementMode === 'CASH' || o.settlementMode === 'BANK'
            ? Number(o.totalAmount || 0)
            : Number(o.amountPaid || 0)),
        0
      );
    return { driverPendingCount, officeTotal, creditPendingTotal, settledCashBank };
  }, [driverPurchases, officePurchases, creditItems]);

  const handleOpenEntryModal = (mode, item) => {
    setEntryModal({ mode, target: item });
  };

  const handleConfirmEntryModal = async (payload) => {
    if (!entryModal?.target) return;
    setEntrySaving(true);
    try {
      const res =
        entryModal.mode === 'return'
          ? await settleCashierPurchaseReturn(entryModal.target.id, payload)
          : await settleCashierDriverPurchase(entryModal.target.id, payload);
      toast.success(
        res?.message ||
          (entryModal.mode === 'return' ? 'Purchase return updated' : 'Driver purchase updated')
      );
      setEntryModal(null);
      await loadAll();
      return null;
    } catch (err) {
      const message = err.message || 'Failed to save entry';
      toast.error(message);
      return message;
    } finally {
      setEntrySaving(false);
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
    if (officeMode === 'CASH' && availableCash !== null && officeCalc.total > availableCash + 0.001) {
      toast.error(
        `Insufficient cash balance. Available ${formatCurrency(availableCash)}, required ${formatCurrency(officeCalc.total)}. Please try again later when the balance is available, or choose Bank / Credit.`
      );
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
    if (
      creditPayMode === 'CASH' &&
      creditTarget.sourceType !== 'RETURN' &&
      availableCash !== null &&
      Number(creditPayAmt || 0) > availableCash + 0.001
    ) {
      toast.error(
        `Insufficient cash balance. Available ${formatCurrency(availableCash)}, required ${formatCurrency(creditPayAmt)}. Please try again later when the balance is available, or choose Bank Transfer / UPI.`
      );
      return;
    }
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

  const statusPillClass = (status) => {
    const s = String(status || '').toUpperCase();
    if (s === 'SETTLED') return 'settled';
    if (s === 'PARTIAL') return 'partial';
    return 'pending';
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="page-content">
        <Header dateRange={dateRange} onApplyRange={setDateRange} />
        <main className="page-main pur-page">
          <div className="pur-header-bar">
            <div className="pur-heading-block">
              <h1>Purchases</h1>
              <p>Manage driver purchase invoices, office purchases, GST &amp; credit settlements</p>
            </div>

            <div className="pur-tabs" role="tablist" aria-label="Purchase sections">
              {[
                { key: 'driver', label: 'Driver Purchases', count: driverPurchases.length },
                { key: 'return', label: 'Purchase Return', count: returnPurchases.length },
                { key: 'office', label: 'Office Purchases', count: officePurchases.length },
                { key: 'credit', label: 'Credit Settlements', count: creditItems.length },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.key}
                  className={`pur-tab ${activeTab === t.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(t.key)}
                >
                  <span>{t.label}</span>
                  <span className="pur-tab-count">{t.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 4-Column Compact KPI Row */}
          <div className="pur-metrics-grid">
            <div className="pur-metric-card amber">
              <div className="pur-metric-label">Driver Invoices Awaiting Amount</div>
              <div className="pur-metric-value">{summary.driverPendingCount}</div>
            </div>
            <div className="pur-metric-card blue">
              <div className="pur-metric-label">Office Purchases (Range)</div>
              <div className="pur-metric-value">{formatCurrency(summary.officeTotal)}</div>
            </div>
            <div className="pur-metric-card orange">
              <div className="pur-metric-label">Pending Credit Payable</div>
              <div className="pur-metric-value orange">{formatCurrency(summary.creditPendingTotal)}</div>
            </div>
            <div className="pur-metric-card green">
              <div className="pur-metric-label">Settled (Cash / Bank)</div>
              <div className="pur-metric-value green">{formatCurrency(summary.settledCashBank)}</div>
            </div>
          </div>

          {loading && <div className="pur-card pur-loading">Loading purchases...</div>}

          {/* Driver Purchases Tab */}
          {!loading && activeTab === 'driver' && (
            <div className="pur-card">
              <div className="pur-card-header">
                <h3>Driver Submitted Purchase Invoices</h3>
                <span className="pur-count-pill">{driverPurchases.length} records</span>
              </div>
              <div className="pur-table-wrap">
                <table className="pur-table">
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
                      <tr><td colSpan={8} className="pur-empty-cell">No driver purchase loads found for this range.</td></tr>
                    ) : driverPurchases.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.loadLabel}</strong><br /><small style={{ color: '#64748b' }}>{item.tripLabel}</small></td>
                        <td>{item.driverName}</td>
                        <td>{item.items?.some(line => line.amount != null || line.taxableValue != null)
                          ? item.items.map(line => (
                            <div key={line.id}>
                              {line.name} × {line.quantity} · {formatCurrency(line.totalValue ?? line.amount)}
                              {line.gstRate > 0 ? ` (GST ${line.gstRate}%)` : ''}
                            </div>
                          ))
                          : item.itemsSummary}</td>
                        <td>
                          {item.invoiceNumber}
                          {item.invoiceUrl && (
                            <>
                              <br />
                              <a href={item.invoiceUrl} target="_blank" rel="noreferrer" className="pur-link">
                                View Invoice
                              </a>
                            </>
                          )}
                        </td>
                        <td>
                          {item.invoiceAmount !== null ? formatCurrency(item.invoiceAmount) : <em style={{ color: '#64748b' }}>Not Entered</em>}
                          {item.gstAmount > 0 && (
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              GST {formatCurrency(item.gstAmount)} ({item.gstSplitType === 'IGST' ? 'IGST' : 'CGST+SGST'})
                            </div>
                          )}
                        </td>
                        <td>{item.settlementMode || '-'}</td>
                        <td>
                          <span className={`pur-status-pill ${statusPillClass(item.settlementStatus)}`}>
                            {item.settlementStatus}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="pur-btn-primary pur-btn-sm"
                            onClick={() => handleOpenEntryModal('driver', item)}
                          >
                            {item.invoiceAmount === null ? 'Enter Amount' : 'Update'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Purchase Return Tab */}
          {!loading && activeTab === 'return' && (
            <div className="pur-card">
              <div className="pur-card-header">
                <h3>Empty / Defective Purchase Returns</h3>
                <span className="pur-count-pill">{returnPurchases.length} records</span>
              </div>
              <div className="pur-table-wrap">
                <table className="pur-table">
                  <thead>
                    <tr>
                      <th>Load / Trip</th>
                      <th>Driver</th>
                      <th>Items</th>
                      <th>Invoice / ERV #</th>
                      <th>Amount (₹)</th>
                      <th>Mode</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!returnPurchases.length ? (
                      <tr><td colSpan={8} className="pur-empty-cell">No purchase return loads found for this range.</td></tr>
                    ) : returnPurchases.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.loadLabel}</strong><br /><small style={{ color: '#64748b' }}>{item.tripLabel}</small></td>
                        <td>{item.driverName}</td>
                        <td>{item.items?.some(line => line.amount != null || line.taxableValue != null)
                          ? item.items.map(line => (
                            <div key={line.id}>
                              {line.name} × {line.quantity} · {formatCurrency(line.totalValue ?? line.amount)}
                              {line.gstRate > 0 ? ` (GST ${line.gstRate}%)` : ''}
                            </div>
                          ))
                          : item.itemsSummary}</td>
                        <td>
                          {item.invoiceNumber || item.ervNumber || '-'}
                          {item.invoiceUrl && (
                            <>
                              <br />
                              <a href={item.invoiceUrl} target="_blank" rel="noreferrer" className="pur-link">
                                View Invoice
                              </a>
                            </>
                          )}
                        </td>
                        <td>
                          {item.invoiceAmount !== null ? formatCurrency(item.invoiceAmount) : <em style={{ color: '#64748b' }}>Not Entered</em>}
                          {item.gstAmount > 0 && (
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              GST {formatCurrency(item.gstAmount)} ({item.gstSplitType === 'IGST' ? 'IGST' : 'CGST+SGST'})
                            </div>
                          )}
                        </td>
                        <td>{item.settlementMode || '-'}</td>
                        <td>
                          <span className={`pur-status-pill ${statusPillClass(item.settlementStatus)}`}>
                            {item.settlementStatus}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="pur-btn-primary pur-btn-sm"
                            onClick={() => handleOpenEntryModal('return', item)}
                          >
                            {item.invoiceAmount === null ? 'Enter Amount' : 'Update'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Office Purchases Tab (2-column split: Form | Register) */}
          {!loading && activeTab === 'office' && (
            <div className="pur-office-layout">
              <form className="pur-card" onSubmit={handleCreateOfficePurchase}>
                <div className="pur-card-header">
                  <h3>New Office Purchase</h3>
                </div>
                <div className="pur-form-grid">
                  <div>
                    <label className="pur-form-label">Party Name *</label>
                    <input className="pur-form-input" value={partyName} onChange={(e) => setPartyName(e.target.value)} required />
                  </div>
                  <div>
                    <label className="pur-form-label">Invoice Number</label>
                    <input className="pur-form-input" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
                  </div>
                  <div className="pur-col-span-2">
                    <label className="pur-form-label">Stock Management Item (Category)</label>
                    <select
                      className="pur-form-input"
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
                    <label className="pur-form-label">Item Name *</label>
                    <input className="pur-form-input" value={customItemName} onChange={(e) => setCustomItemName(e.target.value)} required />
                  </div>
                  <div>
                    <label className="pur-form-label">Category</label>
                    <input className="pur-form-input" value={customCategoryName} onChange={(e) => setCustomCategoryName(e.target.value)} placeholder="e.g. NFRA" />
                  </div>
                  <div>
                    <label className="pur-form-label">Rate (₹) *</label>
                    <input type="number" step="0.01" min="0" className="pur-form-input" value={rate} onChange={(e) => setRate(e.target.value)} required />
                  </div>
                  <div>
                    <label className="pur-form-label">Quantity *</label>
                    <input type="number" step="0.01" min="0.01" className="pur-form-input" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
                  </div>
                  <div>
                    <label className="pur-form-label">GST Rate (%)</label>
                    <select className="pur-form-input" value={gstRate} onChange={(e) => setGstRate(e.target.value)}>
                      <option value="0">0%</option>
                      <option value="5">5%</option>
                      <option value="12">12%</option>
                      <option value="18">18%</option>
                      <option value="28">28%</option>
                    </select>
                  </div>
                  <div>
                    <label className="pur-form-label">Settlement Mode *</label>
                    <select className="pur-form-input" value={officeMode} onChange={(e) => setOfficeMode(e.target.value)}>
                      <option value="CASH">Cash (Reduces Cash)</option>
                      <option value="BANK">Bank (Reduces Bank)</option>
                      <option value="CREDIT">Credit (Pay Later)</option>
                    </select>
                  </div>
                  <div className="pur-col-span-2">
                    <label className="pur-form-label">Purchase Date *</label>
                    <input type="date" className="pur-form-input" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} required />
                  </div>
                </div>

                {selectedProductId && (
                  <label className="pur-checkbox-row">
                    <input type="checkbox" checked={updateStock} onChange={(e) => setUpdateStock(e.target.checked)} />
                    Add purchased quantity to stock inventory
                  </label>
                )}

                <div className="pur-office-summary">
                  <div>Taxable: <strong>{formatCurrency(officeCalc.taxable)}</strong></div>
                  <div>GST ({gstRate}%): <strong>{formatCurrency(officeCalc.gst)}</strong></div>
                  <div className="pur-office-summary-total">
                    <span>Total: <strong>{formatCurrency(officeCalc.total)}</strong></span>
                    <button type="submit" className="pur-btn-primary" disabled={officeSaving}>
                      {officeSaving ? 'Saving...' : 'Save Purchase'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="pur-card">
                <div className="pur-card-header">
                  <h3>Office Purchase Register</h3>
                  <span className="pur-count-pill">{officePurchases.length} records</span>
                </div>
                <div className="pur-table-wrap">
                  <table className="pur-table">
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
                        <tr><td colSpan={10} className="pur-empty-cell">No office purchases recorded yet.</td></tr>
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
                          <td>
                            {op.settlementMode}{' '}
                            <span className={`pur-status-pill ${statusPillClass(op.settlementStatus)}`}>
                              {op.settlementStatus}
                            </span>
                          </td>
                          <td>
                            {op.settlementMode === 'CREDIT' && (
                              <button type="button" className="pur-btn-secondary pur-btn-sm" onClick={() => handleOpenCreditHistory('OFFICE', op.id, op.purchaseNumber)}>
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
            </div>
          )}

          {/* Credit Settlements Tab */}
          {!loading && activeTab === 'credit' && (
            <div className="pur-card">
              <div className="pur-card-header">
                <h3>Pending Credit Purchases</h3>
                <span className="pur-count-pill">{creditItems.length} pending</span>
              </div>
              <div className="pur-table-wrap">
                <table className="pur-table">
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
                      <tr><td colSpan={9} className="pur-empty-cell">No pending credit purchases.</td></tr>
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
                        <td className="pur-actions-cell">
                          <button type="button" className="pur-btn-primary pur-btn-sm" onClick={() => handleOpenCreditSettle(item)}>
                            Settle
                          </button>
                          <button type="button" className="pur-btn-secondary pur-btn-sm" onClick={() => handleOpenCreditHistory(item.sourceType, item.referenceId, item.label)}>
                            History
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Redesigned Purchase Entry / Return Modal */}
          {entryModal && (
            <PurchaseEntryModal
              target={entryModal.target}
              mode={entryModal.mode}
              availableCash={availableCash}
              saving={entrySaving}
              onClose={() => { if (!entrySaving) setEntryModal(null); }}
              onConfirm={handleConfirmEntryModal}
            />
          )}

          {/* Credit Settlement Modal */}
          {creditTarget && (
            <div className="pur-modal-overlay" onClick={() => !creditSaving && setCreditTarget(null)}>
              <div className="pur-modal-card" onClick={(e) => e.stopPropagation()}>
                <h3>Settle Purchase Credit — {creditTarget.label}</h3>
                <p className="pur-modal-sub">Pending Balance: <strong>{formatCurrency(creditTarget.pending)}</strong></p>
                <form onSubmit={handleSaveCreditSettle}>
                  <div className="pur-form-grid">
                    <div>
                      <label className="pur-form-label">Amount (₹) *</label>
                      <input type="number" step="0.01" min="0.01" max={creditTarget.pending} className="pur-form-input" value={creditPayAmt} onChange={(e) => setCreditPayAmt(e.target.value)} required />
                    </div>
                    <div>
                      <label className="pur-form-label">Payment Mode *</label>
                      <select className="pur-form-input" value={creditPayMode} onChange={(e) => setCreditPayMode(e.target.value)}>
                        <option value="CASH">Cash</option>
                        <option value="BANK">Bank Transfer / UPI</option>
                      </select>
                    </div>
                    <div>
                      <label className="pur-form-label">Payment Date *</label>
                      <input type="date" className="pur-form-input" value={creditPayDate} onChange={(e) => setCreditPayDate(e.target.value)} required />
                    </div>
                    <div>
                      <label className="pur-form-label">Reference #</label>
                      <input className="pur-form-input" value={creditPayRef} onChange={(e) => setCreditPayRef(e.target.value)} />
                    </div>
                    <div className="pur-col-span-2">
                      <label className="pur-form-label">Notes</label>
                      <input className="pur-form-input" value={creditPayNotes} onChange={(e) => setCreditPayNotes(e.target.value)} />
                    </div>
                  </div>
                  <div className="pur-modal-actions">
                    <button type="button" className="pur-btn-secondary" onClick={() => setCreditTarget(null)}>Cancel</button>
                    <button type="submit" className="pur-btn-primary" disabled={creditSaving}>{creditSaving ? 'Saving...' : 'Confirm Settlement'}</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Credit Payment History Modal */}
          {historyTarget && (
            <div className="pur-modal-overlay" onClick={() => setHistoryTarget(null)}>
              <div className="pur-modal-card wide" onClick={(e) => e.stopPropagation()}>
                <h3>Credit Payment History — {historyTarget.label}</h3>
                {historyLoading ? <p className="pur-modal-sub">Loading...</p> : !historyRows.length ? <p className="pur-modal-sub">No payments recorded yet.</p> : (
                  <div className="pur-table-wrap">
                    <table className="pur-table">
                      <thead>
                        <tr><th>Date</th><th>Amount</th><th>Mode</th><th>Ref</th><th>Notes</th><th>By</th></tr>
                      </thead>
                      <tbody>
                        {historyRows.map((h) => (
                          <tr key={h.id}>
                            <td>{String(h.paymentDate).slice(0, 10)}</td>
                            <td>{formatCurrency(h.amount)}</td>
                            <td>{h.paymentMode}</td>
                            <td>{h.paymentReference || '-'}</td>
                            <td>{h.notes || '-'}</td>
                            <td>{h.recordedByName || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="pur-modal-actions">
                  <button type="button" className="pur-btn-secondary" onClick={() => setHistoryTarget(null)}>Close</button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
