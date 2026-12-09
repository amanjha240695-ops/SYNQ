import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Bell, Palette, Shield, Sparkles, User, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { useSocket } from '../hooks/useSocket';
import { chatService } from '../services/chatService';
import { syncService } from '../services/syncService';
import MainLayout from '../components/layout/MainLayout';
import ProfileCard from '../components/profile/ProfileCard';
import ProfilePicture from '../components/profile/ProfilePicture';
import NotificationPanel from '../components/notifications/NotificationPanel';
import Button from '../components/common/Button';
import '../styles/profile.css';

const Profile = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'account';

  const { user } = useAuth();
  const currentUserId = String(user?._id || user?.id || '');

  const { theme, toggleTheme, autoMoodEnabled, toggleAutoMood } = useTheme();
  const { socket, isBrowserOnline, notifications, clearNotifications } = useSocket();
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [incomingSyncRequests, setIncomingSyncRequests] = useState([]);
  const [respondingSyncId, setRespondingSyncId] = useState(null);

  const loadIncomingSyncRequests = useCallback(async () => {
    if (!isBrowserOnline || !currentUserId) return;
    try {
      const res = await syncService.getRequests();
      if (res?.success) {
        setIncomingSyncRequests(res.data?.incomingPending || []);
      }
    } catch (error) {
      console.error('Failed to load sync requests:', error);
    }
  }, [isBrowserOnline, currentUserId]);

  useEffect(() => {
    void loadIncomingSyncRequests();
  }, [loadIncomingSyncRequests]);

  useEffect(() => {
    if (!socket || !currentUserId) return;

    const handleSyncRequestReceived = ({ request } = {}) => {
      if (!request) return;
      const recipientId = String(request.recipient?._id || request.recipient || '');
      if (recipientId !== currentUserId) return;

      setIncomingSyncRequests((prev) => {
        if (prev.some((item) => String(item._id) === String(request._id))) return prev;
        return [request, ...prev];
      });
    };

    socket.on('sync:request_received', handleSyncRequestReceived);
    return () => {
      socket.off('sync:request_received', handleSyncRequestReceived);
    };
  }, [socket, currentUserId]);

  useEffect(() => {
    if (activeTab !== 'privacy') return;

    let isMounted = true;

    const loadBlockedUsers = async () => {
      try {
        const res = await chatService.getBlockedUsers();
        if (isMounted && res.success) {
          setBlockedUsers(res.data.blockedUsers || []);
        }
      } catch {
        // Ignore network errors while loading blocked contacts
      }
    };

    void loadBlockedUsers();

    return () => {
      isMounted = false;
    };
  }, [activeTab]);

  const handleUnblock = async (userId) => {
    try {
      const res = await chatService.toggleBlockUser(userId);
      if (res.success) {
        setBlockedUsers(res.data.blockedUsers || []);
      }
    } catch (error) {
      console.error('Failed to unblock user:', error);
    }
  };

  // Redirect to /chat only on accept; stay on current page when declined
  const handleRespondSyncRequest = async (requestId, action) => {
    if (!requestId || respondingSyncId) return;
    setRespondingSyncId(requestId);
    try {
      const res = await syncService.respondToRequest(requestId, action);
      if (res?.success) {
        setIncomingSyncRequests((prev) =>
          prev.filter((item) => String(item._id) !== String(requestId))
        );
        if (action === 'accept') {
          navigate('/chat');
          return;
        }
        await loadIncomingSyncRequests();
      }
    } catch (error) {
      console.error('Failed to respond to sync request:', error);
    } finally {
      setRespondingSyncId(null);
    }
  };

  const totalNotificationBadgeCount =
    (Array.isArray(notifications) ? notifications.length : 0) + incomingSyncRequests.length;

  return (
    <MainLayout incomingSyncRequests={incomingSyncRequests}>
      <div className="synq-workspace-page">
        <div className="synq-workspace-container">
          <div className="synq-workspace-header">
            <h1>Account & Workspace Settings</h1>
            <p className="synq-workspace-subtitle">
              Manage your Synq identity, privacy controls, chat mood wallpapers, and notifications.
            </p>
          </div>

          <div className="synq-workspace-grid">
            {/* Left settings menu */}
            <div className="synq-workspace-nav">
              <button
                type="button"
                className={`synq-workspace-nav-btn ${activeTab === 'account' ? 'active' : ''}`}
                onClick={() => setSearchParams({ tab: 'account' })}
              >
                <User size={18} /> Profile & Identity
              </button>

              <button
                type="button"
                className={`synq-workspace-nav-btn ${activeTab === 'appearance' ? 'active' : ''}`}
                onClick={() => setSearchParams({ tab: 'appearance' })}
              >
                <Palette size={18} /> Chat Theme & Mood
              </button>

              <button
                type="button"
                className={`synq-workspace-nav-btn ${activeTab === 'privacy' ? 'active' : ''}`}
                onClick={() => setSearchParams({ tab: 'privacy' })}
              >
                <Shield size={18} /> Privacy & Blocked
              </button>

              <button
                type="button"
                className={`synq-workspace-nav-btn ${activeTab === 'notifications' ? 'active' : ''}`}
                onClick={() => setSearchParams({ tab: 'notifications' })}
              >
                <Bell size={18} /> Notifications ({totalNotificationBadgeCount})
              </button>

              <button
                type="button"
                className={`synq-workspace-nav-btn ${activeTab === 'requests' ? 'active' : ''}`}
                onClick={() => setSearchParams({ tab: 'requests' })}
              >
                <UserPlus size={18} /> New Requests ({incomingSyncRequests.length})
              </button>
            </div>

            {/* Right active content panel */}
            <div className="synq-workspace-panel">
              {activeTab === 'account' && <ProfileCard />}

              {activeTab === 'appearance' && (
                <div>
                  <h2 className="synq-appearance-title">Appearance & Mood Wallpapers</h2>
                  <p className="synq-appearance-desc">
                    Customize how Synq looks and how conversation backgrounds react to your chat mood.
                  </p>

                  <div className="synq-setting-row">
                    <div>
                      <div className="synq-setting-title">Surface Mode</div>
                      <div className="synq-setting-desc">
                        Switch between Warm Ivory Light and Deep Navy Dark mode
                      </div>
                    </div>
                    <Button variant="primary" onClick={toggleTheme}>
                      {theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
                    </Button>
                  </div>

                  <div className="synq-setting-row">
                    <div>
                      <div className="synq-setting-title with-icon">
                        <Sparkles size={16} color="var(--brand-accent)" /> Dynamic Mood Wallpapers
                      </div>
                      <div className="synq-setting-desc">
                        Automatically displays hearts, confetti, lightning, or rain illustrations behind chats based on mood
                      </div>
                    </div>
                    <Button variant={autoMoodEnabled ? 'accent' : 'secondary'} onClick={toggleAutoMood}>
                      {autoMoodEnabled ? 'Enabled' : 'Disabled'}
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === 'privacy' && (
                <div>
                  <h2 className="synq-appearance-title">Privacy & Blocked Contacts</h2>
                  <p className="synq-appearance-desc">
                    Blocked contacts cannot message or call you. You can unblock them anytime.
                  </p>

                  {blockedUsers.length === 0 ? (
                    <div className="synq-empty-state-box">
                      <Ban size={28} className="synq-empty-state-icon" />
                      <p>No blocked users in your list.</p>
                    </div>
                  ) : (
                    blockedUsers.map((person) => (
                      <div key={person._id} className="synq-setting-row">
                        <div className="synq-blocked-user-row">
                          <ProfilePicture src={person.avatar} name={person.name} size={42} />
                          <div>
                            <div className="synq-setting-title">{person.name}</div>
                            <div className="synq-blocked-user-handle">
                              @{person.username}
                            </div>
                          </div>
                        </div>
                        <Button variant="secondary" onClick={() => handleUnblock(person._id)}>
                          Unblock
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'requests' && (
                <div>
                  <div className="synq-notif-header-row">
                    <div>
                      <h2 className="synq-notif-panel-title">New Requests</h2>
                      <p className="synq-notif-panel-sub">
                        Incoming "Sync with me" requests. Accept to open Chats, or decline to stay here.
                      </p>
                    </div>
                  </div>

                  <NotificationPanel
                    incomingRequests={incomingSyncRequests}
                    onRespondRequest={handleRespondSyncRequest}
                    respondingId={respondingSyncId}
                  />
                </div>
              )}

              {activeTab === 'notifications' && (
                <div>
                  <div className="synq-notif-header-row">
                    <div>
                      <h2 className="synq-notif-panel-title">Notification Center</h2>
                      <p className="synq-notif-panel-sub">
                        Incoming "Sync with me" requests and real-time alerts.
                      </p>
                    </div>
                    {notifications.length > 0 && (
                      <Button variant="secondary" onClick={clearNotifications}>
                        Clear All
                      </Button>
                    )}
                  </div>

                  {incomingSyncRequests.length > 0 && (
                    <div className="synq-sync-requests-section">
                      <NotificationPanel
                        incomingRequests={incomingSyncRequests}
                        onRespondRequest={handleRespondSyncRequest}
                        respondingId={respondingSyncId}
                      />
                    </div>
                  )}

                  {notifications.length === 0 && incomingSyncRequests.length === 0 ? (
                    <div className="synq-empty-state-box notifications">
                      <Bell size={28} className="synq-empty-state-icon" />
                      <p>You are all caught up! No unread notifications or sync requests.</p>
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <div key={item.id} className="synq-setting-row">
                        <div>
                          <div className="synq-setting-title">{item.title}</div>
                          <div className="synq-notif-item-body">{item.body}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Profile;
