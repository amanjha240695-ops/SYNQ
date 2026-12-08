import { getCircularAvatarUrl } from '../../config/cloudinary';
import '../../styles/profile.css';

/**
 * Renders a plain circular user avatar (strictly no border or ring) with a small green online dot.
 */
const ProfilePicture = ({ src, name = 'User', size = 44, isOnline = false }) => {
  const transformedUrl = getCircularAvatarUrl(src, size * 2);
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="synq-avatar-wrapper" style={{ width: size, height: size }}>
      {transformedUrl ? (
        <img
          src={transformedUrl}
          alt={name}
          className="synq-avatar-img"
          style={{ width: size, height: size }}
        />
      ) : (
        <div
          className="synq-avatar-fallback"
          style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
        >
          {initials || 'U'}
        </div>
      )}
      {isOnline && <span className="synq-online-dot" title="Online" />}
    </div>
  );
};

export default ProfilePicture;