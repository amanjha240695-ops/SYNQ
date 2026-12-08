import { Activity, Download, MessageSquareQuote, Star, Users } from 'lucide-react';
import '../../styles/admin.css';

const AdminStatsGrid = ({ stats = {} }) => {
  const cards = [
    {
      id: 'totalUsers',
      label: 'Total Users',
      value: stats.totalUsers ?? 0,
      meta: 'Registered accounts on Synq',
      Icon: Users,
    },
    {
      id: 'activeUsers',
      label: 'Active Users',
      value: stats.activeUsers ?? 0,
      meta: 'Currently active / online sessions',
      Icon: Activity,
    },
    {
      id: 'downloadVisits',
      label: 'Download / Share Visits',
      value: stats.downloadVisits ?? 0,
      meta: 'Users reaching download or share flow',
      Icon: Download,
    },
    {
      id: 'totalReviews',
      label: 'User Reviews',
      value: stats.totalReviews ?? 0,
      meta: 'Feedback collected for enhancements',
      Icon: MessageSquareQuote,
    },
    {
      id: 'avgRating',
      label: 'Average Rating',
      value: stats.averageRating ? `${Number(stats.averageRating).toFixed(1)} / 5` : '0.0 / 5',
      meta: 'Overall user satisfaction score',
      Icon: Star,
    },
  ];

  return (
    <div className="synq-admin-stats-grid">
      {cards.map(({ id, label, value, meta, Icon }) => (
        <div key={id} className="synq-admin-stat-card">
          <div className="synq-admin-stat-top">
            <span>{label}</span>
            <span className="synq-admin-stat-icon">
              <Icon size={17} />
            </span>
          </div>
          <div className="synq-admin-stat-value">{value}</div>
          <div className="synq-admin-stat-meta">{meta}</div>
        </div>
      ))}
    </div>
  );
};

export default AdminStatsGrid;