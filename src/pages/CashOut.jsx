import Header from '../components/layout/Header';
import Sidebar from '../components/layout/Sidebar';
import { useEffect, useMemo, useState } from 'react';
import {
  deleteOfficeExpense,
  getCashOutExpenseRequests,
  getTodayOfficeExpenses,
  getTodaysCashFlow,
  recordOfficeExpense,
  reviewCashOutExpenseRequest,
  uploadSupportingDocument,
} from '../services/cashierApi';
import { exportToExcel } from '../utils/reportExportUtils';

const formatCurrency = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

const API_SERVER_ROOT = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api')
  .replace(/\/api$/, '');
const resolveImageUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${API_SERVER_ROOT}${url}`;
  return url;
};

const formatTimeAgo = (value) => {
  if (!value) return 'Unknown time';
  const target = new Date(value);
  const diffMs = Date.now() - target.getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return target.toLocaleString('en-IN');
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) {
    const diffMinutes = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `${diffMinutes}m ago`;
  }
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
};

const getInitials = (name) =>
  String(name || 'NA')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const formatOdometerRange = (startReading, endReading) => {
  const start = Number(startReading || 0);
  const end = Number(endReading || 0);
  if (start > 0 && end > 0) return `Odometer: ${start.toLocaleString('en-IN')} - ${end.toLocaleString('en-IN')}`;
  if (start > 0) return `Odometer: ${start.toLocaleString('en-IN')} - -`;
  return 'Odometer: -';
};

function todayIso() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

const EXPENSE_CATEGORIES = [
  'Salary',
  'Utility',
  'Vehicle Expenses',
  'Office Maintenance',
  'Stationery',
  'Travel',
  'Delivery Agent Expenses',
  'Other Expenses',
];

const VEHICLE_EXPENSE_TYPES = ['Diesel', 'Repair', 'Service', 'Other'];

const PAYMENT_MODES = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CARD', label: 'Card' },
];

const isVehicleCategory = (cat) =>
  ['vehicle expenses', 'vehicle'].includes(String(cat || '').trim().toLowerCase());

const isDeliveryAgentCategory = (cat) =>
  ['delivery agent expenses', 'delivery agent exp.', 'delivery agent'].includes(String(cat || '').trim().toLowerCase());

function CashOut() {
  const [dateRange, setDateRange] = useState(() => {
    const today = todayIso();
    return { startDate: today, endDate: today };
  });

  // Form state
  const [selectedCategory, setSelectedCategory] = useState('Vehicle Expenses');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [expenseType, setExpenseType] = useState('Diesel');
  const [voucherNumber, setVoucherNumber] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIso);
  const [description, setDescription] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(null);
  const [officePaymentMode, setOfficePaymentMode] = useState('CASH');
  const [officeTxnId, setOfficeTxnId] = useState('');
  const [officeError, setOfficeError] = useState('');
  const [officeSuccess, setOfficeSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Data state
  const [todayExpenses, setTodayExpenses] = useState([]);
  const [availableCash, setAvailableCash] = useState(null);
  const [expenseRequests, setExpenseRequests] = useState([]);
  const [expenseSummary, setExpenseSummary] = useState({ pendingApprovals: 0, approvedToday: 0 });
  const [reportFilter, setReportFilter] = useState('ALL'); // 'ALL' | 'VEHICLE' | 'DELIVERY_AGENT' | 'OFFICE'
  const [deletingId, setDeletingId] = useState(null);

  // Approval modal state
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [payingExpense, setPayingExpense] = useState(null);
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [paymentTxnId, setPaymentTxnId] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [reviewingId, setReviewingId] = useState(null);

  // Lightbox zoom viewer
  const [zoomingImage, setZoomingImage] = useState(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [rotateDeg, setRotateDeg] = useState(0);

  const handleOpenZoom = (image) => {
    setZoomingImage(image);
    setZoomScale(1);
    setRotateDeg(0);
  };

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  const fetchOfficeExpenses = async () => {
    try {
      const res = await getTodayOfficeExpenses(dateRange);
      if (res.success) setTodayExpenses(res.data || []);
    } catch {
      // keep existing state
    }
  };

  const fetchExpenseRequests = async () => {
    try {
      const res = await getCashOutExpenseRequests(dateRange);
      if (res.success) {
        setExpenseRequests(res.data || []);
        setExpenseSummary(res.summary || { pendingApprovals: 0, approvedToday: 0 });
      }
    } catch {
      // ignore initial error alert spam
    }
  };

  const fetchAvailableCash = async () => {
    try {
      const res = await getTodaysCashFlow(dateRange);
      if (res.success) {
        setAvailableCash(Number(res.currentBalance || 0));
      }
    } catch {
      // server enforces on submit
    }
  };

  useEffect(() => {
    fetchOfficeExpenses();
    fetchExpenseRequests();
    fetchAvailableCash();
  }, [dateRange]);

  const kpis = useMemo(() => {
    let vehicleTotal = 0;
    let deliveryAgentTotal = Number(expenseSummary.approvedToday || 0);
    let officeTotal = 0;

    for (const item of todayExpenses) {
      const amt = Number(item.amount || 0);
      if (isVehicleCategory(item.category)) vehicleTotal += amt;
      else if (isDeliveryAgentCategory(item.category)) deliveryAgentTotal += amt;
      else officeTotal += amt;
    }

    const totalExpenses = vehicleTotal + deliveryAgentTotal + officeTotal;
    return {
      totalExpenses,
      vehicleTotal,
      deliveryAgentTotal,
      officeTotal,
      totalCashOut: totalExpenses,
    };
  }, [todayExpenses, expenseSummary.approvedToday]);

  const filteredEntries = useMemo(() => {
    if (reportFilter === 'VEHICLE') {
      return todayExpenses.filter((e) => isVehicleCategory(e.category));
    }
    if (reportFilter === 'DELIVERY_AGENT') {
      return todayExpenses.filter((e) => isDeliveryAgentCategory(e.category));
    }
    if (reportFilter === 'OFFICE') {
      return todayExpenses.filter(
        (e) => !isVehicleCategory(e.category) && !isDeliveryAgentCategory(e.category)
      );
    }
    return todayExpenses;
  }, [todayExpenses, reportFilter]);

  const buildDetailsText = (e) => {
    if (isVehicleCategory(e.category)) {
      return [e.vehicleNumber, e.expenseType].filter(Boolean).join(' · ') || e.description || '—';
    }
    return [e.voucherNumber ? `Voucher: ${e.voucherNumber}` : null, e.description]
      .filter(Boolean)
      .join(' · ') || '—';
  };

  const handleSubmit = async () => {
    setOfficeError('');
    setOfficeSuccess('');

    const numeric = Number(String(amount || '').replace(/[^0-9.-]+/g, '')) || 0;
    if (!numeric || numeric <= 0) {
      setOfficeError('Please enter a valid expense amount.');
      return;
    }

    if (isVehicleCategory(selectedCategory) && !vehicleNumber.trim()) {
      setOfficeError('Vehicle Number is required for Vehicle Expenses.');
      return;
    }

    const trimmedTxnId = officeTxnId.trim();
    if (officePaymentMode !== 'CASH' && !trimmedTxnId) {
      setOfficeError('Transaction ID is required for non-cash payments.');
      return;
    }

    if (officePaymentMode === 'CASH' && availableCash !== null && numeric > availableCash) {
      setOfficeError(
        `Insufficient cash balance. Available ${formatCurrency(availableCash)}, expense ${formatCurrency(numeric)}. Pay via UPI/Card/Bank Transfer instead.`
      );
      return;
    }

    setSubmitting(true);
    try {
      let billUrl = null;
      if (receiptFile) {
        const uploadRes = await uploadSupportingDocument(receiptFile);
        billUrl = uploadRes?.url || null;
      }

      await recordOfficeExpense({
        category: selectedCategory,
        amount: numeric,
        description,
        bill_url: billUrl,
        payment_mode: officePaymentMode,
        transaction_id: trimmedTxnId || null,
        vehicle_number: isVehicleCategory(selectedCategory) ? vehicleNumber.trim() : null,
        expense_type: isVehicleCategory(selectedCategory) ? expenseType : null,
        voucher_number: !isVehicleCategory(selectedCategory) ? voucherNumber.trim() || null : null,
        receipt_name: receiptName.trim() || null,
        expense_date: expenseDate || todayIso(),
      });

      setAmount('');
      setDescription('');
      setVehicleNumber('');
      setVoucherNumber('');
      setReceiptName('');
      setReceiptFile(null);
      setOfficePaymentMode('CASH');
      setOfficeTxnId('');
      setOfficeSuccess('Expense saved successfully.');
      await fetchOfficeExpenses();
      await fetchAvailableCash();
    } catch (err) {
      setOfficeError(err?.message || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entry) => {
    const idToDelete = entry.rawId || String(entry.id || '').replace(/^OE-/i, '');
    if (!idToDelete) return;
    if (!window.confirm(`Delete expense entry ${entry.id} (${formatCurrency(entry.amount)})?`)) return;

    setDeletingId(entry.id);
    try {
      await deleteOfficeExpense(idToDelete);
      await fetchOfficeExpenses();
      await fetchAvailableCash();
    } catch (err) {
      alert(err?.message || 'Failed to delete expense entry');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportExcel = () => {
    const label =
      reportFilter === 'VEHICLE'
        ? 'Vehicle_Expenses'
        : reportFilter === 'DELIVERY_AGENT'
        ? 'Delivery_Agent_Expenses'
        : reportFilter === 'OFFICE'
        ? 'Office_Expenses'
        : 'All_Cash_Out_Entries';
    const totalAmount = filteredEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
    exportToExcel({
      filename: `${label}_${dateRange.startDate}_to_${dateRange.endDate}.xlsx`,
      sheets: [
        {
          sheetName: label.slice(0, 31),
          headers: ['#', 'Date', 'Category', 'Details', 'Receipt Name', 'Amount (₹)', 'Payment Mode', 'Transaction ID'],
          data: filteredEntries.map((e, i) => [
            i + 1,
            e.date || '',
            e.category || '',
            buildDetailsText(e),
            e.receiptName || '',
            Number(e.amount || 0).toFixed(2),
            (e.paymentMode || 'CASH').replace('_', ' '),
            e.paymentReference || '',
          ]),
          totals: ['TOTAL', '', '', `${filteredEntries.length} entries`, '', totalAmount.toFixed(2), '', ''],
        },
      ],
    });
  };

  const handleExpenseReview = async (expenseId, status, paymentDetails = {}) => {
    setReviewingId(expenseId);
    setPaymentError('');
    try {
      await reviewCashOutExpenseRequest(expenseId, status, paymentDetails);
      if (selectedExpense?.id === expenseId) setSelectedExpense(null);
      if (payingExpense?.id === expenseId) setPayingExpense(null);
      await fetchExpenseRequests();
      await fetchAvailableCash();
    } catch (err) {
      const message = err?.message || `Failed to ${status === 'APPROVED' ? 'approve' : 'reject'} expense`;
      if (payingExpense?.id === expenseId) setPaymentError(message);
      else alert(message);
    } finally {
      setReviewingId(null);
    }
  };

  const openApprovePaymentModal = (expense) => {
    setPaymentError('');
    setPaymentMode('UPI');
    setPaymentTxnId('');
    setPayingExpense(expense);
  };

  const closeApprovePaymentModal = () => {
    if (payingExpense && reviewingId === payingExpense.id) return;
    setPayingExpense(null);
    setPaymentError('');
  };

  const handleApproveAndPay = async () => {
    if (!payingExpense) return;
    setPaymentError('');
    const trimmedTxnId = paymentTxnId.trim();
    if (paymentMode !== 'CASH' && !trimmedTxnId) {
      setPaymentError('Transaction ID is required for non-cash payments.');
      return;
    }
    if (paymentMode === 'CASH' && availableCash !== null && Number(payingExpense.amount || 0) > availableCash) {
      setPaymentError(
        `Insufficient cash balance. Available ${formatCurrency(availableCash)}, expense ${formatCurrency(payingExpense.amount)}. Pay via UPI/Card/Bank Transfer instead.`
      );
      return;
    }
    await handleExpenseReview(payingExpense.id, 'APPROVED', {
      paymentMode,
      transactionId: trimmedTxnId,
    });
  };

  const expenseImages = selectedExpense?.billUrl
    ? [{ label: 'Bill Photo', url: resolveImageUrl(selectedExpense.billUrl) }]
    : [];

  const odometerImages = [
    selectedExpense?.startOdometerImageUrl
      ? { label: 'Start Odometer', url: resolveImageUrl(selectedExpense.startOdometerImageUrl) }
      : null,
    selectedExpense?.endOdometerImageUrl
      ? { label: 'End Odometer', url: resolveImageUrl(selectedExpense.endOdometerImageUrl) }
      : null,
  ].filter(Boolean);

  const isVehicle = isVehicleCategory(selectedCategory);
  const isDeliveryAgentTab = isDeliveryAgentCategory(selectedCategory);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="page-content">
        <Header dateRange={dateRange} onApplyRange={setDateRange} />
        <main className="page-main">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Title bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Cash Out — Office Expense Entry</h1>
                <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
                  Available Cash Drawer: <strong style={{ color: '#0f766e' }}>{availableCash === null ? '—' : formatCurrency(availableCash)}</strong>
                  {expenseSummary.pendingApprovals > 0 ? (
                    <span style={{ marginLeft: '12px', color: '#dc2626', fontWeight: 600 }}>
                      · {expenseSummary.pendingApprovals} Pending Expense Approval{expenseSummary.pendingApprovals === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>

            {/* 5 KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '14px' }}>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#dbeafe', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '18px' }}>₹</div>
                <div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Today's Total Expenses</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>{formatCurrency(kpis.totalExpenses)}</div>
                </div>
              </div>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>🚚</div>
                <div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Vehicle Expenses</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>{formatCurrency(kpis.vehicleTotal)}</div>
                </div>
              </div>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#ede9fe', color: '#6d28d9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>👥</div>
                <div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Agent &amp; Godown Expenses</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>{formatCurrency(kpis.deliveryAgentTotal)}</div>
                </div>
              </div>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#ffedd5', color: '#c2410c', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>🏢</div>
                <div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Office Expenses</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>{formatCurrency(kpis.officeTotal)}</div>
                </div>
              </div>
              <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', borderRadius: '12px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px', color: '#fff' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(255,255,255,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>🧾</div>
                <div>
                  <div style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 600 }}>Total Cash Out</div>
                  <div style={{ fontSize: '18px', fontWeight: 800 }}>{formatCurrency(kpis.totalCashOut)}</div>
                </div>
              </div>
            </div>

            {/* Category Selector Pill Bar */}
            <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9' }}>
                {EXPENSE_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  const showBadge = isDeliveryAgentCategory(cat) && expenseSummary.pendingApprovals > 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setOfficeError('');
                        setOfficeSuccess('');
                      }}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: active ? '1px solid #dc2626' : '1px solid #cbd5e1',
                        background: active ? '#dc2626' : '#f8fafc',
                        color: active ? '#fff' : '#334155',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      {isDeliveryAgentCategory(cat) ? 'Agent & Godown Expenses' : cat}
                      {showBadge ? (
                        <span style={{
                          padding: '1px 6px',
                          borderRadius: '999px',
                          fontSize: '11px',
                          background: active ? '#fff' : '#dc2626',
                          color: active ? '#dc2626' : '#fff',
                          fontWeight: 700,
                        }}>
                          {expenseSummary.pendingApprovals}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* Delivery Agent Expenses Approval View */}
              {isDeliveryAgentTab ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>Agent &amp; Godown Expense Approvals</h2>
                      <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>Review bills &amp; odometer readings, then approve &amp; pay or reject.</p>
                    </div>
                  </div>
                  <div className="expense-list">
                    {expenseRequests.length ? (
                      expenseRequests.map((expense) => (
                        <div key={expense.id} className="expense-item">
                          <div className="expense-left">
                            <div className="expense-avatar">{getInitials(expense.createdByName)}</div>
                            <div className="expense-details">
                              <strong>{expense.createdByName}</strong>
                              <p>{expense.category} · {formatTimeAgo(expense.createdAt)}</p>
                              <p>{expense.createdByRole === 'GODOWN_MANAGER'
                                ? 'Godown Manager'
                                : formatOdometerRange(expense.startOdometerReading, expense.endOdometerReading)}</p>
                            </div>
                          </div>
                          <div className="expense-right">
                            <span className="expense-amount">{formatCurrency(expense.amount)}</span>
                            <button className="icon-btn" type="button" onClick={() => setSelectedExpense(expense)}>👁</button>
                            <button
                              type="button"
                              className="approve-pay-btn"
                              disabled={reviewingId === expense.id}
                              onClick={() => openApprovePaymentModal(expense)}
                            >
                              {reviewingId === expense.id ? 'Processing...' : '✓ Approve & Pay'}
                            </button>
                            <button
                              type="button"
                              className="reject-btn"
                              disabled={reviewingId === expense.id}
                              onClick={() => handleExpenseReview(expense.id, 'REJECTED')}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="expense-item expense-item-empty">No pending expense requests</div>
                    )}
                  </div>
                </div>
              ) : (
                /* Office / Vehicle Expense Entry Form */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                    {/* Left Column */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {isVehicle ? (
                        <>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                              Vehicle Number <span style={{ color: '#dc2626' }}>*</span>
                            </label>
                            <input
                              type="text"
                              value={vehicleNumber}
                              onChange={(e) => setVehicleNumber(e.target.value)}
                              placeholder="e.g. KL-08-AB-1234"
                              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                              Expense Type <span style={{ color: '#dc2626' }}>*</span>
                            </label>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              {VEHICLE_EXPENSE_TYPES.map((type) => (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => setExpenseType(type)}
                                  style={{
                                    padding: '7px 14px',
                                    borderRadius: '8px',
                                    border: expenseType === type ? '1px solid #dc2626' : '1px solid #cbd5e1',
                                    background: expenseType === type ? '#dc2626' : '#fff',
                                    color: expenseType === type ? '#fff' : '#334155',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {type}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            Voucher Number
                          </label>
                          <input
                            type="text"
                            value={voucherNumber}
                            onChange={(e) => setVoucherNumber(e.target.value)}
                            placeholder="Enter voucher number"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                          />
                        </div>
                      )}

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                          Receipt Name
                        </label>
                        <input
                          type="text"
                          value={receiptName}
                          onChange={(e) => setReceiptName(e.target.value)}
                          placeholder="e.g. Indian Oil Pump / KSEB / ABC Service"
                          style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                        />
                      </div>
                    </div>

                    {/* Right Column */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            Amount (₹) <span style={{ color: '#dc2626' }}>*</span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder="₹ 0"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            Date <span style={{ color: '#dc2626' }}>*</span>
                          </label>
                          <input
                            type="date"
                            value={expenseDate}
                            onChange={(e) => setExpenseDate(e.target.value)}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                          Description
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder={isVehicle ? 'e.g. Diesel for Delivery Vehicle' : 'What is this expense for?'}
                          style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            Payment Mode <span style={{ color: '#dc2626' }}>*</span>
                          </label>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '6px' }}>
                            {PAYMENT_MODES.map((m) => (
                              <label key={m.value} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', cursor: 'pointer', color: '#1e293b' }}>
                                <input
                                  type="radio"
                                  name="officePaymentMode"
                                  checked={officePaymentMode === m.value}
                                  onChange={() => {
                                    setOfficePaymentMode(m.value);
                                    setOfficeError('');
                                  }}
                                />
                                {m.label}
                              </label>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            {officePaymentMode === 'CASH' ? 'Transaction ID (Optional)' : 'Transaction ID *'}
                          </label>
                          <input
                            type="text"
                            value={officeTxnId}
                            onChange={(e) => setOfficeTxnId(e.target.value)}
                            placeholder="Enter Transaction ID"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Receipt Upload & Save row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <input
                        id="receipt-file-upload"
                        type="file"
                        accept="image/*,.pdf"
                        style={{ display: 'none' }}
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      />
                      {receiptFile ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                          {receiptPreviewUrl && receiptFile.type.startsWith('image/') ? (
                            <img src={receiptPreviewUrl} alt="preview" style={{ width: '36px', height: '36px', objectFit: 'cover', borderRadius: '6px' }} />
                          ) : (
                            <span style={{ fontSize: '20px' }}>📄</span>
                          )}
                          <div style={{ fontSize: '12px' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{receiptFile.name}</div>
                            <div style={{ color: '#64748b' }}>{Math.round(receiptFile.size / 1024)} KB</div>
                          </div>
                          {receiptPreviewUrl ? (
                            <button
                              type="button"
                              onClick={() => handleOpenZoom({ label: receiptFile.name, url: receiptPreviewUrl })}
                              style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                            >
                              👁 View
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setReceiptFile(null)}
                            style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label
                          htmlFor="receipt-file-upload"
                          style={{ padding: '8px 14px', borderRadius: '8px', border: '1px dashed #94a3b8', background: '#f8fafc', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
                        >
                          ⬆ Upload Receipt
                        </label>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {officeError ? <span style={{ color: '#dc2626', fontSize: '13px', fontWeight: 600 }}>{officeError}</span> : null}
                      {officeSuccess ? <span style={{ color: '#15803d', fontSize: '13px', fontWeight: 600 }}>{officeSuccess}</span> : null}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubmit}
                        style={{
                          padding: '10px 22px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#dc2626',
                          color: '#fff',
                          fontSize: '14px',
                          fontWeight: 700,
                          cursor: submitting ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {submitting ? 'Saving...' : '💾 Save Expense'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Recent Cash Out Entries Table */}
            <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>Recent Cash Out Entries</h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {[
                    { key: 'ALL', label: 'All' },
                    { key: 'VEHICLE', label: '🚚 Vehicle Report' },
                    { key: 'DELIVERY_AGENT', label: '👥 Delivery Agent Report' },
                    { key: 'OFFICE', label: '🏢 Office Report' },
                  ].map((btn) => (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => setReportFilter(btn.key)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: reportFilter === btn.key ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
                        background: reportFilter === btn.key ? '#dbeafe' : '#fff',
                        color: reportFilter === btn.key ? '#1e40af' : '#334155',
                      }}
                    >
                      {btn.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: 'none',
                      background: '#15803d',
                      color: '#fff',
                    }}
                  >
                    📊 Download Excel
                  </button>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#334155', textAlign: 'left' }}>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>#</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>Date</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>Category</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>Details</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>Receipt Name</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'right' }}>Amount (₹)</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700 }}>Payment Mode</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'center' }}>Receipt</th>
                      <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                          No cash out entries found for the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((entry, idx) => (
                        <tr key={entry.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 14px', color: '#64748b' }}>{idx + 1}</td>
                          <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{entry.date || '—'}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0f172a' }}>{entry.category}</td>
                          <td style={{ padding: '10px 14px', color: '#334155' }}>{buildDetailsText(entry)}</td>
                          <td style={{ padding: '10px 14px', color: '#334155' }}>{entry.receiptName || '—'}</td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                            {formatCurrency(entry.amount)}
                          </td>
                          <td style={{ padding: '10px 14px' }}>{(entry.paymentMode || 'CASH').replace('_', ' ')}</td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            {entry.billUrl ? (
                              <button
                                type="button"
                                onClick={() => handleOpenZoom({ label: entry.receiptName || entry.category, url: resolveImageUrl(entry.billUrl) })}
                                style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                👁 View
                              </button>
                            ) : (
                              <span style={{ color: '#94a3b8', fontSize: '12px' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <button
                              type="button"
                              disabled={deletingId === entry.id}
                              onClick={() => handleDeleteEntry(entry)}
                              title="Delete entry"
                              style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              {deletingId === entry.id ? '...' : '🗑'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </main>
      </div>

      {/* Expense Review Modal */}
      {selectedExpense ? (
        <div className="cashout-modal-backdrop" onClick={() => setSelectedExpense(null)}>
          <div className="cashout-modal" onClick={(event) => event.stopPropagation()}>
            <div className="cashout-modal-header">
              <div>
                <h3>{selectedExpense.createdByName}</h3>
                <p>{selectedExpense.category} · {formatCurrency(selectedExpense.amount)}</p>
              </div>
              <button className="icon-btn" type="button" onClick={() => setSelectedExpense(null)}>×</button>
            </div>

            <div className="cashout-modal-sections">
              <section className="cashout-modal-section">
                <h4>Expense Images</h4>
                {expenseImages.length ? (
                  <div className="cashout-modal-grid">
                    {expenseImages.map((item) => (
                      <div key={item.label} className="cashout-photo-card">
                        <div className="cashout-photo-header">
                          <p>{item.label}</p>
                          <button type="button" className="cashout-zoom-btn" onClick={() => handleOpenZoom(item)}>
                            🔍 Zoom &amp; Inspect
                          </button>
                        </div>
                        <div className="cashout-photo-wrapper" onClick={() => handleOpenZoom(item)}>
                          <img src={item.url} alt={item.label} className="cashout-photo" />
                          <div className="cashout-photo-hover-hint">🔍 Click to zoom</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cashout-photo-empty">No expense bill image</div>
                )}
              </section>

              <section className="cashout-modal-section">
                <h4>Odometer Images</h4>
                {odometerImages.length ? (
                  <div className="cashout-modal-grid">
                    {odometerImages.map((item) => (
                      <div key={item.label} className="cashout-photo-card">
                        <div className="cashout-photo-header">
                          <p>{item.label}</p>
                          <button type="button" className="cashout-zoom-btn" onClick={() => handleOpenZoom(item)}>
                            🔍 Zoom &amp; Inspect
                          </button>
                        </div>
                        <div className="cashout-photo-wrapper" onClick={() => handleOpenZoom(item)}>
                          <img src={item.url} alt={item.label} className="cashout-photo" />
                          <div className="cashout-photo-hover-hint">🔍 Click to zoom</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cashout-photo-empty">No odometer images</div>
                )}
              </section>
            </div>

            <div className="cashout-modal-footer">
              <button
                type="button"
                className="reject-btn"
                disabled={reviewingId === selectedExpense.id}
                onClick={() => handleExpenseReview(selectedExpense.id, 'REJECTED')}
              >
                Reject
              </button>
              <button
                type="button"
                className="approve-pay-btn"
                disabled={reviewingId === selectedExpense.id}
                onClick={() => openApprovePaymentModal(selectedExpense)}
              >
                {reviewingId === selectedExpense.id ? 'Processing...' : 'Approve & Pay'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Payment Modal */}
      {payingExpense ? (
        <div className="cashout-payment-backdrop" onClick={closeApprovePaymentModal}>
          <div className="cashout-payment-modal" onClick={(event) => event.stopPropagation()}>
            <div className="cashout-payment-header">
              <p className="cashout-payment-kicker">Secure Payment Gateway</p>
              <button className="icon-btn" type="button" onClick={closeApprovePaymentModal}>×</button>
            </div>
            <div className="cashout-payment-hero">
              <p>Paying to</p>
              <strong>{payingExpense.createdByName}</strong>
              <span>{payingExpense.category}</span>
              <h3>{formatCurrency(payingExpense.amount)}</h3>
            </div>
            <div className="cashout-payment-body">
              {availableCash !== null ? (
                <p className="cashout-payment-balance">Available cash: {formatCurrency(availableCash)}</p>
              ) : null}
              <label className="cashout-payment-label">Select payment method</label>
              <div className="cashout-payment-methods">
                {[
                  { value: 'UPI', label: 'UPI' },
                  { value: 'CARD', label: 'Card' },
                  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                  { value: 'CASH', label: 'Cash' },
                ].map((method) => (
                  <button
                    key={method.value}
                    type="button"
                    className={`cashout-method-btn ${paymentMode === method.value ? 'active' : ''}`}
                    onClick={() => setPaymentMode(method.value)}
                  >
                    {method.label}
                  </button>
                ))}
              </div>
              <label className="cashout-payment-label">
                {paymentMode === 'UPI' ? 'UPI ID / Transaction ID' : paymentMode === 'BANK_TRANSFER' ? 'Bank Transfer ID / UTR' : paymentMode === 'CARD' ? 'Card Transaction ID' : 'Reference (optional for cash)'}
              </label>
              <input
                type="text"
                className="cashout-payment-input"
                value={paymentTxnId}
                onChange={(event) => setPaymentTxnId(event.target.value)}
                placeholder={paymentMode === 'CASH' ? 'Optional reference' : 'Enter transaction ID'}
              />
              {paymentError ? <p className="cashout-payment-error">{paymentError}</p> : null}
              <button
                type="button"
                className="cashout-pay-confirm-btn"
                disabled={reviewingId === payingExpense.id}
                onClick={handleApproveAndPay}
              >
                {reviewingId === payingExpense.id ? 'Processing...' : `Pay ${formatCurrency(payingExpense.amount)}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Image Zoom Viewer */}
      {zoomingImage ? (
        <div className="cashout-image-viewer-backdrop" onClick={() => setZoomingImage(null)}>
          <div className="cashout-image-viewer-content" onClick={(event) => event.stopPropagation()}>
            <div className="cashout-image-viewer-header">
              <div className="cashout-image-viewer-title">
                <h3>{zoomingImage.label}</h3>
              </div>
              <div className="cashout-image-viewer-controls">
                <button type="button" className="viewer-ctrl-btn" onClick={() => setZoomScale((p) => Math.max(0.5, Number((p - 0.25).toFixed(2))))}>−</button>
                <span className="viewer-zoom-label">{Math.round(zoomScale * 100)}%</span>
                <button type="button" className="viewer-ctrl-btn" onClick={() => setZoomScale((p) => Math.min(4, Number((p + 0.25).toFixed(2))))}>+</button>
                <button type="button" className="viewer-ctrl-btn" onClick={() => { setZoomScale(1); setRotateDeg(0); }}>Reset</button>
                <button type="button" className="viewer-ctrl-btn" onClick={() => setRotateDeg((p) => (p + 90) % 360)}>↻ Rotate</button>
                <a href={zoomingImage.url} target="_blank" rel="noopener noreferrer" className="viewer-ctrl-btn">↗ Open Tab</a>
                <button type="button" className="viewer-close-btn" onClick={() => setZoomingImage(null)}>✕</button>
              </div>
            </div>
            <div className="cashout-image-viewer-stage">
              <div className="cashout-image-viewer-canvas" style={{ transform: `scale(${zoomScale}) rotate(${rotateDeg}deg)`, transition: 'transform 0.15s ease-out' }}>
                <img src={zoomingImage.url} alt={zoomingImage.label} className="cashout-image-viewer-img" />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default CashOut;
