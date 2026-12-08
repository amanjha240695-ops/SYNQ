import '../../styles/admin.css';

const AdminReportsSection = ({ reports = [] }) => {
  return (
    <div className="synq-admin-panel">
      <div className="synq-admin-panel-header">
        <div>
          <h2 className="synq-admin-panel-title">Activity, Active Users & Download Reports</h2>
          <p className="synq-admin-panel-desc">
            Track active user counts, download/share visits, and review volume across periods.
          </p>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="synq-admin-empty">
          No report rows available yet. Reports will populate as usage and download metrics are recorded.
        </div>
      ) : (
        <div className="synq-admin-table-wrap">
          <table className="synq-admin-table">
            <thead>
              <tr>
                <th>Period / Metric</th>
                <th>Active Users</th>
                <th>Download Visits</th>
                <th>Reviews Received</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((row, idx) => (
                <tr key={row.id || row._id || idx}>
                  <td>{row.period || row.label || `Snapshot ${idx + 1}`}</td>
                  <td>{row.activeUsers ?? 0}</td>
                  <td>{row.downloadVisits ?? 0}</td>
                  <td>{row.reviewsCount ?? 0}</td>
                  <td>
                    <span className="synq-admin-badge">{row.status || 'Tracked'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminReportsSection;