import { useState } from 'react';
import { approvePurchaseLoad } from '../../services/cashierApi';

function PurchaseApprovalsCard({ approvals = [], onSuccess }) {
  const [approvingId, setApprovingId] = useState(null);

  const handleApprove = async (loadId) => {
    setApprovingId(loadId);
    try {
      await approvePurchaseLoad(loadId);
      onSuccess?.();
    } catch (error) {
      alert(error?.message || 'Failed to approve purchase load');
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <section className="summary-card">
      <div className="card-heading summary-heading-block">
        <div>
          <p className="summary-title">Purchase Approvals</p>
          <h2 className="summary-subtitle">Completed trips awaiting stock approval</h2>
        </div>
      </div>
      <div className="approvals-list">
        {approvals.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '13px' }}>
            No purchase loads awaiting approval
          </p>
        ) : (
          approvals.map((item) => (
            <div key={item.id} className="approval-card">
              <div className="approval-top-row">
                <p className="approval-name" style={{ color: 'black' }}>
                  {item.load || `Load-${item.id}`}
                </p>
                <p className="expense-amount approval-amount">
                  {Number(item.qty || 0).toLocaleString('en-IN')} CYL
                </p>
              </div>
              <p className="approval-meta">
                {item.invoice || 'Invoice'} · {item.driver || 'Purchase Driver'}
                {item.tripId ? ` · Trip #${item.tripId}` : ''}
              </p>
              {item.invoiceImageUrl ? (
                <a
                  className="view-link"
                  href={item.invoiceImageUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View invoice
                </a>
              ) : null}
              <div className="approval-button-row">
                <button
                  className="approve-button"
                  disabled={approvingId === item.id}
                  onClick={() => handleApprove(item.id)}
                >
                  {approvingId === item.id ? 'Approving…' : 'Approve stock'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default PurchaseApprovalsCard;
