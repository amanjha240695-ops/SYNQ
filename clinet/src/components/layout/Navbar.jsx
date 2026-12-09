import { useLocation, useNavigate } from 'react-router-dom';
import { Archive, Bell, LogOut, MessageSquare, Moon, Settings, Sun, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useSocket } from '../../hooks/useSocket';

/**
 * Custom Synq Brand Logo Mark (interlocking sync waves)
 */
export const SynqLogo = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M24.5 11.5C22.2 9.2 18.6 8.8 15.8 10.6L11.2 13.6C8.2 15.5 7.4 19.5 9.3 22.5C10.5 24.4 12.6 25.5 14.8 25.5"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M11.5 24.5C13.8 26.8 17.4 27.2 20.2 25.4L24.8 22.4C27.8 20.5 28.6 16.5 26.7 13.5C25.5 11.6 23.4 10.5 21.2 10.5"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeOpacity="0.82"
    />
    <circle cx="18" cy="18" r="2.6" fill="currentColor" />
  </svg>
);

const Navbar = ({
  archivedCount = 0,
  viewingArchived = false,
  onOpenArchived,
  onOpenAllChats,
  incomingSyncRequests = [],
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notifications } = useSocket();

  const totalUnreadAlerts =
    (Array.isArray(notifications) ? notifications.length : 0) +
    (Array.isArray(incomingSyncRequests) ? incomingSyncRequests.length : 0);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const currentSearch = location.search;
  const isChatRoute = location.pathname === '/chat';

  return (
    <nav className="synq-nav-rail">
      <div className="synq-nav-top">
        <div
          className="synq-rail-brand"
          onClick={() => {
            onOpenAllChats?.();
            navigate('/chat');
          }}
          style={{ cursor: 'pointer' }}
          title="Synq — Connect. Share. Belong."
        >
          <SynqLogo size={25} />
        </div>

        <button
          type="button"
          className={`synq-rail-btn ${isChatRoute && !viewingArchived ? 'active' : ''}`}
          onClick={() => {
            onOpenAllChats?.();
            navigate('/chat');
          }}
          title="Chats"
        >
          <MessageSquare size={21} />
        </button>

        {/* Desktop & Tablet only Archived Rail Button */}
        <button
          type="button"
          className={`synq-rail-btn synq-desktop-only-rail ${isChatRoute && viewingArchived ? 'active' : ''}`}
          onClick={() => {
            if (isChatRoute) {
              onOpenArchived?.();
            } else {
              navigate('/chat?view=archived');
            }
          }}
          title={`Archived Chats (${archivedCount})`}
        >
          <Archive size={20} />
          {archivedCount > 0 && <span className="synq-rail-badge" />}
        </button>

        <button
          type="button"
          className={`synq-rail-btn ${location.pathname === '/profile' && currentSearch === '?tab=notifications' ? 'active' : ''}`}
          onClick={() => navigate('/profile?tab=notifications')}
          title={`Notifications Center (${totalUnreadAlerts})`}
        >
          <Bell size={21} />
          {totalUnreadAlerts > 0 && <span className="synq-rail-badge" />}
        </button>

        <button
          type="button"
          className={`synq-rail-btn ${location.pathname === '/profile' && (!currentSearch || currentSearch === '?tab=account') ? 'active' : ''}`}
          onClick={() => navigate('/profile?tab=account')}
          title="Profile"
        >
          <User size={21} />
        </button>

        <button
          type="button"
          className={`synq-rail-btn ${location.pathname === '/profile' && currentSearch === '?tab=appearance' ? 'active' : ''}`}
          onClick={() => navigate('/profile?tab=appearance')}
          title="Settings & Themes"
        >
          <Settings size={21} />
        </button>
      </div>

      <div className="synq-nav-bottom">
        <button
          type="button"
          className="synq-rail-btn"
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        >
          {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
        </button>

        <button type="button" className="synq-rail-btn" onClick={handleLogout} title="Logout">
          <LogOut size={20} />
        </button>
      </div>
    </nav>
  );
};

export default Navbar;
