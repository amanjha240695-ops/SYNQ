import { useRef, useState } from 'react';
import { Calendar, Camera, Check, Copy, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { authService } from '../../services/authService';
import { uploadService } from '../../services/uploadService';
import { calculateAge } from '../../utils/formatDate';
import ProfilePicture from './ProfilePicture';
import Button from '../common/Button';
import '../../styles/profile.css';

const ProfileCard = () => {
  const { user, updateUserState } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef(null);
  const userAge = user?.dateOfBirth ? calculateAge(user.dateOfBirth) : null;

  const handleCopyUsername = () => {
    if (!user?.username) return;
    navigator.clipboard.writeText(user.username);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAvatarSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingAvatar(true);
      setAvatarProgress(0);
      setStatusMessage('');

      // Upload profile picture into the dedicated synq_avatars Cloudinary folder
      const uploaded = await uploadService.uploadMediaToCloudinary(
        file,
        (pct) => {
          setAvatarProgress(pct);
        },
        'synq_avatars'
      );

      const res = await uploadService.saveProfileAvatar({
        avatarUrl: uploaded.secureUrl,
        avatarPublicId: uploaded.publicId,
      });

      const nextAvatar = res?.data?.avatar || res?.avatar;
      const nextPublicId = res?.data?.avatarPublicId || res?.avatarPublicId;

      if (res?.success && nextAvatar) {
        updateUserState({
          avatar: nextAvatar,
          avatarPublicId: nextPublicId,
        });
        setStatusMessage('Profile picture updated safely.');
      } else {
        setStatusMessage(res?.message || 'Failed to update profile picture.');
      }
    } catch (error) {
      setStatusMessage(
        error?.response?.data?.message || error?.message || 'Failed to update profile picture.'
      );
    } finally {
      setUploadingAvatar(false);
      setAvatarProgress(0);
      e.target.value = '';
    }
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      const res = await authService.updateProfile({ name, bio });
      if (res.success && res.data?.user) {
        updateUserState(res.data.user);
        setStatusMessage('Profile details saved.');
      }
    } catch (error) {
      setStatusMessage(
        error?.response?.data?.message || error?.message || 'Could not update profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="auth-card synq-profile-card">
      <div className="synq-profile-hero">
        <div className="synq-profile-avatar-wrap">
          <ProfilePicture src={user?.avatar} name={user?.name} size={102} isOnline={true} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
            className="synq-profile-camera-btn"
            title="Change profile picture"
          >
            <Camera size={16} />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleAvatarSelected} />
        </div>

        <h3 className="synq-profile-name">{user?.name}</h3>

        <button
          type="button"
          onClick={handleCopyUsername}
          className="synq-profile-handle-btn"
        >
          <span>@{user?.username}</span>
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>

      {/* Account info summary grid */}
      <div className="synq-profile-info-grid">
        <div className="synq-profile-info-tile">
          <div className="synq-profile-info-label">
            <Mail size={13} /> Email Address
          </div>
          <div className="synq-profile-info-value email">
            {user?.email}
          </div>
        </div>

        <div className="synq-profile-info-tile">
          <div className="synq-profile-info-label">
            <Calendar size={13} /> Age & Wellness Mode
          </div>
          <div className="synq-profile-info-value">
            {userAge !== null ? `${userAge} yrs` : 'Verified'}{' '}
            {userAge !== null && userAge < 18 ? '(Hourly Break Alerts)' : '(Standard)'}
          </div>
        </div>

        <div className="synq-profile-info-tile">
          <div className="synq-profile-info-label">
            <ShieldCheck size={13} /> Account Security
          </div>
          <div className="synq-profile-info-value">
            JWT + Bcrypt Protected
          </div>
        </div>

        <div className="synq-profile-info-tile">
          <div className="synq-profile-info-label">
            <UserCheck size={13} /> Media Retention
          </div>
          <div className="synq-profile-info-value">
            30-Day Auto-Cleanup
          </div>
        </div>
      </div>

      {uploadingAvatar && (
        <div className="synq-profile-upload-wrap">
          <div className="synq-profile-upload-track">
            <div className="synq-profile-upload-fill" style={{ width: `${avatarProgress}%` }} />
          </div>
          <span className="synq-profile-upload-text">
            Uploading avatar... {avatarProgress}%
          </span>
        </div>
      )}

      {statusMessage && (
        <div className="synq-profile-status-banner">
          {statusMessage}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSaveDetails}>
        <div className="auth-field">
          <label>Display Name</label>
          <input
            type="text"
            className="auth-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="auth-field">
          <label>About / Bio</label>
          <textarea
            rows={2}
            className="auth-input"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </div>

        <Button type="submit" variant="primary" disabled={savingProfile}>
          {savingProfile ? 'Saving...' : 'Save Profile Changes'}
        </Button>
      </form>
    </div>
  );
};

export default ProfileCard;