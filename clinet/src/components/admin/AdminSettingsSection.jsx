import Button from '../common/Button';
import '../../styles/admin.css';

const DEFAULT_UPGRADES = [
  {
    id: 'upg-1',
    title: 'Mobile 360px - 480px Layout & Composer Polish',
    description: 'Refine narrow-screen chat headers, message composer inputs, and CSS rules from user feedback.',
    status: 'In Progress',
  },
  {
    id: 'upg-2',
    title: 'Random & Download-Flow Review Triggers',
    description: 'Prompt users during share, download, or random intervals to collect actionable enhancement reviews.',
    status: 'Active',
  },
  {
    id: 'upg-3',
    title: 'Review-Driven Feature & Performance Upgrades',
    description: 'Prioritize upcoming improvements based on user ratings, bug notes, and enhancement tags.',
    status: 'Planned',
  },
];

const AdminSettingsSection = ({
  settings = {},
  upgrades = DEFAULT_UPGRADES,
  onToggleSetting,
  savingSetting = false,
}) => {
  const randomPopupEnabled = Boolean(settings.randomReviewPopupEnabled ?? true);
  const downloadPromptEnabled = Boolean(settings.downloadReviewPromptEnabled ?? true);

  return (
    <div className="synq-admin-list-stack">
      <div className="synq-admin-panel">
        <div className="synq-admin-panel-header">
          <div>
            <h2 className="synq-admin-panel-title">App Settings & Review Prompts</h2>
            <p className="synq-admin-panel-desc">
              Control when users are invited to leave reviews and inspect core Synq operational settings.
            </p>
          </div>
        </div>

        <div className="synq-admin-list-stack">
          <div className="synq-admin-setting-card">
            <div>
              <div className="synq-admin-setting-label">Random In-App Review Popup</div>
              <div className="synq-admin-setting-sub">
                Show periodic review modal to active users to gather enhancement feedback
              </div>
            </div>
            <Button
              variant={randomPopupEnabled ? 'primary' : 'secondary'}
              disabled={savingSetting}
              onClick={() =>
                onToggleSetting?.('randomReviewPopupEnabled', !randomPopupEnabled)
              }
            >
              {randomPopupEnabled ? 'Enabled' : 'Disabled'}
            </Button>
          </div>

          <div className="synq-admin-setting-card">
            <div>
              <div className="synq-admin-setting-label">Download & Share Section Review Prompt</div>
              <div className="synq-admin-setting-sub">
                Display review prompt around download and share actions to capture user ratings
              </div>
            </div>
            <Button
              variant={downloadPromptEnabled ? 'primary' : 'secondary'}
              disabled={savingSetting}
              onClick={() =>
                onToggleSetting?.('downloadReviewPromptEnabled', !downloadPromptEnabled)
              }
            >
              {downloadPromptEnabled ? 'Enabled' : 'Disabled'}
            </Button>
          </div>

          <div className="synq-admin-setting-card">
            <div>
              <div className="synq-admin-setting-label">Cloud Media Auto-Cleanup Policy</div>
              <div className="synq-admin-setting-sub">
                Shared media files automatically expire after 30 days as configured in Synq
              </div>
            </div>
            <span className="synq-admin-badge">30-Day Retention</span>
          </div>
        </div>
      </div>

      <div className="synq-admin-panel">
        <div className="synq-admin-panel-header">
          <div>
            <h2 className="synq-admin-panel-title">Upcoming Upgrades & Enhancements</h2>
            <p className="synq-admin-panel-desc">
              Track CSS upgrades, mobile responsiveness improvements, and user-requested features.
            </p>
          </div>
        </div>

        <div className="synq-admin-list-stack">
          {upgrades.map((item, idx) => (
            <div key={item.id || item._id || idx} className="synq-admin-setting-card">
              <div>
                <div className="synq-admin-setting-label">{item.title}</div>
                <div className="synq-admin-setting-sub">{item.description}</div>
              </div>
              <span className="synq-admin-badge">{item.status || 'Planned'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AdminSettingsSection;