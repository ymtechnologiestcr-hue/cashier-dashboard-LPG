import { useState, useEffect } from 'react';
import ReportFilterBar from './ReportFilterBar';
import { getCashierDepositsReport } from '../../services/cashierApi';
import { exportToExcel, exportToPdf } from '../../utils/reportExportUtils';
import { toast } from 'sonner';

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DepositsReport() {
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ totalDepositIn: 0, totalDepositOut: 0, netDeposit: 0, count: 0 });
  const [filterInfo, setFilterInfo] = useState({ label: 'Today', startDate: '', endDate: '' });
  const [filters, setFilters] = useState({
    timeframe: 'month',
    startDate: '',
    endDate: '',
    status: 'ALL',
  });

  const fetchData = async (currentFilters) => {
    try {
      setLoading(true);
      const res = await getCashierDepositsReport(currentFilters);
      if (res?.success) {
        const list = res.data?.rows || res.data || [];
        setRows(Array.isArray(list) ? list : []);
        const totalIn = res.summary?.totalDepositIn ?? res.data?.summary?.totalDepositIn ?? list.reduce((s, r) => s + Number(r.depositIn || 0), 0);
        const totalOut = res.summary?.totalDepositOut ?? res.data?.summary?.totalDepositOut ?? list.reduce((s, r) => s + Number(r.depositOut || 0), 0);
        setSummary({
          totalDepositIn: Number(totalIn || 0),
          totalDepositOut: Number(totalOut || 0),
          netDeposit: Number(res.summary?.netDeposit ?? res.data?.summary?.netDeposit ?? (totalIn - totalOut)),
          count: list.length,
        });
        if (res.filter) setFilterInfo(res.filter);
      }
    } catch (err) {
      console.error('Fetch deposits report error:', err);
      toast.error('Failed to load deposits report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(filters);
  }, []);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    fetchData(newFilters);
  };

  const handleExportExcel = () => {
    try {
      exportToExcel({
        filename: `Deposits_Report_${filterInfo.startDate || 'all'}_to_${filterInfo.endDate || 'all'}.xlsx`,
        sheets: [
          {
            sheetName: 'Deposits Report',
            headers: ['Sl. No.', 'Date', 'Consumer Number', 'Customer Name', 'Type', 'Deposit In (₹)', 'Deposit Out (₹)', 'Status', 'Payment Mode'],
            data: rows.map((r, i) => [
              i + 1,
              r.date || '',
              r.consumerNumber || '',
              r.customerName || '',
              r.type || '',
              Number(r.depositIn || 0).toFixed(2),
              Number(r.depositOut || 0).toFixed(2),
              r.status || '',
              r.paymentMode || '',
            ]),
            totals: [
              'TOTAL',
              '',
              '',
              `${rows.length} records`,
              '',
              summary.totalDepositIn.toFixed(2),
              summary.totalDepositOut.toFixed(2),
              `Net: ${summary.netDeposit.toFixed(2)}`,
              '',
            ],
          },
        ],
      });
      toast.success('Deposits Report exported to Excel');
    } catch (err) {
      console.error(err);
      toast.error('Failed to export Excel');
    }
  };

  const handleExportPdf = () => {
    try {
      exportToPdf({
        filename: `Deposits_Report_${filterInfo.startDate || 'all'}.pdf`,
        title: 'Customer Deposits Report',
        subtitle: 'Deposit In (New Connections) and Deposit Out (Customer Transfers)',
        dateRange: filterInfo.label || 'Selected Period',
        headers: ['Sl.', 'Date', 'Consumer #', 'Customer Name', 'Type', 'Deposit In (₹)', 'Deposit Out (₹)', 'Status', 'Mode'],
        data: rows.map((r, i) => [
          i + 1,
          r.date || '',
          r.consumerNumber || '',
          r.customerName || '',
          r.type || '',
          Number(r.depositIn || 0).toFixed(2),
          Number(r.depositOut || 0).toFixed(2),
          r.status || '',
          r.paymentMode || '',
        ]),
        totals: ['TOTAL', '', '', '', '', summary.totalDepositIn.toFixed(2), summary.totalDepositOut.toFixed(2), '', ''],
        orientation: 'landscape',
      });
      toast.success('Deposits Report exported to PDF');
    } catch (err) {
      console.error(err);
      toast.error('Failed to export PDF');
    }
  };

  return (
    <div className="report-submodule">
      <div className="report-module-header">
        <div>
          <h2 className="report-module-title">Deposits Report</h2>
          <p className="report-module-desc">
            Track cylinder &amp; regulator deposits received (New Connection) and refunded (Transfer).
          </p>
        </div>
        <div className="report-header-actions">
          <button type="button" className="btn-export-excel" onClick={handleExportExcel}>
            <span className="export-icon">📊</span> Export Excel
          </button>
          <button type="button" className="btn-export-pdf" onClick={handleExportPdf}>
            <span className="export-icon">📄</span> Export PDF
          </button>
        </div>
      </div>

      <ReportFilterBar filters={filters} onFilterChange={handleFilterChange} showStatus={false} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', margin: '18px 0' }}>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '14px 18px' }}>
          <div style={{ fontSize: '12px', color: '#166534', fontWeight: 600 }}>Total Deposit In</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>{formatCurrency(summary.totalDepositIn)}</div>
        </div>
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '14px 18px' }}>
          <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: 600 }}>Total Deposit Out</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#dc2626', marginTop: '4px' }}>{formatCurrency(summary.totalDepositOut)}</div>
        </div>
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '14px 18px' }}>
          <div style={{ fontSize: '12px', color: '#1e40af', fontWeight: 600 }}>Net Deposit Movement</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#1d4ed8', marginTop: '4px' }}>{formatCurrency(summary.netDeposit)}</div>
        </div>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px 18px' }}>
          <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Records</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>{summary.count}</div>
        </div>
      </div>

      <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#fff' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#334155', textAlign: 'left' }}>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>#</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Date</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Consumer Number</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Customer Name</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Type</th>
              <th style={{ padding: '11px 14px', fontWeight: 700, textAlign: 'right' }}>Deposit In (₹)</th>
              <th style={{ padding: '11px 14px', fontWeight: 700, textAlign: 'right' }}>Deposit Out (₹)</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Status</th>
              <th style={{ padding: '11px 14px', fontWeight: 700 }}>Payment Mode</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="9" style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Loading deposits report...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan="9" style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>No deposit entries found for this period.</td></tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={r.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 14px', color: '#64748b' }}>{idx + 1}</td>
                  <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{r.date || '—'}</td>
                  <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0f172a' }}>{r.consumerNumber || '—'}</td>
                  <td style={{ padding: '10px 14px' }}>{r.customerName || '—'}</td>
                  <td style={{ padding: '10px 14px' }}>
                    <span style={{
                      padding: '3px 8px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 600,
                      background: String(r.type || '').toUpperCase().includes('NEW') ? '#dcfce7' : '#fee2e2',
                      color: String(r.type || '').toUpperCase().includes('NEW') ? '#166534' : '#991b1b',
                    }}>
                      {r.type || '—'}
                    </span>
                  </td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: Number(r.depositIn) > 0 ? '#15803d' : '#94a3b8' }}>
                    {Number(r.depositIn) > 0 ? formatCurrency(r.depositIn) : '—'}
                  </td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: Number(r.depositOut) > 0 ? '#dc2626' : '#94a3b8' }}>
                    {Number(r.depositOut) > 0 ? formatCurrency(r.depositOut) : '—'}
                  </td>
                  <td style={{ padding: '10px 14px' }}>{r.status || '—'}</td>
                  <td style={{ padding: '10px 14px' }}>{r.paymentMode || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
