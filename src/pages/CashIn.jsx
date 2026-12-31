import { useEffect, useMemo, useState } from 'react';
import Header from '../components/layout/Header';
import Sidebar from '../components/layout/Sidebar';
import SplitPaymentInput, { createPaymentRow } from '../components/dashboard/SplitPaymentInput';
import {
  getDriverCollections,
  getDriverCollectionHistory,
  getTodayOfficeSales,
  recordOfficeSale,
  searchProducts,
  findCustomer,
  verifyDriverCollections,
  getCashierPenaltyRequests,
  collectCashierPenaltyRequest,
  getCashierNameChangeRequests,
  collectCashierNameChangeRequest,
  getCashierTransferVoucherRequests,
  collectCashierTransferVoucherRequest,
  getCashierNewConnectionRequests,
  collectCashierNewConnectionRequest,
  createCashierReceipt,
  getRecentCashierReceipts,
  getCashierCreditSales,
  settleCashierCreditSale,
  getCashierCreditSalePaymentHistory,
} from '../services/cashierApi';
// Local (not UTC) YYYY-MM-DD so the default range matches the cashier's calendar day.
function todayIso() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function CashIn() {
  const [dateRange, setDateRange] = useState(() => {
    const today = todayIso();
    return { startDate: today, endDate: today };
  });
  const [activeTab, setActiveTab] = useState('driver-collections');
  const [driverCollections, setDriverCollections] = useState([]);
  const [driverLoading, setDriverLoading] = useState(true);
  const [selectedDriverDetails, setSelectedDriverDetails] = useState(null);
  const [collectionHistory, setCollectionHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [driverModalTab, setDriverModalTab] = useState('cash');
  const [officeSales, setOfficeSales] = useState([]);
  const [billNumber, setBillNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [officePaymentMode, setOfficePaymentMode] = useState('SINGLE');
  const [officePayments, setOfficePayments] = useState([createPaymentRow('CASH')]);
  const [notes, setNotes] = useState('');
  const [salesFile, setSalesFile] = useState(null);
  const [officeSaleMessage, setOfficeSaleMessage] = useState('');
  const [officeSaleError, setOfficeSaleError] = useState('');

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [productCatalog, setProductCatalog] = useState([]);
  const [productCatalogSearch, setProductCatalogSearch] = useState('');
  const [productCatalogTab, setProductCatalogTab] = useState('All');
  const [tempSelectedProducts, setTempSelectedProducts] = useState([]);

  const [cashierPenaltyRequests, setCashierPenaltyRequests] = useState([]);
  const [cashierPenaltyLoading, setCashierPenaltyLoading] = useState(false);
  const [cashierPenaltyError, setCashierPenaltyError] = useState('');
  const [selectedPenaltyRequestId, setSelectedPenaltyRequestId] = useState(null);
  const [requestPaymentInputMode, setRequestPaymentInputMode] = useState('SINGLE');
  const [requestPayments, setRequestPayments] = useState([createPaymentRow('CASH')]);
  const [requestRemarks, setRequestRemarks] = useState('');
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [activeCashierRequestType, setActiveCashierRequestType] = useState('PR Penalty');
  
  const [receiptPaymentMode, setReceiptPaymentMode] = useState('SINGLE');
  const [receiptPayments, setReceiptPayments] = useState([createPaymentRow('CASH')]);
  const [receiptType, setReceiptType] = useState('ADVANCE');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [receiptDescription, setReceiptDescription] = useState('');
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [recentReceiptsLoading, setRecentReceiptsLoading] = useState(false);
  const [receiptSubmitting, setReceiptSubmitting] = useState(false);

  const [cashierNameChangeRequests, setCashierNameChangeRequests] = useState([]);
  const [cashierNameChangeLoading, setCashierNameChangeLoading] = useState(false);
  const [selectedNameChangeRequestId, setSelectedNameChangeRequestId] = useState(null);
  const [cashierTransferVoucherRequests, setCashierTransferVoucherRequests] = useState([]);
  const [cashierTransferVoucherLoading, setCashierTransferVoucherLoading] = useState(false);
  const [selectedTransferVoucherRequestId, setSelectedTransferVoucherRequestId] = useState(null);
  const [cashierNewConnectionRequests, setCashierNewConnectionRequests] = useState([]);
  const [cashierNewConnectionLoading, setCashierNewConnectionLoading] = useState(false);
  const [selectedNewConnectionRequestId, setSelectedNewConnectionRequestId] = useState(null);

  // Editable cashier request form fields. These stay empty/editable by default
  // and are prefilled when a pending request card is selected.
  const [cashierFormCustomerName, setCashierFormCustomerName] = useState('');
  const [cashierFormConsumerNumber, setCashierFormConsumerNumber] = useState('');
  const [cashierFormMobileNumber, setCashierFormMobileNumber] = useState('');
  const [cashierFormConnectionIdOrHolder, setCashierFormConnectionIdOrHolder] = useState('');
  const [cashierFormAddress, setCashierFormAddress] = useState('');
  const [cashierFormOldName, setCashierFormOldName] = useState('');
  const [cashierFormNewName, setCashierFormNewName] = useState('');
  const [cashierFormAmount, setCashierFormAmount] = useState('');

  // Cashier request customer search states
  const [cashierRequestCustomerSearchQuery, setCashierRequestCustomerSearchQuery] = useState('');
  const [cashierRequestCustomerResults, setCashierRequestCustomerResults] = useState([]);
  const [cashierRequestCustomerSearchTimeout, setCashierRequestCustomerSearchTimeout] = useState(null);

  // Transfer voucher state selection
  const [transferVoucherStateType, setTransferVoucherStateType] = useState('INTRA_STATE');
  const [transferVoucherFromState, setTransferVoucherFromState] = useState('');
  const [transferVoucherToState, setTransferVoucherToState] = useState('');
  const [pendingModalDriver, setPendingModalDriver] = useState(null);

  // Credit Sales states
  const [creditSales, setCreditSales] = useState([]);
  const [creditSummary, setCreditSummary] = useState({
    totalCreditSales: 0,
    totalSettled: 0,
    totalPending: 0,
    pendingCount: 0,
    settledCount: 0,
    totalCount: 0,
  });
  const [creditLoading, setCreditLoading] = useState(false);
  const [creditError, setCreditError] = useState('');
  const [creditStatusFilter, setCreditStatusFilter] = useState('ALL');
  const [creditSearchQuery, setCreditSearchQuery] = useState('');
  const [creditDateFilterActive, setCreditDateFilterActive] = useState(false);

  // Credit Settle Modal states
  const [selectedCreditSale, setSelectedCreditSale] = useState(null);
  const [isCreditSettleModalOpen, setIsCreditSettleModalOpen] = useState(false);
  const [creditSettleAmount, setCreditSettleAmount] = useState('');
  const [creditSettlePaymentMethod, setCreditSettlePaymentMethod] = useState('CASH');
  const [creditSettleDate, setCreditSettleDate] = useState(() => todayIso());
  const [creditSettleNotes, setCreditSettleNotes] = useState('');
  const [creditSettleSubmitting, setCreditSettleSubmitting] = useState(false);
  const [creditSettleError, setCreditSettleError] = useState('');
  const [creditSettleSuccess, setCreditSettleSuccess] = useState('');

  // Credit Payment History Modal states
  const [isCreditHistoryModalOpen, setIsCreditHistoryModalOpen] = useState(false);
  const [creditPaymentHistory, setCreditPaymentHistory] = useState([]);
  const [creditHistoryLoading, setCreditHistoryLoading] = useState(false);
  const [creditHistoryError, setCreditHistoryError] = useState('');

  const loadCollections = async () => {
    setDriverLoading(true);
    try {
      const response = await getDriverCollections(1, 10, dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setDriverCollections(response.data);
      }
    } catch (error) {
      console.error('Unable to load driver collections:', error);
    } finally {
      setDriverLoading(false);
    }
  };

  useEffect(() => {
    async function loadOfficeSales() {
      try {
        const response = await getTodayOfficeSales(dateRange);
        if (response?.success && Array.isArray(response.data)) {
          setOfficeSales(response.data);
        }
      } catch (error) {
        console.error('Unable to load today office sales:', error);
      }
    }
    async function loadRecentReceipts() {
      setRecentReceiptsLoading(true);
      try {
        const response = await getRecentCashierReceipts(dateRange);
        if (response?.success && Array.isArray(response.data)) {
          setRecentReceipts(response.data);
        }
      } catch (error) {
        console.error('Unable to load recent receipts:', error);
      } finally {
        setRecentReceiptsLoading(false);
      }
    }

    loadCollections();
    loadOfficeSales();
    loadRecentReceipts();
  }, [dateRange]);

  const loadRecentReceiptsExternal = async () => {
    setRecentReceiptsLoading(true);
    try {
      const response = await getRecentCashierReceipts(dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setRecentReceipts(response.data);
      }
    } catch (error) {
      console.error('Unable to load recent receipts:', error);
    } finally {
      setRecentReceiptsLoading(false);
    }
  };

  const loadProductCatalog = async (query = '') => {
    try {
      const response = await searchProducts(query);
      if (response?.success && Array.isArray(response.data)) {
        setProductCatalog(response.data);
      } else {
        setProductCatalog([]);
      }
    } catch (error) {
      console.error('Unable to load product catalog:', error);
      setProductCatalog([]);
    }
  };

  useEffect(() => {
    if (isProductModalOpen) {
      loadProductCatalog(productCatalogSearch);
    }
  }, [isProductModalOpen, productCatalogSearch]);

  const loadCashierPenaltyRequests = async () => {
    setCashierPenaltyLoading(true);
    setCashierPenaltyError('');
    try {
      const response = await getCashierPenaltyRequests('ALL', dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setCashierPenaltyRequests(response.data);
      } else {
        setCashierPenaltyRequests([]);
      }
    } catch (error) {
      console.error('Unable to load cashier penalty requests:', error);
      setCashierPenaltyError('Unable to load cashier requests.');
      setCashierPenaltyRequests([]);
    } finally {
      setCashierPenaltyLoading(false);
    }
  };

  const loadCashierNameChangeRequests = async () => {
    setCashierNameChangeLoading(true);
    setCashierPenaltyError('');
    try {
      const response = await getCashierNameChangeRequests('ALL', dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setCashierNameChangeRequests(response.data);
      } else {
        setCashierNameChangeRequests([]);
      }
    } catch (error) {
      console.error('Unable to load cashier name change requests:', error);
      setCashierPenaltyError('Unable to load cashier requests.');
      setCashierNameChangeRequests([]);
    } finally {
      setCashierNameChangeLoading(false);
    }
  };

  const loadCashierTransferVoucherRequests = async () => {
    setCashierTransferVoucherLoading(true);
    setCashierPenaltyError('');
    try {
      const response = await getCashierTransferVoucherRequests('ALL', dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setCashierTransferVoucherRequests(response.data);
      } else {
        setCashierTransferVoucherRequests([]);
      }
    } catch (error) {
      console.error('Unable to load cashier transfer voucher requests:', error);
      setCashierPenaltyError('Unable to load cashier requests.');
      setCashierTransferVoucherRequests([]);
    } finally {
      setCashierTransferVoucherLoading(false);
    }
  };

  const loadCashierNewConnectionRequests = async () => {
    setCashierNewConnectionLoading(true);
    setCashierPenaltyError('');
    try {
      const response = await getCashierNewConnectionRequests('ALL', dateRange);
      if (response?.success && Array.isArray(response.data)) {
        setCashierNewConnectionRequests(response.data);
      } else {
        setCashierNewConnectionRequests([]);
      }
    } catch (error) {
      console.error('Unable to load cashier new connection requests:', error);
      setCashierPenaltyError('Unable to load cashier requests.');
      setCashierNewConnectionRequests([]);
    } finally {
      setCashierNewConnectionLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'cashier-requests') {
      loadCashierPenaltyRequests();
      loadCashierNameChangeRequests();
      loadCashierTransferVoucherRequests();
      loadCashierNewConnectionRequests();
    }
  }, [activeTab, dateRange]);

  const loadCreditSales = async () => {
    setCreditLoading(true);
    setCreditError('');
    try {
      const range = creditDateFilterActive ? dateRange : {};
      const response = await getCashierCreditSales(range, creditStatusFilter, creditSearchQuery);
      if (response?.success) {
        setCreditSales(response.data || []);
        if (response.summary) setCreditSummary(response.summary);
      } else {
        setCreditSales([]);
      }
    } catch (error) {
      console.error('Unable to load cashier credit sales:', error);
      setCreditError('Failed to load credit sales.');
      setCreditSales([]);
    } finally {
      setCreditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'credit-sales') {
      loadCreditSales();
    }
  }, [activeTab, creditStatusFilter, creditDateFilterActive, dateRange]);

  const handleCreditSearch = (e) => {
    if (e) e.preventDefault();
    loadCreditSales();
  };

  const handleOpenCreditSettle = (sale) => {
    setSelectedCreditSale(sale);
    setCreditSettleAmount(String(sale.pendingAmount || ''));
    setCreditSettlePaymentMethod('CASH');
    setCreditSettleDate(todayIso());
    setCreditSettleNotes('');
    setCreditSettleError('');
    setCreditSettleSuccess('');
    setIsCreditSettleModalOpen(true);
  };

  const handleConfirmCreditSettle = async (e) => {
    if (e) e.preventDefault();
    if (!selectedCreditSale) return;
    const num = Number(creditSettleAmount);
    if (!num || num <= 0) {
      setCreditSettleError('Please enter a valid settlement amount');
      return;
    }
    if (num > Number(selectedCreditSale.pendingAmount)) {
      setCreditSettleError(`Amount cannot exceed pending balance of ₹${Number(selectedCreditSale.pendingAmount).toLocaleString('en-IN')}`);
      return;
    }

    try {
      setCreditSettleSubmitting(true);
      setCreditSettleError('');
      const response = await settleCashierCreditSale(selectedCreditSale.saleId, {
        amount: num,
        paymentMethod: creditSettlePaymentMethod,
        paymentDate: creditSettleDate,
        notes: creditSettleNotes,
      });

      if (response?.success) {
        setCreditSettleSuccess('Settlement recorded successfully!');
        setTimeout(() => {
          setIsCreditSettleModalOpen(false);
          setCreditSettleSuccess('');
          loadCreditSales();
          loadRecentReceiptsExternal();
        }, 600);
      } else {
        setCreditSettleError(response?.message || 'Failed to settle credit sale');
      }
    } catch (err) {
      console.error('Settlement error:', err);
      setCreditSettleError(err.message || 'Settlement failed. Please try again.');
    } finally {
      setCreditSettleSubmitting(false);
    }
  };

  const handleOpenCreditHistory = async (sale) => {
    setSelectedCreditSale(sale);
    setIsCreditHistoryModalOpen(true);
    setCreditHistoryLoading(true);
    setCreditHistoryError('');
    try {
      const response = await getCashierCreditSalePaymentHistory(sale.saleId);
      if (response?.success) {
        setCreditPaymentHistory(response.data || []);
      } else {
        setCreditPaymentHistory([]);
      }
    } catch (err) {
      console.error('History load error:', err);
      setCreditHistoryError('Failed to load payment history');
      setCreditPaymentHistory([]);
    } finally {
      setCreditHistoryLoading(false);
    }
  };

  const selectedPenaltyRequest = useMemo(
    () => cashierPenaltyRequests.find((item) => Number(item.id) === Number(selectedPenaltyRequestId)) || null,
    [cashierPenaltyRequests, selectedPenaltyRequestId]
  );

  const selectedNameChangeRequest = useMemo(
    () => cashierNameChangeRequests.find((item) => Number(item.id) === Number(selectedNameChangeRequestId)) || null,
    [cashierNameChangeRequests, selectedNameChangeRequestId]
  );

  const selectedTransferVoucherRequest = useMemo(
    () =>
      cashierTransferVoucherRequests.find((item) => Number(item.id) === Number(selectedTransferVoucherRequestId)) || null,
    [cashierTransferVoucherRequests, selectedTransferVoucherRequestId]
  );

  const selectedNewConnectionRequest = useMemo(
    () =>
      cashierNewConnectionRequests.find((item) => Number(item.id) === Number(selectedNewConnectionRequestId)) || null,
    [cashierNewConnectionRequests, selectedNewConnectionRequestId]
  );

  const isPenaltyType = activeCashierRequestType === 'PR Penalty';
  const isNameChangeType = activeCashierRequestType === 'Name Change';
  const isTransferVoucherType = activeCashierRequestType === 'Transfer Voucher';
  const isNewConnectionType = activeCashierRequestType === 'New Connection';

  const selectedCashierRequest = isPenaltyType
    ? selectedPenaltyRequest
    : isNameChangeType
    ? selectedNameChangeRequest
    : isNewConnectionType
    ? selectedNewConnectionRequest
    : selectedTransferVoucherRequest;

  const activeCashierRequests = isPenaltyType
    ? cashierPenaltyRequests
    : isNameChangeType
    ? cashierNameChangeRequests
    : isNewConnectionType
    ? cashierNewConnectionRequests
    : cashierTransferVoucherRequests;

  const activeCashierRequestsLoading = isPenaltyType
    ? cashierPenaltyLoading
    : isNameChangeType
    ? cashierNameChangeLoading
    : isNewConnectionType
    ? cashierNewConnectionLoading
    : cashierTransferVoucherLoading;

  const resetEditableCashierCustomerFields = () => {
    setCashierFormCustomerName('');
    setCashierFormConsumerNumber('');
    setCashierFormMobileNumber('');
    setCashierFormConnectionIdOrHolder('');
    setCashierFormAddress('');
    setCashierFormOldName('');
    setCashierFormNewName('');
    setCashierFormAmount('');
  };

  const populateCashierCustomerFieldsFromRequest = (request) => {
    if (isTransferVoucherType) {
      setCashierFormCustomerName(request.newName || request.customerName || '');
      setCashierFormConsumerNumber(request.consumerNumber || '');
      setCashierFormMobileNumber(request.newMobile || request.phone || '');
      setCashierFormConnectionIdOrHolder(request.oldName || '');
      setCashierFormAddress(request.newAddress || request.address || '');
      setCashierFormOldName('');
      setCashierFormNewName('');
      setCashierFormAmount(request.amount ?? '');
      return;
    }

    if (isNameChangeType) {
      setCashierFormCustomerName(request.customerName || '');
      setCashierFormConsumerNumber(request.consumerNumber || '');
      setCashierFormMobileNumber(request.phone || '');
      setCashierFormConnectionIdOrHolder(request.consumerNumber || '');
      setCashierFormAddress(request.address || '');
      setCashierFormOldName(request.oldName || '');
      setCashierFormNewName(request.newName || '');
      setCashierFormAmount(request.amount ?? '');
      return;
    }

    if (isNewConnectionType) {
      setCashierFormCustomerName(request.customerName || '');
      setCashierFormConsumerNumber(request.consumerNumber || '');
      setCashierFormMobileNumber(request.phone || '');
      setCashierFormConnectionIdOrHolder(request.connectionId || request.consumerNumber || '');
      setCashierFormAddress(request.address || '');
      setCashierFormOldName('');
      setCashierFormNewName('');
      setCashierFormAmount(request.amount ?? '');
      return;
    }

    setCashierFormCustomerName(request.customerName || '');
    setCashierFormConsumerNumber(request.consumerNumber || '');
    setCashierFormMobileNumber(request.phone || '');
    setCashierFormConnectionIdOrHolder(request.consumerNumber || '');
    setCashierFormAddress(request.address || '');
    setCashierFormOldName('');
    setCashierFormNewName('');
    setCashierFormAmount(request.amount ?? '');
  };

  const handleSelectPenaltyRequest = (request) => {
    if (request.status !== 'PENDING') {
      return;
    }

    setRequestPaymentInputMode('SINGLE');
    setRequestPayments([{ ...createPaymentRow(request.paymentMode || 'CASH'), transactionId: request.paymentId || '' }]);
    setRequestRemarks(request.remarks || '');
    setCashierPenaltyError('');
    populateCashierCustomerFieldsFromRequest(request);

    if (isPenaltyType) {
      setSelectedPenaltyRequestId(request.id);
    } else if (isNameChangeType) {
      setSelectedNameChangeRequestId(request.id);
    } else if (isNewConnectionType) {
      setSelectedNewConnectionRequestId(request.id);
    } else {
      setSelectedTransferVoucherRequestId(request.id);
    }
  };

  const handleCashierTypeChange = (nextType) => {
    setActiveCashierRequestType(nextType);
    setCashierPenaltyError('');

    // Keep forms empty by default; prefill only when cashier explicitly clicks a pending request card.
    setSelectedPenaltyRequestId(null);
    setSelectedNameChangeRequestId(null);
    setSelectedTransferVoucherRequestId(null);
    setSelectedNewConnectionRequestId(null);
    setRequestPaymentInputMode('SINGLE');
    setRequestPayments([createPaymentRow('CASH')]);
    setRequestRemarks('');
    setTransferVoucherStateType('INTRA_STATE');
    setTransferVoucherFromState('');
    setTransferVoucherToState('');
    resetEditableCashierCustomerFields();
    setCashierRequestCustomerSearchQuery('');
    setCashierRequestCustomerResults([]);
  };

  const handleResetPenaltyRequestForm = () => {
    // Always reset editable cashier fields regardless of selected request type.
    setRequestPaymentInputMode('SINGLE');
    setRequestPayments([createPaymentRow('CASH')]);
    setRequestRemarks('');

    // Reset transfer voucher specific editable fields.
    setTransferVoucherStateType('INTRA_STATE');
    setTransferVoucherFromState('');
    setTransferVoucherToState('');
    resetEditableCashierCustomerFields();

    // Clear request search helpers.
    setCashierPenaltyError('');
    setCashierRequestCustomerSearchQuery('');
    setCashierRequestCustomerResults([]);

    // Deselect cards in all cashier request sections.
    setSelectedPenaltyRequestId(null);
    setSelectedNameChangeRequestId(null);
    setSelectedTransferVoucherRequestId(null);
    setSelectedNewConnectionRequestId(null);
  };

  const handleCashierRequestCustomerSearch = (value) => {
    setCashierRequestCustomerSearchQuery(value);
    
    // Clear previous timeout
    if (cashierRequestCustomerSearchTimeout) {
      clearTimeout(cashierRequestCustomerSearchTimeout);
    }

    if (!value || value.length < 2) {
      setCashierRequestCustomerResults([]);
      return;
    }

    // Set debounce timeout for search
    const timeout = setTimeout(async () => {
      try {
        const response = await findCustomer(value);
        if (response?.success && Array.isArray(response.data)) {
          setCashierRequestCustomerResults(response.data);
        } else {
          setCashierRequestCustomerResults([]);
        }
      } catch (error) {
        console.error('Cashier request customer search failed:', error);
        setCashierRequestCustomerResults([]);
      }
    }, 300);

    setCashierRequestCustomerSearchTimeout(timeout);
  };

  const handleSelectCashierRequestCustomer = (customer) => {
    // Find and select matching request from active requests
    const matchingRequest = activeCashierRequests?.find(
      (req) => Number(req.customerId ?? req.customer_id) === Number(customer.id) && req.status === 'PENDING'
    );

    if (matchingRequest) {
      handleSelectPenaltyRequest(matchingRequest);
    }

    // Clear search
    setCashierRequestCustomerSearchQuery('');
    setCashierRequestCustomerResults([]);
  };

  const handleSubmitPenaltyRequest = async () => {
    setCashierPenaltyError('');

    if (!selectedCashierRequest || selectedCashierRequest.status !== 'PENDING') {
      setCashierPenaltyError('Select a pending request to collect payment.');
      return;
    }

    const isSplitRequest = requestPaymentInputMode === 'SPLIT';
    if (isSplitRequest) {
      const invalidAmountRow = requestPayments.find((p) => {
        const amt = Number(p.amount);
        return !Number.isFinite(amt) || amt <= 0;
      });
      if (invalidAmountRow) {
        setCashierPenaltyError('Enter a valid amount greater than 0 for each split payment row.');
        return;
      }
      const expectedTotal = Number(cashierFormAmount) || 0;
      const splitTotal = requestPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      if (expectedTotal > 0 && Math.abs(splitTotal - expectedTotal) > 0.01) {
        setCashierPenaltyError(`Split total (₹${splitTotal.toFixed(2)}) must equal request amount (₹${expectedTotal.toFixed(2)}).`);
        return;
      }
    }

    const nonCashPaymentWithoutId = requestPayments.find(p => p.mode !== 'CASH' && !String(p.transactionId || '').trim());
    if (nonCashPaymentWithoutId) {
      setCashierPenaltyError('Payment ID is required for non-cash modes.');
      return;
    }

    setRequestSubmitting(true);
    try {
      const normalizedSplitPayments = isSplitRequest
        ? requestPayments.map((p) => {
            const ref = String(p.transactionId || p.paymentId || '').trim();
            return {
              mode: p.mode,
              amount: Number(p.amount),
              transactionId: ref || null,
              paymentId: ref || null,
            };
          })
        : undefined;

      const payload = {
        paymentMode: isSplitRequest ? 'SPLIT' : requestPayments[0].mode,
        paymentId: isSplitRequest
          ? normalizedSplitPayments
              .filter((p) => p.mode !== 'CASH' && p.paymentId)
              .map((p) => p.paymentId)
              .join(',')
          : requestPayments[0].transactionId,
        payments: normalizedSplitPayments,
        splitPayments: normalizedSplitPayments,
        remarks: requestRemarks,
      };

      // Add transfer state information for transfer voucher requests
      if (isTransferVoucherType) {
        payload.transferStateType = transferVoucherStateType;
        payload.fromState = transferVoucherFromState;
        payload.toState = transferVoucherToState;
      }

      const response =
        isPenaltyType
          ? await collectCashierPenaltyRequest(selectedCashierRequest.id, payload)
          : isNameChangeType
          ? await collectCashierNameChangeRequest(selectedCashierRequest.id, payload)
          : isNewConnectionType
          ? await collectCashierNewConnectionRequest(selectedCashierRequest.id, payload)
          : await collectCashierTransferVoucherRequest(selectedCashierRequest.id, payload);

      if (!response?.success) {
        setCashierPenaltyError(response?.message || 'Unable to submit request.');
        return;
      }

      if (isPenaltyType) {
        await loadCashierPenaltyRequests();
      } else if (isNameChangeType) {
        await loadCashierNameChangeRequests();
      } else if (isNewConnectionType) {
        await loadCashierNewConnectionRequests();
      } else {
        await loadCashierTransferVoucherRequests();
      }

      handleResetPenaltyRequestForm();
    } catch (error) {
      console.error('Unable to submit cashier penalty request:', error);
      setCashierPenaltyError(error?.message || 'Unable to submit request.');
    } finally {
      setRequestSubmitting(false);
    }
  };

  const drivers = driverCollections.length
    ? driverCollections.map((driver) => {
        const deliveriesCount = Number(driver.totalDeliveries ?? 0);
        const cylindersCount = Number(driver.totalCylinders ?? deliveriesCount);

        return {
          initials: driver.driverName
            .split(' ')
            .map((part) => part[0])
            .join('')
            .slice(0, 2),
          name: driver.driverName,
          route: `${deliveriesCount} ${deliveriesCount === 1 ? 'Delivery' : 'Deliveries'}`,
          totalDeliveries: deliveriesCount,
          totalCylinders: cylindersCount,
          cylinders: `${cylindersCount} ${cylindersCount === 1 ? 'cylinder' : 'cylinders'}`,
          cash: driver.cash,
          upi: driver.upi,
          total: driver.total,
          settled: driver.settled || 0,
          // pendingTotal = total unsettled with driver (ASSIGNED + PENDING = total - settled)
          pending: driver.pendingTotal || 0,
          // requested = submitted by driver to cashier, awaiting approval (PENDING only)
          requested: driver.requested || 0,
          status: driver.status,
          driverId: driver.driver_id,
          pendingCount: driver.pendingCount,
          assignedCount: driver.assignedCount,
          settledCount: driver.settledCount,
          iocOnlineCount: driver.iocOnlineCount || 0,
        };
      })
    : [];

  const handleVerify = async (driverId) => {
    try {
      const response = await verifyDriverCollections(driverId);
      if (response?.success) {
        await loadCollections();
        if (selectedDriverDetails?.driverId === driverId) {
          setSelectedDriverDetails(null);
          setCollectionHistory(null);
        }
      }
    } catch (error) {
      console.error('Unable to verify driver collections:', error);
    }
  };

  const handleViewDriverHistory = async (driver) => {
    setSelectedDriverDetails(driver);
    setDriverModalTab('cash');
    setHistoryError('');
    setHistoryLoading(true);
    setCollectionHistory(null);

    try {
      const response = await getDriverCollectionHistory(driver.driverId, 1, 100, dateRange);
      if (response?.success && response.data) {
        setCollectionHistory(response.data);
      } else {
        setHistoryError('Unable to fetch collection history.');
      }
    } catch (error) {
      console.error('Unable to fetch driver collection history:', error);
      setHistoryError('Unable to fetch collection history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleCustomerSearch = async (value) => {
    setCustomerSearchQuery(value);
    setSelectedCustomer(null);

    if (!value || value.length < 2) {
      setCustomerResults([]);
      return;
    }

    try {
      const response = await findCustomer(value);
      if (response?.success && Array.isArray(response.data)) {
        setCustomerResults(response.data);
      } else {
        setCustomerResults([]);
      }
    } catch (error) {
      console.error('Customer search failed:', error);
      setCustomerResults([]);
    }
  };

  const handleSelectCustomer = (customer) => {
    setSelectedCustomer(customer);
    setCustomerSearchQuery(customer.name);
    setCustomerName(customer.name);
    setCustomerPhone(customer.phone || '');
    setCustomerAddress(customer.address || '');
    setCustomerResults([]);
  };

  const handleProductSearch = async (value) => {
    setProductQuery(value);

    if (!value || value.length < 2) {
      setProductResults([]);
      return;
    }

    try {
      const response = await searchProducts(value);
      if (response?.success && Array.isArray(response.data)) {
        setProductResults(response.data);
      } else {
        setProductResults([]);
      }
    } catch (error) {
      console.error('Product search failed:', error);
      setProductResults([]);
    }
  };

  const handleSelectProduct = (product) => {
    setOfficeSaleError('');

    if (selectedProducts.some((item) => Number(item.id) === Number(product.id))) {
      setOfficeSaleError('This product is already selected.');
      return;
    }

    if (selectedProducts.length >= 2) {
      setOfficeSaleError('You can select up to 2 products per office sale.');
      return;
    }

    const price = Number(product.price || product.sale_price || 0);
    setSelectedProducts((prev) => [
      ...prev,
      {
        id: Number(product.id),
        name: product.name || '',
        type: String(product.type || '').toUpperCase(),
        price,
        quantity: 0,
      },
    ]);

    setProductQuery('');
    setProductResults([]);
  };

  const handleRemoveProduct = (productId) => {
    setSelectedProducts((prev) => prev.filter((item) => Number(item.id) !== Number(productId)));
  };

  const handleProductQtyChange = (productId, value) => {
    const nextQty = Math.max(0, Number(value) || 0);
    setSelectedProducts((prev) =>
      prev.map((item) =>
        Number(item.id) === Number(productId)
          ? {
              ...item,
              quantity: nextQty,
            }
          : item
      )
    );
  };

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0] || null;
    setSalesFile(file);
  };

  const totalQty = selectedProducts.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const totalAmount = useMemo(() => {
    return selectedProducts.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
  }, [selectedProducts]);

  const handleAddReceipt = async (e) => {
    e.preventDefault();
    if (!receiptAmount || isNaN(receiptAmount) || receiptAmount <= 0) {
      alert('Please enter a valid amount');
      return;
    }
    const isSplitReceipt = receiptPaymentMode === 'SPLIT';
    if (isSplitReceipt) {
      const invalidRow = receiptPayments.find((p) => !Number.isFinite(Number(p.amount)) || Number(p.amount) <= 0);
      if (invalidRow) {
        alert('Enter a valid amount greater than 0 for each split payment row.');
        return;
      }
      const nonCashNoRef = receiptPayments.find((p) => p.mode !== 'CASH' && !String(p.transactionId || '').trim());
      if (nonCashNoRef) {
        alert('Payment ID / UTR is required for non-cash split payment modes.');
        return;
      }
      const splitTotal = receiptPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      if (Math.abs(splitTotal - Number(receiptAmount)) > 0.01) {
        alert(`Split total (₹${splitTotal.toFixed(2)}) must equal receipt amount (₹${Number(receiptAmount).toFixed(2)}).`);
        return;
      }
    }

    setReceiptSubmitting(true);
    try {
      const normalizedReceiptSplits = isSplitReceipt
        ? receiptPayments.map((p) => {
            const ref = String(p.transactionId || p.paymentId || '').trim();
            return {
              mode: p.mode,
              amount: Number(p.amount),
              transactionId: ref || null,
              paymentId: ref || null,
            };
          })
        : null;

      const payload = {
        type: receiptType,
        amount: Number(receiptAmount),
        description: receiptDescription,
        paymentMode: isSplitReceipt ? 'SPLIT' : receiptPayments[0].mode,
        transferId: isSplitReceipt
          ? normalizedReceiptSplits
              .filter((p) => p.mode !== 'CASH' && p.paymentId)
              .map((p) => p.paymentId)
              .join(',')
          : receiptPayments[0].transactionId || null,
        payments: normalizedReceiptSplits,
        splitPayments: normalizedReceiptSplits,
      };
      const res = await createCashierReceipt(payload);
      if (res?.success) {
        setReceiptAmount('');
        setReceiptDescription('');
        setReceiptType('ADVANCE');
        setReceiptPaymentMode('SINGLE');
        setReceiptPayments([createPaymentRow('CASH')]);
        loadRecentReceiptsExternal();
      }
    } catch (err) {
      alert(err.message || 'Failed to add receipt');
    } finally {
      setReceiptSubmitting(false);
    }
  };

  const handleSubmitOfficeSale = async () => {
    setOfficeSaleError('');
    setOfficeSaleMessage('');

    if (!selectedCustomer || !billNumber) {
      setOfficeSaleError('Select a customer and enter a bill number.');
      return;
    }

    if (!selectedProducts.length) {
      setOfficeSaleError('Select at least one product before adding an entry.');
      return;
    }

    const items = selectedProducts
      .filter((item) => Number(item.quantity) > 0)
      .map((item) => ({
        product_id: Number(item.id),
        quantity: Number(item.quantity),
        price: Number(item.price || 0),
      }));

    if (!items.length) {
      setOfficeSaleError('Enter quantity for at least one selected product.');
      return;
    }

    try {
      const isSelectedNewCustomer =
        selectedCustomer.canReturnCylinder === false ||
        selectedCustomer.customerType === 'NEW' ||
        selectedCustomer.customer_type === 'NEW';

      const normalizedOfficeSplits =
        officePaymentMode === 'SPLIT'
          ? officePayments.map((p) => {
              const ref = String(p.transactionId || p.paymentId || '').trim();
              return {
                mode: p.mode,
                method: p.mode,
                amount: Number(p.amount),
                transactionId: ref || null,
                paymentId: ref || null,
              };
            })
          : undefined;

      const response = await recordOfficeSale({
        customer_id: Number(selectedCustomer.id),
        customer_name: selectedCustomer.name,
        phone: customerPhone,
        address: customerAddress,
        items,
        empty_returned_qty: isSelectedNewCustomer ? 0 : undefined,
        payment_method: officePaymentMode === 'SPLIT' ? 'PART_PAYMENT' : officePayments[0].mode,
        cash_amount: officePaymentMode === 'SPLIT'
          ? normalizedOfficeSplits
              .filter((p) => p.mode === 'CASH')
              .reduce((sum, p) => sum + Number(p.amount || 0), 0)
          : undefined,
        transaction_id: officePaymentMode === 'SPLIT'
          ? normalizedOfficeSplits
              .filter((p) => p.mode !== 'CASH' && p.transactionId)
              .map((p) => p.transactionId)
              .join(',')
          : officePayments[0].transactionId || undefined,
        payments: normalizedOfficeSplits,
        split_payments: normalizedOfficeSplits,
      });

      if (response?.success) {
        setOfficeSaleMessage(response.message || 'Office sale added successfully');
        setSelectedCustomer(null);
        setCustomerSearchQuery('');
        setCustomerPhone('');
        setCustomerAddress('');
        setSelectedProducts([]);
        setProductQuery('');
        setBillNumber('');
        setOfficePaymentMode('SINGLE');
        setOfficePayments([createPaymentRow('CASH')]);
        setNotes('');
        setSalesFile(null);
        const saleResponse = await getTodayOfficeSales(dateRange);
        if (saleResponse?.success && Array.isArray(saleResponse.data)) {
          setOfficeSales(saleResponse.data);
        }
      } else {
        setOfficeSaleError(response?.message || 'Unable to submit office sale.');
      }
    } catch (error) {
      console.error('Office sale submission failed:', error);
      setOfficeSaleError(error?.response?.data?.message || error?.message || 'Unable to submit office sale.');
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="page-content">
        <Header dateRange={dateRange} onApplyRange={setDateRange} />
        <main className="page-main">

          <div className="cash-in-tabs">
            <div className="tab-buttons">
              {[
                { id: 'driver-collections', label: 'Driver Collections' },
                { id: 'office-sales', label: 'Office Sales' },
                { id: 'cashier-requests', label: 'Customer Service ' },
                { id: 'other-receipts', label: 'Other Receipts' },
                { id: 'credit-sales', label: 'Credit Sales' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'driver-collections' && (
              <section className="tab-content">
                <div className="tab-header">
                  <div>
                    <h2>Driver Collections · {drivers.length}</h2>
                    <p>Auto-fetched from delivery system. Verify before confirming.</p>
                  </div>
                </div>

                <div className="table-container">
                  <table className="cash-in-table">
                    <thead>
                      <tr>
                        <th>DRIVER</th>
                        <th>TOTAL SALES</th>
                        <th>CASH</th>
                        <th>UPI</th>
                        <th style={{ textAlign: 'center' }}>IOC-ONLINE</th>
                        <th>TOTAL</th>
                        <th>SETTLED</th>
                        <th style={{ textAlign: 'center' }}>REQUESTED</th>
                        <th style={{ textAlign: 'center' }}>PENDING</th>
                        <th>STATUS</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(driverLoading ? [] : drivers).map((driver) => (
                        <tr key={driver.driverId}>
                          <td className="driver-cell">
                            <div className="driver-avatar">{driver.initials}</div>
                            <div>
                              <strong>{driver.name}</strong>
                              {/* <div className="driver-meta">{driver.cylinders}</div> */}
                            </div>
                          </td>
                          <td>{driver.route}</td>
                          <td>₹{driver.cash.toLocaleString('en-IN')}</td>
                          <td>₹{driver.upi.toLocaleString('en-IN')}</td>
                          <td style={{ textAlign: 'center' }}>{driver.iocOnlineCount}</td>
                          <td className="total-cell">₹{driver.total.toLocaleString('en-IN')}</td>
                          <td>₹{driver.settled.toLocaleString('en-IN')}</td>
                          {/* REQUESTED: submitted by driver, awaiting cashier approval */}
                          <td style={{ textAlign: 'center' }}>
                            {driver.requested > 0 ? (
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  padding: '4px 12px',
                                  borderRadius: '16px',
                                  border: '1px solid #f6ad55',
                                  backgroundColor: '#fffaf0',
                                  color: '#c05621',
                                  fontSize: '13px',
                                  fontWeight: 500,
                                }}
                              >
                                ₹{driver.requested.toLocaleString('en-IN')}
                              </div>
                            ) : (
                              <span style={{ color: '#4a5568', fontSize: '13px', fontWeight: 500 }}>₹0</span>
                            )}
                          </td>
                          {/* PENDING: total unsettled with driver = total - settled */}
                          <td style={{ textAlign: 'center' }}>
                            {driver.pending > 0 ? (
                              <div 
                                style={{ 
                                  display: 'inline-flex', 
                                  alignItems: 'center', 
                                  justifyContent: 'center',
                                  padding: '4px 12px',
                                  borderRadius: '16px',
                                  border: '1px solid #ffcccc',
                                  backgroundColor: '#fff0f0',
                                  color: '#e53e3e',
                                  fontSize: '13px',
                                  fontWeight: 500,
                                  cursor: 'pointer'
                                }}
                                onClick={() => setPendingModalDriver(driver)}
                              >
                                ₹{driver.pending.toLocaleString('en-IN')}
                              </div>
                            ) : (
                              <span style={{ color: '#4a5568', fontSize: '13px', fontWeight: 500 }}>
                                ₹0
                              </span>
                            )}
                          </td>
                          <td>
                            <span className={`status-badge ${driver.status.toLowerCase()}`}>
                              {driver.status}
                            </span>
                          </td>
                          <td className="action-cell">
                            <button
                              className="icon-btn"
                              type="button"
                              onClick={() => handleViewDriverHistory(driver)}
                            >
                              👁
                            </button>
                            {driver.status === 'Pending' && (
                              <button
                                className="verify-btn"
                                type="button"
                                onClick={() => handleVerify(driver.driverId)}
                              >
                                ✓ Verify
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {selectedDriverDetails && (
                  <div className="driver-modal-overlay" style={{ zIndex: 1050 }}>
                    <div className="driver-modal-container" style={{ width: '90%', maxWidth: '850px', padding: 0, overflow: 'hidden' }}>
                      <div style={{ backgroundColor: '#0052cc', color: '#fff', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                            DRIVER SALES DETAILS
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                            <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 'bold' }}>
                              {selectedDriverDetails.initials}
                            </div>
                            <div>
                              <h2 style={{ margin: 0, fontSize: '20px' }}>{selectedDriverDetails.name}</h2>
                              <p style={{ margin: 0, fontSize: '13px', opacity: 0.9 }}>
                                {selectedDriverDetails.totalCylinders !== undefined
                                  ? `${selectedDriverDetails.totalCylinders} ${selectedDriverDetails.totalCylinders === 1 ? 'cylinder' : 'cylinders'}`
                                  : selectedDriverDetails.route}
                              </p>
                            </div>
                          </div>
                        </div>
                        <button 
                          onClick={() => setSelectedDriverDetails(null)}
                          style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >✕</button>
                      </div>
                      
                      <div style={{ padding: '24px', maxHeight: 'calc(85vh - 140px)', overflowY: 'auto' }}>
                        {/* Summary Metrics */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '16px', marginBottom: '24px' }}>
                          <div style={{ border: '1px solid #c6f6d5', borderRadius: '8px', padding: '16px', backgroundColor: '#f0fff4' }}>
                            <div style={{ fontSize: '12px', color: '#22543d', fontWeight: 600, marginBottom: '6px' }}>💵 Cash Collections</div>
                            <div style={{ fontSize: '18px', fontWeight: 700, color: '#22543d' }}>₹{selectedDriverDetails.cash.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #bee3f8', borderRadius: '8px', padding: '16px', backgroundColor: '#ebf8ff' }}>
                            <div style={{ fontSize: '12px', color: '#2b6cb0', fontWeight: 600, marginBottom: '6px' }}>🌐 Online / UPI</div>
                            <div style={{ fontSize: '18px', fontWeight: 700, color: '#2b6cb0' }}>₹{selectedDriverDetails.upi.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', backgroundColor: '#fafafa' }}>
                            <div style={{ fontSize: '12px', color: '#4a5568', fontWeight: 600, marginBottom: '6px' }}>Total Delivered</div>
                            <div style={{ fontSize: '18px', fontWeight: 700, color: '#1a202c' }}>₹{selectedDriverDetails.total.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #fed7d7', borderRadius: '8px', padding: '16px', backgroundColor: '#fff5f5' }}>
                            <div style={{ fontSize: '12px', color: '#9b2c2c', fontWeight: 600, marginBottom: '6px' }}>Pending Settlement</div>
                            <div style={{ fontSize: '18px', fontWeight: 700, color: '#e53e3e' }}>₹{selectedDriverDetails.pending.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', backgroundColor: '#fafafa', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                            <div style={{ fontSize: '12px', color: '#4a5568', fontWeight: 600 }}>Settlement Status</div>
                            <div><span className={`status-badge ${selectedDriverDetails.status.toLowerCase()}`}>{selectedDriverDetails.status}</span></div>
                          </div>
                        </div>

                        {/* SECTION 1: Item-Wise Sales Breakdown (For Manual Verification) */}
                        <div style={{ marginBottom: '28px', backgroundColor: '#f8fafc', padding: '18px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <div>
                              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                📋 Item-Wise Sales Breakdown
                              </h3>
                              <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                                Verify collections by manual calculation (Quantity × Rate = Total Amount)
                              </p>
                            </div>
                            <span style={{ fontSize: '12px', background: '#e0f2fe', color: '#0369a1', padding: '4px 10px', borderRadius: '12px', fontWeight: 600 }}>
                              Rate Verification
                            </span>
                          </div>

                          <div style={{ overflowX: 'auto', backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                              <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1', color: '#334155', textAlign: 'left' }}>
                                  <th style={{ padding: '10px 16px', fontWeight: 700 }}>ITEM / PRODUCT NAME</th>
                                  <th style={{ padding: '10px 16px', fontWeight: 700, textAlign: 'center' }}>QUANTITY</th>
                                  <th style={{ padding: '10px 16px', fontWeight: 700, textAlign: 'right' }}>RATE (₹)</th>
                                  <th style={{ padding: '10px 16px', fontWeight: 700, textAlign: 'right' }}>TOTAL AMOUNT (₹)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {historyLoading ? (
                                  <tr><td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>Loading item breakdown...</td></tr>
                                ) : (() => {
                                  const currentItem = collectionHistory?.items?.[0];
                                  const breakdown = currentItem?.itemWiseBreakdown || [];

                                  if (!breakdown.length) {
                                    // Fallback: aggregate from transactions if available
                                    const allTxs = currentItem?.transactions || [];
                                    const fallbackItems = [];
                                    const domSum = allTxs.reduce((s, t) => s + (t.domQty || 0), 0);
                                    const comSum = allTxs.reduce((s, t) => s + (t.comQty || 0), 0);
                                    if (domSum > 0) fallbackItems.push({ itemName: '14.2kg Domestic Cylinder', quantity: domSum, rate: 0, totalAmount: 0 });
                                    if (comSum > 0) fallbackItems.push({ itemName: '19kg Commercial Cylinder', quantity: comSum, rate: 0, totalAmount: 0 });

                                    if (!fallbackItems.length) {
                                      return <tr><td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#94a3b8' }}>No item-wise data available for this delivery</td></tr>;
                                    }

                                    return fallbackItems.map((it, idx) => (
                                      <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                        <td style={{ padding: '10px 16px', fontWeight: 600, color: '#1e293b' }}>{it.itemName}</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 600 }}>{it.quantity}</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'right', color: '#64748b' }}>—</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 600 }}>—</td>
                                      </tr>
                                    ));
                                  }

                                  return breakdown.map((it, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                      <td style={{ padding: '10px 16px', fontWeight: 600, color: '#1e293b' }}>
                                        {it.itemName}
                                        {it.productType && (
                                          <span style={{ marginLeft: '8px', fontSize: '11px', padding: '2px 6px', borderRadius: '4px', background: it.productType === 'COMMERCIAL' ? '#fef3c7' : '#dbeafe', color: it.productType === 'COMMERCIAL' ? '#92400e' : '#1e40af' }}>
                                            {it.productType}
                                          </span>
                                        )}
                                      </td>
                                      <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                                        {it.quantity}
                                      </td>
                                      <td style={{ padding: '10px 16px', textAlign: 'right', color: '#334155', fontWeight: 600 }}>
                                        {it.rate > 0 ? `₹${Number(it.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                                      </td>
                                      <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 700, color: '#0f172a', fontSize: '14px' }}>
                                        ₹{Number(it.totalAmount || (it.quantity * it.rate)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </td>
                                    </tr>
                                  ));
                                })()}
                              </tbody>
                              {(() => {
                                const currentItem = collectionHistory?.items?.[0];
                                const breakdown = currentItem?.itemWiseBreakdown || [];
                                if (!breakdown.length) return null;
                                const totalQty = breakdown.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
                                const totalSum = breakdown.reduce((sum, it) => sum + Number(it.totalAmount || (it.quantity * it.rate)), 0);

                                return (
                                  <tfoot>
                                    <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                                      <td style={{ padding: '12px 16px' }}>Total Item Breakdown</td>
                                      <td style={{ padding: '12px 16px', textAlign: 'center', fontSize: '15px' }}>{totalQty}</td>
                                      <td style={{ padding: '12px 16px', textAlign: 'right', color: '#64748b' }}>—</td>
                                      <td style={{ padding: '12px 16px', textAlign: 'right', fontSize: '16px', color: '#0052cc' }}>
                                        ₹{totalSum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </td>
                                    </tr>
                                  </tfoot>
                                );
                              })()}
                            </table>
                          </div>
                        </div>

                        {/* SECTION 2: Consumer-Wise Details (Separate Cash, UPI & Online Sales) */}
                        {(() => {
                          const currentItem = collectionHistory?.items?.[0];
                          const allTxs = currentItem?.transactions || [];
                          const getMode = (t) => String(t?.paymentMode || '').toUpperCase();
                          const cashTxs =
                            currentItem?.cashTransactions ||
                            allTxs.filter((t) => !t.isOnline && getMode(t) === 'CASH');
                          const upiTxs =
                            currentItem?.upiTransactions ||
                            allTxs.filter((t) => getMode(t) === 'UPI');
                          const onlineTxs =
                            currentItem?.iocOnlineTransactions ||
                            allTxs.filter((t) =>
                              ['ONLINE', 'CARD', 'NET_BANKING'].includes(getMode(t))
                            );
                          const creditTxs =
                            currentItem?.creditTransactions ||
                            allTxs.filter((t) => t.isCredit || getMode(t) === 'CREDIT');

                          const cashTotal = cashTxs.reduce((s, t) => s + (t.amount || 0), 0);
                          const upiTotal = upiTxs.reduce((s, t) => s + (t.amount || 0), 0);
                          const onlineTotal = onlineTxs.reduce((s, t) => s + (t.amount || 0), 0);
                          const creditTotal = creditTxs.reduce((s, t) => s + (t.amount || 0), 0);

                          const displayTxs =
                            driverModalTab === 'cash'
                              ? cashTxs
                              : driverModalTab === 'upi'
                              ? upiTxs
                              : driverModalTab === 'online'
                              ? onlineTxs
                              : driverModalTab === 'credit'
                              ? creditTxs
                              : allTxs;

                          const modalTabs = [
                            {
                              id: 'cash',
                              label: `💵 Cash Collections (${cashTxs.length}) · ₹${cashTotal.toLocaleString('en-IN')}`,
                              activeBg: '#16a34a',
                            },
                            {
                              id: 'upi',
                              label: `📱 UPI Sales (${upiTxs.length}) · ₹${upiTotal.toLocaleString('en-IN')}`,
                              activeBg: '#7c3aed',
                            },
                            {
                              id: 'online',
                              label: `🌐 Online Sales (${onlineTxs.length}) · ₹${onlineTotal.toLocaleString('en-IN')}`,
                              activeBg: '#0284c7',
                            },
                            {
                              id: 'credit',
                              label: `🧾 Credit Sales (${creditTxs.length}) · ₹${creditTotal.toLocaleString('en-IN')}`,
                              activeBg: '#ea580c',
                            },
                            {
                              id: 'all',
                              label: `All (${allTxs.length})`,
                              activeBg: '#475569',
                            },
                          ];

                          const tabMeta = {
                            cash: {
                              totalLabel: 'Cash Collections',
                              totalColor: '#16a34a',
                              emptyText: 'No cash transactions for this driver.',
                            },
                            upi: {
                              totalLabel: 'UPI Sales',
                              totalColor: '#7c3aed',
                              emptyText: 'No UPI transactions for this driver.',
                            },
                            online: {
                              totalLabel: 'Online Sales',
                              totalColor: '#0284c7',
                              emptyText: 'No online transactions for this driver.',
                            },
                            credit: {
                              totalLabel: 'Credit Sales',
                              totalColor: '#ea580c',
                              emptyText: 'No credit transactions for this driver.',
                            },
                            all: {
                              totalLabel: 'All Sales',
                              totalColor: '#0284c7',
                              emptyText: 'No transactions found.',
                            },
                          };
                          const activeMeta = tabMeta[driverModalTab] || tabMeta.all;

                          return (
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                                <div>
                                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
                                    Consumer-Wise Delivery Transactions
                                  </h3>
                                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                                    Cash, UPI, and online sales are displayed separately to avoid mixing collections
                                  </p>
                                </div>

                                {/* Section Switch Tabs */}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
                                  {modalTabs.map((tab) => {
                                    const isActive = driverModalTab === tab.id;
                                    return (
                                      <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setDriverModalTab(tab.id)}
                                        style={{
                                          padding: '6px 14px',
                                          border: 'none',
                                          borderRadius: '6px',
                                          fontSize: '12px',
                                          fontWeight: 600,
                                          cursor: 'pointer',
                                          background: isActive ? tab.activeBg : 'transparent',
                                          color: isActive ? '#fff' : '#475569',
                                          boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                          transition: 'all 0.15s ease',
                                        }}
                                      >
                                        {tab.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Informational banner based on active tab */}
                              {driverModalTab === 'cash' ? (
                                <div style={{ marginBottom: '12px', padding: '8px 14px', borderRadius: '6px', background: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: '12px', color: '#15803d', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span>💵</span>
                                  <span>Showing <strong>Cash collections only</strong>. Physical cash expected from driver: <strong>₹{cashTotal.toLocaleString('en-IN')}</strong>.</span>
                                </div>
                              ) : driverModalTab === 'upi' ? (
                                <div style={{ marginBottom: '12px', padding: '8px 14px', borderRadius: '6px', background: '#f5f3ff', border: '1px solid #ddd6fe', fontSize: '12px', color: '#6d28d9', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span>📱</span>
                                  <span>Showing <strong>UPI sales only</strong>. Collected digitally via UPI — Total: <strong>₹{upiTotal.toLocaleString('en-IN')}</strong>.</span>
                                </div>
                              ) : driverModalTab === 'online' ? (
                                <div style={{ marginBottom: '12px', padding: '8px 14px', borderRadius: '6px', background: '#f0f9ff', border: '1px solid #bae6fd', fontSize: '12px', color: '#0369a1', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span>🌐</span>
                                  <span>Showing <strong>Online sales only</strong>. Processed digitally via Payment Gateway / IOC Online — do NOT collect as cash from driver. Total: <strong>₹{onlineTotal.toLocaleString('en-IN')}</strong>.</span>
                                </div>
                              ) : driverModalTab === 'credit' ? (
                                <div style={{ marginBottom: '12px', padding: '8px 14px', borderRadius: '6px', background: '#fff7ed', border: '1px solid #fed7aa', fontSize: '12px', color: '#c2410c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span>🧾</span>
                                  <span>Showing <strong>Credit sales only</strong>. Settle via Credit Sales tab — Total: <strong>₹{creditTotal.toLocaleString('en-IN')}</strong>.</span>
                                </div>
                              ) : null}

                              <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                  <thead>
                                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                                      <th style={{ padding: '12px 14px', fontWeight: 600 }}>BILL #</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600 }}>CONSUMER DETAILS</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600 }}>ITEMS (QTY × RATE)</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600, textAlign: 'center' }}>QTY</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600, textAlign: 'right' }}>AMOUNT</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600, textAlign: 'center' }}>MODE</th>
                                      <th style={{ padding: '12px 14px', fontWeight: 600, textAlign: 'center' }}>STATUS</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {historyLoading ? (
                                      <tr><td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>Loading transactions...</td></tr>
                                    ) : displayTxs.length === 0 ? (
                                      <tr>
                                        <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                                          {activeMeta.emptyText}
                                        </td>
                                      </tr>
                                    ) : (
                                      displayTxs.map((tx, idx) => {
                                        const modeUpper = getMode(tx);
                                        const badgeStyle =
                                          modeUpper === 'CASH'
                                            ? { backgroundColor: '#dcfce7', color: '#15803d' }
                                            : modeUpper === 'UPI'
                                            ? { backgroundColor: '#ede9fe', color: '#6d28d9' }
                                            : modeUpper === 'CREDIT' || tx.isCredit
                                            ? { backgroundColor: '#ffedd5', color: '#c2410c' }
                                            : { backgroundColor: '#e0f2fe', color: '#0369a1' };

                                        return (
                                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 14px', color: '#0052cc', fontWeight: 600 }}>
                                              B-{tx.saleId}
                                            </td>
                                            <td style={{ padding: '12px 14px' }}>
                                              <div style={{ fontWeight: 600, color: '#1e293b' }}>{tx.customerName}</div>
                                              {tx.consumerNumber && (
                                                <div style={{ fontSize: '11px', color: '#64748b' }}>No: {tx.consumerNumber}</div>
                                              )}
                                              {tx.customerPhone && (
                                                <div style={{ fontSize: '11px', color: '#64748b' }}>📞 {tx.customerPhone}</div>
                                              )}
                                            </td>
                                            <td style={{ padding: '12px 14px' }}>
                                              {tx.items && tx.items.length > 0 ? (
                                                tx.items.map((it, itemIdx) => (
                                                  <div key={itemIdx} style={{ fontSize: '12px', color: '#334155', marginBottom: '2px' }}>
                                                    <span style={{ fontWeight: 600 }}>{it.productName}</span>: {it.quantity} × ₹{it.rate}
                                                  </div>
                                                ))
                                              ) : (
                                                <div style={{ fontSize: '12px', color: '#64748b' }}>
                                                  {tx.domQty > 0 ? `14.2kg Domestic: ${tx.domQty}` : ''}
                                                  {tx.comQty > 0 ? ` · 19kg Commercial: ${tx.comQty}` : ''}
                                                  {!tx.domQty && !tx.comQty ? `Items: ${tx.itemsQty || 1}` : ''}
                                                </div>
                                              )}
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600 }}>
                                              {(tx.items && tx.items.length > 0)
                                                ? tx.items.reduce((s, it) => s + (it.quantity || 0), 0)
                                                : (tx.domQty || 0) + (tx.comQty || 0) + (tx.itemsQty || 0)}
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                                              ₹{tx.amount.toLocaleString('en-IN')}
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                              <span style={{
                                                padding: '3px 8px',
                                                borderRadius: '4px',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                ...badgeStyle,
                                              }}>
                                                {modeUpper === 'CASH' ? 'Cash' : tx.paymentMode}
                                              </span>
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                              <span className={`status-badge ${(tx.status || 'pending').toLowerCase()}`}>
                                                {tx.status || 'Pending'}
                                              </span>
                                            </td>
                                          </tr>
                                        );
                                      })
                                    )}
                                  </tbody>
                                  {displayTxs.length > 0 && (
                                    <tfoot>
                                      <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 700 }}>
                                        <td colSpan="3" style={{ padding: '12px 14px' }}>
                                          Total for {activeMeta.totalLabel} ({displayTxs.length} orders)
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                          {displayTxs.reduce((sum, tx) => {
                                            if (tx.items && tx.items.length > 0) {
                                              return sum + tx.items.reduce((s, it) => s + (it.quantity || 0), 0);
                                            }
                                            return sum + (tx.domQty || 0) + (tx.comQty || 0) + (tx.itemsQty || 0);
                                          }, 0)}
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right', fontSize: '15px', color: activeMeta.totalColor }}>
                                          ₹{displayTxs.reduce((sum, tx) => sum + (tx.amount || 0), 0).toLocaleString('en-IN')}
                                        </td>
                                        <td colSpan="2"></td>
                                      </tr>
                                    </tfoot>
                                  )}
                                </table>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <div style={{ borderTop: '1px solid #e2e8f0', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', backgroundColor: '#f8fafc' }}>
                        <button 
                          onClick={() => setSelectedDriverDetails(null)}
                          style={{ padding: '10px 24px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#1e293b', cursor: 'pointer', fontWeight: 600, fontSize: '14px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
                        >Close</button>
                      </div>
                    </div>
                  </div>
                )}

                {pendingModalDriver && (
                  <div className="driver-modal-overlay" style={{ zIndex: 1050, position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div className="driver-modal-container" style={{ width: '90%', maxWidth: '900px', padding: 0, overflow: 'hidden', backgroundColor: '#fff', borderRadius: '12px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}>
                      <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #eee' }}>
                        <div>
                          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1a1a1a' }}>Pending amount breakdown</h2>
                          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#666' }}>
                            {pendingModalDriver.name} · {pendingModalDriver.route} — unsettled amounts by sale date
                          </p>
                        </div>
                        <button 
                          onClick={() => setPendingModalDriver(null)}
                          style={{ background: '#f0f2f5', border: 'none', borderRadius: '50%', width: '32px', height: '32px', color: '#1a1a1a', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}
                        >✕</button>
                      </div>
                      
                      <div style={{ padding: '24px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                          <div style={{ border: '1px solid #eee', borderRadius: '8px', padding: '16px', backgroundColor: '#fff' }}>
                            <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Expected today</div>
                            <div style={{ fontSize: '18px', fontWeight: 600 }}>₹{pendingModalDriver.total.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #eee', borderRadius: '8px', padding: '16px', backgroundColor: '#fff' }}>
                            <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Settled (Cash + UPI)</div>
                            <div style={{ fontSize: '18px', fontWeight: 600, color: '#137333' }}>₹{pendingModalDriver.settled.toLocaleString('en-IN')}</div>
                          </div>
                          <div style={{ border: '1px solid #ffcccc', borderRadius: '8px', padding: '16px', backgroundColor: '#fff0f0' }}>
                            <div style={{ fontSize: '12px', color: '#e53e3e', marginBottom: '8px' }}>Pending</div>
                            <div style={{ fontSize: '18px', fontWeight: 600, color: '#e53e3e' }}>₹{pendingModalDriver.pending.toLocaleString('en-IN')}</div>
                          </div>
                        </div>

                        <div style={{ overflowX: 'auto', border: '1px solid #eee', borderRadius: '8px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                              <tr style={{ backgroundColor: '#f9f9f9', borderBottom: '1px solid #eee', color: '#666', textAlign: 'left' }}>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>SALE DATE</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>BILL</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>DETAILS</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>PENDING</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'center' }}>AGEING</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '12px 16px' }}>28 Jul 2026</td>
                                <td style={{ padding: '12px 16px', color: '#666' }}>B-0912</td>
                                <td style={{ padding: '12px 16px' }}>Domestic × 4</td>
                                <td style={{ padding: '12px 16px', textAlign: 'right', color: '#e53e3e' }}>₹0</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  <span style={{ backgroundColor: '#fff0f0', color: '#e53e3e', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, border: '1px solid #ffcccc' }}>6d</span>
                                </td>
                              </tr>
                              <tr style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '12px 16px' }}>29 Jul 2026</td>
                                <td style={{ padding: '12px 16px', color: '#666' }}>B-0948</td>
                                <td style={{ padding: '12px 16px' }}>Commercial × 2</td>
                                <td style={{ padding: '12px 16px', textAlign: 'right', color: '#e53e3e' }}>₹369</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  <span style={{ backgroundColor: '#fff0f0', color: '#e53e3e', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, border: '1px solid #ffcccc' }}>5d</span>
                                </td>
                              </tr>
                              <tr style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '12px 16px' }}>31 Jul 2026</td>
                                <td style={{ padding: '12px 16px', color: '#666' }}>B-1002</td>
                                <td style={{ padding: '12px 16px' }}>Domestic × 6 · Regulator × 1</td>
                                <td style={{ padding: '12px 16px', textAlign: 'right', color: '#e53e3e' }}>₹420</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, border: '1px solid #fde68a' }}>3d</span>
                                </td>
                              </tr>
                              <tr style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '12px 16px' }}>02 Aug 2026</td>
                                <td style={{ padding: '12px 16px', color: '#666' }}>B-1041</td>
                                <td style={{ padding: '12px 16px' }}>Commercial × 3</td>
                                <td style={{ padding: '12px 16px', textAlign: 'right', color: '#e53e3e' }}>₹755</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, border: '1px solid #fde68a' }}>1d</span>
                                </td>
                              </tr>
                              <tr style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '12px 16px' }}>03 Aug 2026</td>
                                <td style={{ padding: '12px 16px', color: '#666' }}>B-1077</td>
                                <td style={{ padding: '12px 16px' }}>Domestic × 5 · Stove × 1</td>
                                <td style={{ padding: '12px 16px', textAlign: 'right', color: '#e53e3e' }}>₹856</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, border: '1px solid #fde68a' }}>0d</span>
                                </td>
                              </tr>
                            </tbody>
                            <tfoot>
                              <tr style={{ backgroundColor: '#fff', borderTop: '1px solid #eee' }}>
                                <td colSpan="3" style={{ padding: '16px', fontWeight: 600, color: '#1a1a1a' }}>Total pending</td>
                                <td style={{ padding: '16px', textAlign: 'right', fontWeight: 600, color: '#e53e3e' }}>₹{pendingModalDriver.pending.toLocaleString('en-IN')}</td>
                                <td></td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>@
                      </div>
                      
                 
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeTab === 'office-sales' && (
              <section className="tab-content office-sales-tab">
                <div className="office-sales-layout">
                  <div className="sales-card">
                    <div className="section-heading">
                      <h2>Today's Office Sales</h2>
                      <p>Walk-in customer entries</p>
                    </div>
                    <div className="sales-table">
                      <div className="sales-header">
                        <div>BILL #</div>
                        <div>CUSTOMER</div>
                        <div>NOTES</div>
                        <div>AMOUNT</div>
                      </div>
                      {officeSales.map((sale) => (
                        <div key={sale.billId} className="sales-row">
                          <div className="bill-id">{sale.billId}</div>
                          <div className="customer-name">{sale.customer}</div>
                          <div className="notes-cell">{sale.notes}</div>
                          <div className="amount-cell">₹{sale.amount.toLocaleString('en-IN')}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="add-entry-card">
                    <div className="section-heading">
                      <h2>Add Entry</h2>
                      <p>Manual office sale</p>
                    </div>
                    <div className="form-grid">
                      <div className="form-group customer-search-group">
                        <label>Customer Name</label>
                        <input
                          type="text"
                          value={customerSearchQuery}
                          onChange={(event) => handleCustomerSearch(event.target.value)}
                          placeholder="e.g. Sharma Restaurant"
                        />
                        {customerResults.length > 0 && (
                          <div className="search-results">
                            {customerResults.map((customer) => {
                              const isNew =
                                customer.canReturnCylinder === false ||
                                customer.customerType === 'NEW' ||
                                customer.customer_type === 'NEW';
                              return (
                                <button
                                  type="button"
                                  key={customer.id}
                                  className="search-item"
                                  onClick={() => handleSelectCustomer(customer)}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                    <span>{customer.name}</span>
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                        background: isNew ? '#FEF3C7' : '#DBEAFE',
                                        color: isNew ? '#92400E' : '#1E40AF',
                                      }}
                                    >
                                      {isNew ? 'NEW' : 'EXISTING'}
                                    </span>
                                  </span>
                                  <span>{customer.phone}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {selectedCustomer && (() => {
                          const isSelectedNew =
                            selectedCustomer.canReturnCylinder === false ||
                            selectedCustomer.customerType === 'NEW' ||
                            selectedCustomer.customer_type === 'NEW';
                          return (
                            <div
                              style={{
                                marginTop: '8px',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                fontSize: '12px',
                                fontWeight: 500,
                                background: isSelectedNew ? '#FFFBEB' : '#EFF6FF',
                                border: `1px solid ${isSelectedNew ? '#FDE68A' : '#BFDBFE'}`,
                                color: isSelectedNew ? '#92400E' : '#1E40AF',
                              }}
                            >
                              {isSelectedNew
                                ? 'New Customer — first cylinder purchase. Empty cylinder return is disabled (0 empties recorded).'
                                : 'Existing Customer — eligible for empty cylinder return with this sale.'}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="form-group">
                        <label>Bill Number</label>
                        <input
                          type="text"
                          value={billNumber}
                          onChange={(event) => setBillNumber(event.target.value)}
                          placeholder="B-2422"
                        />
                      </div>
                      <div className="form-group product-search-group">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <label style={{ margin: 0 }}>Products & Quantity</label>
                          <button 
                            type="button" 
                            className="text-link-btn" 
                            style={{ color: '#0052cc', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500 }}
                            onClick={() => {
                              setTempSelectedProducts([...selectedProducts]);
                              setIsProductModalOpen(true);
                            }}
                          >
                            + Select products
                          </button>
                        </div>
                        
                        {selectedProducts.length === 0 ? (
                          <div 
                            className="dashed-add-block" 
                            style={{ border: '1px dashed #ccc', borderRadius: '8px', padding: '24px', textAlign: 'center', cursor: 'pointer', backgroundColor: '#f9fbfd' }}
                            onClick={() => {
                              setTempSelectedProducts([...selectedProducts]);
                              setIsProductModalOpen(true);
                            }}
                          >
                            <div style={{ fontSize: '24px', color: '#666', marginBottom: '8px' }}>+</div>
                            <div style={{ color: '#555' }}>Add cylinder / item to sale</div>
                          </div>
                        ) : (
                          <div className="selected-product">
                            {selectedProducts.map((product) => (
                              <div key={product.id} className="sales-input-group" style={{ marginBottom: '10px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <strong>{product.name}</strong>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    onClick={() => handleRemoveProduct(product.id)}
                                  >
                                    ✕
                                  </button>
                                </div>
                                <span className="sales-input-label">
                                  {product.type === 'COMMERCIAL' ? 'Commercial Qty' : 'Domestic Qty'} · Rate ₹{Number(product.price || 0).toLocaleString('en-IN')}
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  value={product.quantity}
                                  onChange={(event) => handleProductQtyChange(product.id, event.target.value)}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="field-note">Select up to 2 products and enter quantity for each selected domestic/commercial product</p>
                      <div className="form-group">
                        <label>Total Amount</label>
                        <input type="text" value={`₹ ${totalAmount.toLocaleString('en-IN')}`} readOnly />
                      </div>
                      
                      <SplitPaymentInput 
                        totalAmount={totalAmount}
                        payments={officePayments}
                        onChange={setOfficePayments}
                        mode={officePaymentMode}
                        onModeChange={setOfficePaymentMode}
                      />

                      <div className="form-group">
                        <label>Notes</label>
                        <textarea
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          placeholder="Optional details..."
                        />
                      </div>
                      <div className="file-upload-card">
                        <input id="sales-file-upload" type="file" onChange={handleFileUpload} />
                        <label htmlFor="sales-file-upload" className="upload-label">
                          <div className="upload-icon">⬆</div>
                          <div>
                            <strong>Upload sales details</strong>
                            <div>CSV, XLSX, PDF or image · Max 10 MB</div>
                          </div>
                        </label>
                        {salesFile && <p className="upload-info">Selected file: {salesFile.name}</p>}
                      </div>
                      <button type="button" className="add-entry-btn" onClick={handleSubmitOfficeSale}>
                        + Add Entry
                      </button>
                      {officeSaleMessage && <div className="success-box">{officeSaleMessage}</div>}
                      {officeSaleError && <div className="error-box">{officeSaleError}</div>}
                      <p className="form-note">Duplicate bill numbers are blocked automatically</p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'cashier-requests' && (
              <section className="tab-content cashier-requests-tab">
                <div className="cashier-requests-shell">
                  <div className="request-header">
                    <h2>Customer service charge collections</h2>
                    <p>All pending PR penalty requests from Customer Issues dashboard appear here for cashier collection.</p>
                  </div>

                  <div className="request-types-top">
                    {[
                      { type: 'PR Penalty', title: 'Pressure regulator penalty charge' },
                      { type: 'Name Change', title: 'Update connection holder name' },
                      { type: 'New Connection', title: 'New connection will appear here' },
                      { type: 'Transfer Voucher', title: 'Connection transfer / shifting' },
                    ].map((req) => (
                      <article
                        key={req.type}
                        className={`request-type-card ${activeCashierRequestType === req.type ? 'active' : ''}`}
                        onClick={() => handleCashierTypeChange(req.type)}
                      >
                        <div className="request-icon" style={{backgroundColor: req.type === 'PR Penalty' ? '#091b31' : '#f7f0f1'}}>
                          {req.type === 'PR Penalty' && (
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: '#ffffff'}}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>
                          )}
                          {req.type === 'Name Change' && (
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><path d="M16 3.128a4 4 0 0 1 0 7.744"></path><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><circle cx="9" cy="7" r="4"></circle></svg>
                          )}
                          {req.type === 'New Connection' && (
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="19" x2="19" y1="8" y2="14"></line><line x1="22" x2="16" y1="11" y2="11"></line></svg>
                          )}
                          {req.type === 'Transfer Voucher' && (
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 17V3"></path><path d="m6 11 6 6 6-6"></path><path d="M19 21H5"></path></svg>
                          )}
                        </div>
                        <strong>{req.type}</strong>
                        <p>{req.title}</p>
                      </article>
                    ))}
                  </div>

                  <div className="requests-bottom-grid">
                    <div className="request-form-area">
                      <h3>
                        {isPenaltyType
                          ? '1. PR Penalty — Customer Details'
                          : isNameChangeType
                          ? '2. Name Change — Customer Details'
                          : isNewConnectionType
                          ? '3. New Connection — Customer Details'
                          : '4. Transfer Voucher — Customer Details'}
                      </h3>
                      <p className="form-info">Pending requests on the right are clickable. Only payment fields are editable.</p>
                      {cashierPenaltyError ? <div className="error-box">{cashierPenaltyError}</div> : null}

                      <form className="request-form">
                        <div className="form-row">
                          <div className="form-field">
                            <label>{isTransferVoucherType ? 'New Name' : 'Customer Name'}</label>
                            <input
                              type="text"
                              value={cashierFormCustomerName}
                              onChange={(event) => setCashierFormCustomerName(event.target.value)}
                              placeholder="e.g. Anita Sharma"
                              readOnly={!!selectedCashierRequest}
                            />
                          </div>
                          <div className="form-field">
                            <label>Consumer Number</label>
                            <input
                              type="text"
                              value={cashierFormConsumerNumber}
                              onChange={(event) => setCashierFormConsumerNumber(event.target.value)}
                              placeholder="DOM-XXXXXXX"
                              readOnly={!!selectedCashierRequest}
                            />
                          </div>
                        </div>

                        <div className="form-row">
                          <div className="form-field">
                            <label>{isTransferVoucherType ? 'New Mobile Number' : 'Mobile Number'}</label>
                            <input
                              type="tel"
                              value={cashierFormMobileNumber}
                              onChange={(event) => setCashierFormMobileNumber(event.target.value)}
                              placeholder="+91 9XXXXXXXXX"
                              readOnly={!!selectedCashierRequest}
                            />
                          </div>
                          <div className="form-field">
                            <label>{isTransferVoucherType ? 'Existing Holder Name' : 'Connection ID / SV No.'}</label>
                            <input
                              type="text"
                              value={cashierFormConnectionIdOrHolder}
                              onChange={(event) => setCashierFormConnectionIdOrHolder(event.target.value)}
                              placeholder="SV-2824-XXXX"
                              readOnly={!!selectedCashierRequest}
                            />
                          </div>
                        </div>

                        <div className="form-field">
                          <label>{isTransferVoucherType ? 'New Address' : 'Address'}</label>
                          <input
                            type="text"
                            value={cashierFormAddress}
                            onChange={(event) => setCashierFormAddress(event.target.value)}
                            placeholder="House no, street, area, city, PIN"
                            readOnly={!!selectedCashierRequest}
                          />
                        </div>

                        {isNewConnectionType ? (
                          <div className="form-field">
                            <label>Products</label>
                            {selectedNewConnectionRequest?.products && selectedNewConnectionRequest.products.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                                {selectedNewConnectionRequest.products.map(product => (
                                  <div 
                                    key={product.id} 
                                    style={{ 
                                      display: 'inline-flex', 
                                      alignItems: 'center', 
                                      gap: '6px',
                                      backgroundColor: '#e6f4ea', 
                                      color: '#137333', 
                                      padding: '6px 12px', 
                                      borderRadius: '16px', 
                                      fontSize: '13px', 
                                      fontWeight: 500,
                                      border: '1px solid #ceead6'
                                    }}
                                  >
                                    <span>{product.name}</span>
                                    <span style={{ fontSize: '11px', opacity: 0.8, backgroundColor: 'rgba(19, 115, 51, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                                      {product.type}
                                    </span>
                                    <span style={{ fontWeight: 600 }}>₹{product.price}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={selectedNewConnectionRequest?.productDetails || ''}
                                placeholder="Requested products will appear here"
                                readOnly
                              />
                            )}
                          </div>
                        ) : null}

                        {isNameChangeType ? (
                          <div className="form-row">
                            <div className="form-field">
                              <label>Old Name (as on record)</label>
                              <input
                                type="text"
                                value={cashierFormOldName}
                                onChange={(event) => setCashierFormOldName(event.target.value)}
                                readOnly={!!selectedCashierRequest}
                              />
                            </div>
                            <div className="form-field">
                              <label>New Name (as requested)</label>
                              <input
                                type="text"
                                value={cashierFormNewName}
                                onChange={(event) => setCashierFormNewName(event.target.value)}
                                readOnly={!!selectedCashierRequest}
                              />
                            </div>
                          </div>
                        ) : null}

                        {isTransferVoucherType ? (
                          <>
                            <div className="form-field">
                              <label>Type of Connection Transfer</label>
                              <div className="radio-group">
                                <label className="radio-option">
                                  <input
                                    type="radio"
                                    name="transfer-type"
                                    value="INTRA_STATE"
                                    checked={transferVoucherStateType === 'INTRA_STATE'}
                                    onChange={(e) => setTransferVoucherStateType(e.target.value)}
                                  />
                                  <span>Intra State</span>
                                </label>
                                <label className="radio-option">
                                  <input
                                    type="radio"
                                    name="transfer-type"
                                    value="INTER_STATE"
                                    checked={transferVoucherStateType === 'INTER_STATE'}
                                    onChange={(e) => setTransferVoucherStateType(e.target.value)}
                                  />
                                  <span>Inter State</span>
                                </label>
                              </div>
                            </div>

                            <div className="form-row">
                              <div className="form-field">
                                <label>From State</label>
                                <input
                                  type="text"
                                  value={transferVoucherFromState}
                                  onChange={(e) => setTransferVoucherFromState(e.target.value)}
                                  placeholder="e.g., Maharashtra"
                                />
                              </div>
                              <div className="form-field">
                                <label>To State</label>
                                <input
                                  type="text"
                                  value={transferVoucherToState}
                                  onChange={(e) => setTransferVoucherToState(e.target.value)}
                                  placeholder="e.g., Karnataka"
                                />
                              </div>
                            </div>
                          </>
                        ) : null}

                        <div className="form-row">
                          <div className="form-field">
                            <label>{isTransferVoucherType ? 'Transfer Voucher Amount' : isNewConnectionType ? 'Total Amount' : 'Charge Amount'}</label>
                            <input
                              type="number"
                              value={cashierFormAmount}
                              onChange={(event) => setCashierFormAmount(event.target.value)}
                              readOnly={!!selectedCashierRequest}
                            />
                          </div>
                          {isNewConnectionType && (
                            <div className="form-field">
                              <label>Deposit Amount</label>
                              <input
                                type="number"
                                value={selectedNewConnectionRequest?.depositAmount ?? ''}
                                readOnly
                              />
                            </div>
                          )}
                        </div>

                        <SplitPaymentInput 
                          totalAmount={Number(cashierFormAmount) || 0}
                          payments={requestPayments}
                          onChange={setRequestPayments}
                          mode={requestPaymentInputMode}
                          onModeChange={setRequestPaymentInputMode}
                        />

                        <div className="form-field" style={{ marginTop: '16px' }}>
                          <label>Remarks</label>
                          <textarea
                            value={requestRemarks}
                            onChange={(event) => setRequestRemarks(event.target.value)}
                            placeholder="Optional notes for audit trail..."
                          ></textarea>
                        </div>

                        <div className="form-actions row-actions">
                          <button
                            type="button"
                            className="submit-btn"
                            onClick={handleSubmitPenaltyRequest}
                            disabled={requestSubmitting || !selectedCashierRequest || selectedCashierRequest.status !== 'PENDING'}
                          >
                            {requestSubmitting ? 'Submitting...' : '✓ Submit & Generate Receipt'}
                          </button>
                          <button type="button" className="reset-btn" onClick={handleResetPenaltyRequestForm} disabled={false}>Reset</button>
                        </div>
                      </form>
                    </div>

                    <aside className="recent-requests-panel">
                      <h3>Recent Requests</h3>
                      <p className="section-date">Today</p>

                      <div className="customer-search-wrapper">
                        <input
                          type="text"
                          className="customer-search-input"
                          value={cashierRequestCustomerSearchQuery}
                          onChange={(e) => handleCashierRequestCustomerSearch(e.target.value)}
                          placeholder={`Search customer by name for ${activeCashierRequestType}...`}
                        />
                        {cashierRequestCustomerSearchQuery && cashierRequestCustomerResults.length > 0 && (
                          <div className="customer-search-results">
                            {cashierRequestCustomerResults.map((customer) => (
                              <button
                                key={customer.id}
                                type="button"
                                className="customer-result-item"
                                onClick={() => handleSelectCashierRequestCustomer(customer)}
                              >
                                <div className="customer-result-name">{customer.name}</div>
                                <div className="customer-result-meta">
                                  {customer.consumer_number && <span>#{customer.consumer_number}</span>}
                                  {customer.phone && <span>{customer.phone}</span>}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {activeCashierRequestsLoading ? <p>Loading requests...</p> : null}
                      {!activeCashierRequestsLoading && !activeCashierRequests.length ? <p>No requests found.</p> : null}

                      <div className="recent-list">
                        {activeCashierRequests.map((request) => {
                          const isPending = request.status === 'PENDING';
                          const isSelected =
                            isPenaltyType
                              ? Number(selectedPenaltyRequestId) === Number(request.id)
                              : isNameChangeType
                              ? Number(selectedNameChangeRequestId) === Number(request.id)
                              : isNewConnectionType
                              ? Number(selectedNewConnectionRequestId) === Number(request.id)
                              : Number(selectedTransferVoucherRequestId) === Number(request.id);

                          return (
                            <button
                              key={request.id}
                              type="button"
                              className={`recent-item ${isSelected ? 'is-selected' : ''} ${isPending ? 'is-clickable' : 'is-locked'}`}
                              onClick={() => handleSelectPenaltyRequest(request)}
                              disabled={!isPending}
                            >
                              <div className="request-info">
                                <p>{request.customerName}</p>
                                <small>{activeCashierRequestType}</small>
                              </div>

                              <div className="request-status">
                                <span className={`status-badge ${isPending ? 'pending' : 'approved'}`}>
                                  {request.status.toLowerCase()}
                                </span>
                                <span className="amount">₹{Number(request.amount || 0).toLocaleString('en-IN')}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </aside>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'other-receipts' && (
              <section className="tab-content other-receipts-tab">
                <div className="receipts-layout">
                  <div className="add-receipt-form">
                    <h2>Add Receipt</h2>
                    <p>Advances, due collections, miscellaneous</p>
                    <form onSubmit={handleAddReceipt}>
                      <div className="form-group">
                        <label>Type</label>
                        <div className="type-buttons">
                          <button type="button" className={`type-btn ${receiptType === 'ADVANCE' ? 'active' : ''}`} onClick={() => setReceiptType('ADVANCE')}>Advance</button>
                          <button type="button" className={`type-btn ${receiptType === 'DUE_COLLECTION' ? 'active' : ''}`} onClick={() => setReceiptType('DUE_COLLECTION')}>Due Collection</button>
                          <button type="button" className={`type-btn ${receiptType === 'OTHER' ? 'active' : ''}`} onClick={() => setReceiptType('OTHER')}>Other</button>
                        </div>
                      </div>
                      <div className="form-field">
                        <label>Amount</label>
                        <input type="number" placeholder="₹ 0" value={receiptAmount} onChange={(e) => setReceiptAmount(e.target.value)} required />
                      </div>
                      <div className="form-field">
                        <label>Description</label>
                        <input type="text" placeholder="From whom / what" value={receiptDescription} onChange={(e) => setReceiptDescription(e.target.value)} required />
                      </div>
                      <SplitPaymentInput 
                        totalAmount={Number(receiptAmount) || 0}
                        payments={receiptPayments}
                        onChange={setReceiptPayments}
                        mode={receiptPaymentMode}
                        onModeChange={setReceiptPaymentMode}
                      />
                      <div style={{ marginTop: '16px' }}>
                        <button type="submit" className="add-receipt-btn" disabled={receiptSubmitting}>
                          {receiptSubmitting ? 'Submitting...' : '+ Add Receipt'}
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="recent-receipts">
                    <h2>Recent Receipts</h2>
                    <p className="section-date">Today</p>
                    <div className="receipt-list">
                      {recentReceiptsLoading ? (
                        <p>Loading...</p>
                      ) : recentReceipts.length === 0 ? (
                        <p>No recent receipts.</p>
                      ) : (
                        recentReceipts.map((receipt) => (
                          <div key={receipt.id} className="receipt-item">
                            <div className="receipt-category">{receipt.typeLabel}</div>
                            <strong>{receipt.description}</strong>
                            <span className="receipt-amount">₹{Number(receipt.amount).toLocaleString('en-IN')}</span>
                            <div style={{ fontSize: '12px', opacity: 0.7, marginTop: '4px' }}>
                              {receipt.paymentModeLabel}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'credit-sales' && (
              <section className="tab-content credit-sales-tab">
                <div className="tab-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0, color: '#111827' }}>
                      Credit Sales · {creditSummary.totalCount || creditSales.length}
                    </h2>
                    <p style={{ margin: '4px 0 0 0', color: '#6b7280', fontSize: '14px' }}>
                      Customer credit sales recorded from driver deliveries. Settle outstanding balances via Cash or UPI.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setCreditDateFilterActive(!creditDateFilterActive)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        background: creditDateFilterActive ? '#eff6ff' : '#ffffff',
                        color: creditDateFilterActive ? '#1d4ed8' : '#374151',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                      title="Toggle between All Dates and Selected Date Range"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                      </svg>
                      {creditDateFilterActive
                        ? `Filtered: ${dateRange.startDate} to ${dateRange.endDate}`
                        : 'Showing: All Time (Click to filter by date)'}
                    </button>
                    <button
                      type="button"
                      onClick={loadCreditSales}
                      disabled={creditLoading}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        background: '#ffffff',
                        color: '#374151',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                      </svg>
                      Refresh
                    </button>
                  </div>
                </div>

                {/* 4 Summary Stat Cards */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '16px',
                    marginBottom: '24px',
                  }}
                >
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '16px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Total Credit Sales
                    </div>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
                      ₹{Number(creditSummary.totalCreditSales || 0).toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                      {creditSummary.totalCount || 0} total invoice(s)
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '12px',
                      padding: '16px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>
                      Settled by Cashier
                    </div>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: '#15803d', marginTop: '6px' }}>
                      ₹{Number(creditSummary.totalSettled || 0).toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '12px', color: '#16a34a', marginTop: '4px' }}>
                      {creditSummary.settledCount || 0} fully cleared
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '12px',
                      padding: '16px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase' }}>
                      Outstanding Pending
                    </div>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: '#dc2626', marginTop: '6px' }}>
                      ₹{Number(creditSummary.totalPending || 0).toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '12px', color: '#b45309', marginTop: '4px' }}>
                      {creditSummary.pendingCount || 0} unpaid or partial invoice(s)
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '16px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Settlement Mode
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f8c4a', marginTop: '8px' }}>
                      Cash / UPI
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
                      Independent from driver daily cash bag
                    </div>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    marginBottom: '16px',
                  }}
                >
                  {/* Status Pills */}
                  <div style={{ display: 'flex', gap: '8px', background: '#f1f5f9', padding: '4px', borderRadius: '10px' }}>
                    {[
                      { id: 'ALL', label: `All (${creditSummary.totalCount || 0})` },
                      { id: 'PENDING', label: `Pending (${creditSummary.pendingCount || 0})` },
                      { id: 'PARTIAL', label: 'Partially Paid' },
                      { id: 'PAID', label: `Settled (${creditSummary.settledCount || 0})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCreditStatusFilter(tab.id)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '8px',
                          border: 'none',
                          background: creditStatusFilter === tab.id ? '#ffffff' : 'transparent',
                          color: creditStatusFilter === tab.id ? '#0f172a' : '#64748b',
                          fontWeight: creditStatusFilter === tab.id ? 700 : 500,
                          fontSize: '13px',
                          boxShadow: creditStatusFilter === tab.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                          cursor: 'pointer',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Search input */}
                  <form onSubmit={handleCreditSearch} style={{ display: 'flex', gap: '8px', minWidth: '320px' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth="2"
                        style={{ position: 'absolute', left: '10px', top: '11px' }}
                      >
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                      </svg>
                      <input
                        type="text"
                        placeholder="Search customer, consumer #, driver, voucher..."
                        value={creditSearchQuery}
                        onChange={(e) => setCreditSearchQuery(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 12px 8px 32px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13px',
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#0f8c4a',
                        color: '#ffffff',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Search
                    </button>
                  </form>
                </div>

                {/* Table */}
                <div className="table-container" style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                  <table className="cash-in-table" style={{ width: '100%', minWidth: '980px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>DATE & TIME</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>VOUCHER</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>DRIVER</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>CUSTOMER</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>PRODUCT & BATCH</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center' }}>QTY</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>TOTAL</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>SETTLED</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>PENDING</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center' }}>STATUS</th>
                        <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center' }}>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {creditLoading ? (
                        <tr>
                          <td colSpan="11" style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                            Loading credit sales records...
                          </td>
                        </tr>
                      ) : creditSales.length === 0 ? (
                        <tr>
                          <td colSpan="11" style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                            No credit sales records found.
                          </td>
                        </tr>
                      ) : (
                        creditSales.map((sale) => {
                          const isPaid = sale.status === 'Paid';
                          const isPartial = sale.status === 'Partially Paid';
                          const driverInitials = (sale.driverName || 'DR')
                            .split(' ')
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase();

                          return (
                            <tr key={sale.saleId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '12px 14px', fontSize: '13px', whiteSpace: 'nowrap' }}>
                                <div style={{ fontWeight: 600, color: '#1e293b' }}>{sale.date}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{sale.createdAtFormatted ? sale.createdAtFormatted.split(' ')[1] + ' ' + (sale.createdAtFormatted.split(' ')[2] || '') : ''}</div>
                              </td>
                              <td style={{ padding: '12px 14px', fontSize: '13px' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: '#e0f2fe',
                                    color: '#0369a1',
                                    fontWeight: 700,
                                    fontSize: '12px',
                                  }}
                                >
                                  {sale.voucherNumber || `VCH-${sale.saleId}`}
                                </span>
                              </td>
                              <td style={{ padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <div
                                    style={{
                                      width: '28px',
                                      height: '28px',
                                      borderRadius: '50%',
                                      background: '#3b82f6',
                                      color: '#fff',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {driverInitials}
                                  </div>
                                  <div>
                                    <strong style={{ fontSize: '13px', color: '#1e293b' }}>{sale.driverName}</strong>
                                    {sale.driverPhone && <div style={{ fontSize: '11px', color: '#64748b' }}>{sale.driverPhone}</div>}
                                  </div>
                                </div>
                              </td>
                              <td style={{ padding: '12px 14px' }}>
                                <div>
                                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>{sale.customerName}</strong>
                                  <span
                                    style={{
                                      marginLeft: '6px',
                                      padding: '2px 6px',
                                      borderRadius: '4px',
                                      background: '#f1f5f9',
                                      color: '#475569',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                    }}
                                  >
                                    #{sale.consumerNumber}
                                  </span>
                                </div>
                                {sale.customerPhone && (
                                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                    📞 {sale.customerPhone}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '12px 14px' }}>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                                  {sale.product?.name || 'LPG Cylinder'}
                                </div>
                                <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                                  <span
                                    style={{
                                      fontSize: '10px',
                                      padding: '1px 5px',
                                      borderRadius: '4px',
                                      background: sale.product?.type === 'DOMESTIC' ? '#e0f2fe' : '#fef3c7',
                                      color: sale.product?.type === 'DOMESTIC' ? '#0369a1' : '#b45309',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {sale.product?.type || 'COMMERCIAL'}
                                  </span>
                                  {sale.batch?.batchNo && (
                                    <span style={{ fontSize: '10px', color: '#64748b' }}>
                                      Batch: {sale.batch.batchNo}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, fontSize: '13px' }}>
                                {sale.quantity || 1}
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                                ₹{Number(sale.totalAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'right', fontSize: '13px', color: '#15803d', fontWeight: 600 }}>
                                ₹{Number(sale.amountReceived || 0).toLocaleString('en-IN')}
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'right', fontSize: '13px', fontWeight: 800, color: sale.pendingAmount > 0 ? '#dc2626' : '#15803d' }}>
                                ₹{Number(sale.pendingAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '4px 10px',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    background: isPaid ? '#dcfce7' : isPartial ? '#fef3c7' : '#fee2e2',
                                    color: isPaid ? '#15803d' : isPartial ? '#b45309' : '#b91c1c',
                                  }}
                                >
                                  {sale.status}
                                </span>
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                                  {sale.pendingAmount > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCreditSettle(sale)}
                                      style={{
                                        padding: '6px 12px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        background: '#0f8c4a',
                                        color: '#ffffff',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                    >
                                      ✓ Settle
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: '12px', color: '#15803d', fontWeight: 600, padding: '6px 0' }}>
                                      Settled
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenCreditHistory(sale)}
                                    title="View Payment History"
                                    style={{
                                      padding: '6px 10px',
                                      borderRadius: '8px',
                                      border: '1px solid #cbd5e1',
                                      background: '#f8fafc',
                                      color: '#475569',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    History
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>

          {isProductModalOpen && (
            <div className="product-modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="product-modal-content" style={{ backgroundColor: '#fff', borderRadius: '8px', width: '90%', maxWidth: '800px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div className="product-modal-header" style={{ backgroundColor: '#0052cc', color: '#fff', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path></svg>
                      PRODUCT CATALOG
                    </div>
                    <h2 style={{ margin: 0, fontSize: '18px' }}>Select products & quantity</h2>
                    <p style={{ margin: 0, fontSize: '13px', opacity: 0.9 }}>Pick cylinders, refills or accessories to add to this sale</p>
                  </div>
                  <button 
                    onClick={() => setIsProductModalOpen(false)} 
                    style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >✕</button>
                </div>
                
                <div className="product-modal-body" style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
                  <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', alignItems: 'center' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2" style={{ position: 'absolute', left: '12px', top: '10px' }}><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                      <input 
                        type="text" 
                        placeholder="Search products..." 
                        value={productCatalogSearch}
                        onChange={(e) => setProductCatalogSearch(e.target.value)}
                        style={{ width: '100%', padding: '8px 12px 8px 36px', borderRadius: '6px', border: '1px solid #ddd', fontSize: '14px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', backgroundColor: '#f5f5f5', padding: '4px', borderRadius: '6px' }}>
                      {['All', 'Domestic', 'Commercial', 'Items'].map(tab => (
                        <button 
                          key={tab}
                          onClick={() => setProductCatalogTab(tab)}
                          style={{ 
                            padding: '6px 12px', 
                            borderRadius: '4px', 
                            border: 'none', 
                            background: productCatalogTab === tab ? '#fff' : 'transparent',
                            boxShadow: productCatalogTab === tab ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                            cursor: 'pointer',
                            fontSize: '13px',
                            fontWeight: productCatalogTab === tab ? 600 : 400
                          }}
                        >{tab}</button>
                      ))}
                    </div>
                  </div>

                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #eee', color: '#666', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '12px 8px' }}>Product</th>
                        <th style={{ padding: '12px 8px' }}>Category</th>
                        <th style={{ padding: '12px 8px', textAlign: 'right' }}>Price</th>
                        <th style={{ padding: '12px 8px', textAlign: 'center' }}>InStock</th>
                        <th style={{ padding: '12px 8px', textAlign: 'center' }}>Quantity</th>
                        <th style={{ padding: '12px 8px', textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productCatalog
                        .filter(p => {
                          if (productCatalogTab === 'All') return true;
                          if (productCatalogTab === 'Domestic') return String(p.type).toUpperCase() === 'DOMESTIC';
                          if (productCatalogTab === 'Commercial') return String(p.type).toUpperCase() === 'COMMERCIAL';
                          if (productCatalogTab === 'Items') return String(p.type).toUpperCase() === 'ITEM' || String(p.categoryName || '').toLowerCase().includes('item');
                          return true;
                        })
                        .map(product => {
                          const tempProd = tempSelectedProducts.find(p => p.id === product.id) || { quantity: 0 };
                          const qty = tempProd.quantity || 0;
                          return (
                            <tr key={product.id} style={{ borderBottom: '1px solid #eee' }}>
                              <td style={{ padding: '16px 8px', fontWeight: 500 }}>{product.name}</td>
                              <td style={{ padding: '16px 8px' }}>
                                <span style={{ fontSize: '10px', padding: '2px 6px', background: '#f5f5f5', borderRadius: '4px', fontWeight: 600, color: '#666', textTransform: 'uppercase' }}>
                                  {product.type || product.categoryName}
                                </span>
                              </td>
                              <td style={{ padding: '16px 8px', textAlign: 'right' }}>₹{Number(product.price || 0).toLocaleString('en-IN')}</td>
                              <td style={{ padding: '16px 8px', textAlign: 'center' }}>
                                <span style={{ color: product.stock > 0 ? '#10b981' : '#ef4444', fontWeight: 600 }}>{product.stock || 0}</span>
                              </td>
                              <td style={{ padding: '16px 8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                  <button 
                                    onClick={() => {
                                      const newQty = Math.max(0, qty - 1);
                                      const updated = [...tempSelectedProducts];
                                      const idx = updated.findIndex(p => p.id === product.id);
                                      if (idx >= 0) {
                                        updated[idx].quantity = newQty;
                                      } else {
                                        updated.push({ id: product.id, name: product.name, type: product.type, price: product.price, quantity: newQty });
                                      }
                                      setTempSelectedProducts(updated.filter(p => p.quantity > 0));
                                    }}
                                    style={{ width: '28px', height: '28px', borderRadius: '4px', border: 'none', background: '#f0f0f0', cursor: 'pointer', fontWeight: 'bold' }}
                                  >−</button>
                                  <input 
                                    type="number" 
                                    value={qty}
                                    readOnly
                                    style={{ width: '40px', textAlign: 'center', border: '1px solid #ddd', borderRadius: '4px', padding: '4px' }}
                                  />
                                  <button 
                                    onClick={() => {
                                      const newQty = qty + 1;
                                      const updated = [...tempSelectedProducts];
                                      const idx = updated.findIndex(p => p.id === product.id);
                                      if (idx >= 0) {
                                        updated[idx].quantity = newQty;
                                      } else {
                                        updated.push({ id: product.id, name: product.name, type: product.type, price: product.price, quantity: newQty });
                                      }
                                      setTempSelectedProducts(updated);
                                    }}
                                    style={{ width: '28px', height: '28px', borderRadius: '4px', border: 'none', background: '#f0f0f0', cursor: 'pointer', fontWeight: 'bold' }}
                                  >+</button>
                                </div>
                              </td>
                              <td style={{ padding: '16px 8px', textAlign: 'right' }}>
                                {qty > 0 ? `₹${(Number(product.price || 0) * qty).toLocaleString('en-IN')}` : '—'}
                              </td>
                            </tr>
                          );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="product-modal-footer" style={{ borderTop: '1px solid #eee', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '13px', color: '#666' }}>Set quantity next to any product to add it to the sale</span>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button 
                      onClick={() => setIsProductModalOpen(false)}
                      style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #ddd', background: '#fff', cursor: 'pointer', fontWeight: 500 }}
                    >Cancel</button>
                    <button 
                      onClick={() => {
                        setSelectedProducts(tempSelectedProducts);
                        setIsProductModalOpen(false);
                      }}
                      style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', background: '#48bb78', color: '#fff', cursor: 'pointer', fontWeight: 500 }}
                    >+ Add to sale</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Credit Sale Settlement Modal */}
          {isCreditSettleModalOpen && selectedCreditSale && (
            <div
              className="credit-settle-modal-overlay"
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.5)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  backgroundColor: '#fff',
                  borderRadius: '12px',
                  width: '90%',
                  maxWidth: '560px',
                  maxHeight: '90vh',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)',
                }}
              >
                {/* Header */}
                <div
                  style={{
                    backgroundColor: '#0f8c4a',
                    color: '#fff',
                    padding: '16px 24px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', opacity: 0.9 }}>
                      CREDIT SALE SETTLEMENT
                    </div>
                    <h2 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 700 }}>
                      Settle {selectedCreditSale.voucherNumber || `VCH-${selectedCreditSale.saleId}`}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreditSettleModalOpen(false)}
                    style={{
                      background: 'rgba(255,255,255,0.2)',
                      border: 'none',
                      borderRadius: '50%',
                      width: '32px',
                      height: '32px',
                      color: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '16px',
                    }}
                  >
                    ✕
                  </button>
                </div>

                {/* Body */}
                <form onSubmit={handleConfirmCreditSettle} style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
                  {/* Summary card */}
                  <div
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '14px',
                      marginBottom: '18px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                          {selectedCreditSale.customerName}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          Consumer #{selectedCreditSale.consumerNumber} · Driver: {selectedCreditSale.driverName}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          {selectedCreditSale.product?.name} (Qty: {selectedCreditSale.quantity})
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>{selectedCreditSale.date}</div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: '8px',
                        paddingTop: '10px',
                        borderTop: '1px solid #e2e8f0',
                        textAlign: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Total Amount</div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                          ₹{Number(selectedCreditSale.totalAmount).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Already Settled</div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#15803d' }}>
                          ₹{Number(selectedCreditSale.amountReceived).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: '#dc2626', fontWeight: 700 }}>Pending Balance</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#dc2626' }}>
                          ₹{Number(selectedCreditSale.pendingAmount).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Payment Mode Selector: strictly Cash or UPI */}
                  <div style={{ marginBottom: '18px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#374151', marginBottom: '8px' }}>
                      Settlement Payment Method
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <button
                        type="button"
                        onClick={() => setCreditSettlePaymentMethod('CASH')}
                        style={{
                          padding: '12px',
                          borderRadius: '8px',
                          border: creditSettlePaymentMethod === 'CASH' ? '2px solid #0f8c4a' : '1px solid #d1d5db',
                          background: creditSettlePaymentMethod === 'CASH' ? '#f0fdf4' : '#ffffff',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ fontSize: '20px' }}>💵</span>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: creditSettlePaymentMethod === 'CASH' ? '#15803d' : '#374151' }}>
                            Cash
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>Physical cash received</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCreditSettlePaymentMethod('UPI')}
                        style={{
                          padding: '12px',
                          borderRadius: '8px',
                          border: creditSettlePaymentMethod === 'UPI' ? '2px solid #0f8c4a' : '1px solid #d1d5db',
                          background: creditSettlePaymentMethod === 'UPI' ? '#f0fdf4' : '#ffffff',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ fontSize: '20px' }}>📱</span>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: creditSettlePaymentMethod === 'UPI' ? '#15803d' : '#374151' }}>
                            UPI / Online
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>GPay, PhonePe, QR</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Settlement Amount */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>
                        Amount to Settle (₹)
                      </label>
                      <button
                        type="button"
                        onClick={() => setCreditSettleAmount(String(selectedCreditSale.pendingAmount))}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#0f8c4a',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        Pay Full Pending (₹{Number(selectedCreditSale.pendingAmount).toLocaleString('en-IN')})
                      </button>
                    </div>
                    <input
                      type="number"
                      step="any"
                      min="1"
                      max={selectedCreditSale.pendingAmount}
                      value={creditSettleAmount}
                      onChange={(e) => setCreditSettleAmount(e.target.value)}
                      required
                      placeholder="Enter amount"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        fontSize: '15px',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                      }}
                    />
                  </div>

                  {/* Payment Date */}
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#374151', marginBottom: '6px' }}>
                      Settlement Date
                    </label>
                    <input
                      type="date"
                      value={creditSettleDate}
                      onChange={(e) => setCreditSettleDate(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        fontSize: '14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                      }}
                    />
                  </div>

                  {/* Notes / Reference */}
                  <div style={{ marginBottom: '18px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#374151', marginBottom: '6px' }}>
                      Notes / Reference (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UPI Ref # or receipt remarks"
                      value={creditSettleNotes}
                      onChange={(e) => setCreditSettleNotes(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        fontSize: '14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                      }}
                    />
                  </div>

                  {/* Error & Success alerts */}
                  {creditSettleError && (
                    <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#fee2e2', color: '#b91c1c', fontSize: '13px', marginBottom: '16px' }}>
                      ⚠️ {creditSettleError}
                    </div>
                  )}
                  {creditSettleSuccess && (
                    <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#dcfce7', color: '#15803d', fontSize: '13px', marginBottom: '16px' }}>
                      ✓ {creditSettleSuccess}
                    </div>
                  )}

                  {/* Footer actions */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setIsCreditSettleModalOpen(false)}
                      disabled={creditSettleSubmitting}
                      style={{
                        padding: '10px 18px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        background: '#fff',
                        color: '#374151',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creditSettleSubmitting}
                      style={{
                        padding: '10px 20px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#0f8c4a',
                        color: '#fff',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: creditSettleSubmitting ? 'not-allowed' : 'pointer',
                        opacity: creditSettleSubmitting ? 0.7 : 1,
                      }}
                    >
                      {creditSettleSubmitting ? 'Recording Settlement...' : 'Confirm Settlement'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Payment History Modal */}
          {isCreditHistoryModalOpen && selectedCreditSale && (
            <div
              className="credit-history-modal-overlay"
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.5)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  backgroundColor: '#fff',
                  borderRadius: '12px',
                  width: '90%',
                  maxWidth: '540px',
                  maxHeight: '90vh',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
                }}
              >
                <div
                  style={{
                    backgroundColor: '#1e293b',
                    color: '#fff',
                    padding: '16px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                      Payment History – {selectedCreditSale.voucherNumber || `VCH-${selectedCreditSale.saleId}`}
                    </h3>
                    <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '2px' }}>
                      Customer: {selectedCreditSale.customerName} · Total: ₹{Number(selectedCreditSale.totalAmount).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreditHistoryModalOpen(false)}
                    style={{
                      background: 'rgba(255,255,255,0.2)',
                      border: 'none',
                      borderRadius: '50%',
                      width: '28px',
                      height: '28px',
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                  {creditHistoryLoading ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>Loading history...</div>
                  ) : creditHistoryError ? (
                    <div style={{ color: '#dc2626', textAlign: 'center', padding: '16px' }}>{creditHistoryError}</div>
                  ) : creditPaymentHistory.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '32px', color: '#64748b', fontSize: '13px' }}>
                      No settlements recorded yet for this credit sale.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px', fontWeight: 600, color: '#475569' }}>DATE</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600, color: '#475569', textAlign: 'right' }}>AMOUNT</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600, color: '#475569', textAlign: 'center' }}>MODE</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600, color: '#475569' }}>NOTES</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600, color: '#475569' }}>RECORDED BY</th>
                        </tr>
                      </thead>
                      <tbody>
                        {creditPaymentHistory.map((p) => (
                          <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '10px', fontWeight: 500 }}>{p.paymentDate}</td>
                            <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: '#15803d' }}>
                              ₹{Number(p.amount).toLocaleString('en-IN')}
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  background: p.paymentMethod === 'UPI' ? '#e0f2fe' : '#f0fdf4',
                                  color: p.paymentMethod === 'UPI' ? '#0369a1' : '#15803d',
                                }}
                              >
                                {p.paymentMethod}
                              </span>
                            </td>
                            <td style={{ padding: '10px', color: '#64748b' }}>{p.notes || '—'}</td>
                            <td style={{ padding: '10px', color: '#64748b' }}>{p.recordedBy || 'Cashier'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div style={{ padding: '12px 20px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => setIsCreditHistoryModalOpen(false)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: 600,
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default CashIn;
