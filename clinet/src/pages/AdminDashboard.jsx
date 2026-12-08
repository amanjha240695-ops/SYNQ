import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  MessageSquareQuote,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { adminAuthStorage, adminService } from '../services/adminService';
import MainLayout from '../components/layout/MainLayout';
import Button from '../components/common/Button';
import AdminLoginGate from '../components/admin/AdminLoginGate';
import AdminStatsGrid from '../components/admin/AdminStatsGrid';
import AdminReviewsList from '../components/admin/AdminReviewsList';
import AdminReportsSection from '../components/admin/AdminReportsSection';
import AdminSettingsSection from '../components/admin/AdminSettingsSection';
import AppReviewModal from '../components/feedback/AppReviewModal';
import '../styles/admin.css';

const AdminDashboard = () => {
  const [adminUser, setAdminUser] = useState(() => adminAuthStorage.getAdmin());
  const [isAdminAuthed, setIsAdminAuthed] = useState(() => Boolean(adminAuthStorage.getToken()));
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState({});
  const [reviews, setReviews] = useState([]);
  const [reports, setReports] = useState([]);
  const [settings, setSettings] = useState({
    randomReviewPopupEnabled: true,
    downloadReviewPromptEnabled: true,
  });
  const [loading, setLoading] = useState(false);
  const [savingSetting, setSavingSetting] = useState(false);
  const [error, setError] = useState('');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  // Clear admin session and return to the login gate
  const handleLockPanel = useCallback(() => {
    adminAuthStorage.clearSession();
    setAdminUser(null);
    setIsAdminAuthed(false);
    setStats({});
    setReviews([]);
    setReports([]);
  }, []);

  const fetchAdminOverview = useCallback(
    async (isCancelled = () => false) => {
      if (!adminAuthStorage.getToken()) {
        if (!isCancelled()) {
          setIsAdminAuthed(false);
        }
        return;
      }

      try {
        if (!isCancelled()) {
          setLoading(true);
          setError('');
        }

        const [overviewRes, reviewsRes, reportsRes, settingsRes] = await Promise.allSettled([
          adminService.getDashboardOverview(),
          adminService.getReviews(),
          adminService.getReports(),
          adminService.getAppSettings(),
        ]);

        if (isCancelled()) return;

        const unauthorized = [overviewRes, reviewsRes, reportsRes, settingsRes].some(
          (res) => res.status === 'rejected' && [401, 403].includes(res.reason?.response?.status)
        );

        if (unauthorized) {
          handleLockPanel();
          return;
        }

        if (overviewRes.status === 'fulfilled' && overviewRes.value?.data) {
          setStats(overviewRes.value.data.stats || overviewRes.value.data || {});
        }

        if (reviewsRes.status === 'fulfilled' && reviewsRes.value?.data) {
          setReviews(reviewsRes.value.data.reviews || reviewsRes.value.data || []);
        }

        if (reportsRes.status === 'fulfilled' && reportsRes.value?.data) {
          setReports(reportsRes.value.data.reports || reportsRes.value.data || []);
        }

        if (settingsRes.status === 'fulfilled' && settingsRes.value?.data) {
          setSettings((prev) => ({
            ...prev,
            ...(settingsRes.value.data.settings || settingsRes.value.data || {}),
          }));
        }
      } catch (err) {
        if (!isCancelled()) {
          setError(err.response?.data?.message || 'Unable to load admin panel data.');
        }
      } finally {
        if (!isCancelled()) {
          setLoading(false);
        }
      }
    },
    [handleLockPanel]
  );

  useEffect(() => {
    if (!isAdminAuthed) return;

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchAdminOverview(() => cancelled);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAdminAuthed, fetchAdminOverview]);

  const handleToggleSetting = async (key, nextValue) => {
    const previousSettings = settings;
    const updated = { ...settings, [key]: nextValue };
    setSettings(updated);

    try {
      setSavingSetting(true);
      await adminService.updateAppSettings({ [key]: nextValue });
    } catch (err) {
      if ([401, 403].includes(err.response?.status)) {
        handleLockPanel();
        return;
      }
      setSettings(previousSettings);
      setError(err.response?.data?.message || 'Failed to update app setting.');
    } finally {
      setSavingSetting(false);
    }
  };

  const handleReviewSubmitted = (newReview) => {
    if (newReview) {
      setReviews((prev) => [newReview, ...prev]);
    } else {
      fetchAdminOverview();
    }
  };

  // Block access until valid admin credentials are verified via /auth/admin-login
  if (!isAdminAuthed) {
    return (
      <MainLayout>
        <div className="synq-admin-page">
          <AdminLoginGate
            onAuthenticated={(adminProfile) => {
              setAdminUser(adminProfile || null);
              setIsAdminAuthed(true);
            }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="synq-admin-page">
        <div className="synq-admin-container">
          <div className="synq-admin-header">
            <div>
              <h1 className="synq-admin-title">Synq Admin Command Center</h1>
              <p className="synq-admin-subtitle">
                Authenticated as {adminUser?.name || adminUser?.email || 'Admin'} — monitor users, active sessions, download traffic, user reviews, reports, and enhancements.
              </p>
            </div>

            <div className="synq-admin-header-actions">
              <Button variant="secondary" onClick={() => setReviewModalOpen(true)}>
                <Sparkles size={15} /> Preview Review Popup
              </Button>
              <Button variant="primary" onClick={() => fetchAdminOverview()} disabled={loading}>
                <RefreshCw size={15} /> {loading ? 'Refreshing...' : 'Refresh'}
              </Button>
              <Button variant="danger" onClick={handleLockPanel}>
                <Lock size={15} /> Lock Panel
              </Button>
            </div>
          </div>

          <div className="synq-admin-tabs">
            <button
              type="button"
              className={`synq-admin-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              <LayoutDashboard size={16} /> Overview
            </button>

            <button
              type="button"
              className={`synq-admin-tab-btn ${activeTab === 'reviews' ? 'active' : ''}`}
              onClick={() => setActiveTab('reviews')}
            >
              <MessageSquareQuote size={16} /> Reviews ({reviews.length})
            </button>

            <button
              type="button"
              className={`synq-admin-tab-btn ${activeTab === 'reports' ? 'active' : ''}`}
              onClick={() => setActiveTab('reports')}
            >
              <FileSpreadsheet size={16} /> Reports
            </button>

            <button
              type="button"
              className={`synq-admin-tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <Settings size={16} /> App Settings & Upgrades
            </button>
          </div>

          {error && <div className="synq-admin-error">{error}</div>}

          {activeTab === 'overview' && (
            <div className="synq-admin-list-stack">
              <AdminStatsGrid stats={stats} />
              <AdminReviewsList reviews={reviews.slice(0, 5)} />
            </div>
          )}

          {activeTab === 'reviews' && <AdminReviewsList reviews={reviews} />}

          {activeTab === 'reports' && <AdminReportsSection reports={reports} />}

          {activeTab === 'settings' && (
            <AdminSettingsSection
              settings={settings}
              onToggleSetting={handleToggleSetting}
              savingSetting={savingSetting}
            />
          )}
        </div>
      </div>

      <AppReviewModal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        triggerSource="in_app"
        onReviewSubmitted={handleReviewSubmitted}
      />
    </MainLayout>
  );
};

export default AdminDashboard;