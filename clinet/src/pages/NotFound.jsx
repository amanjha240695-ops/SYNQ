import { Link } from 'react-router-dom';
import Button from '../components/common/Button';

const NotFound = () => {
  return (
    <div className="auth-page" style={{ flexDirection: 'column', textAlign: 'center', gap: '12px' }}>
      <h1 style={{ fontSize: '3rem', color: 'var(--brand-primary)' }}>404</h1>
      <p style={{ color: 'var(--text-secondary)' }}>The page you are looking for does not exist on Synq.</p>
      <Link to="/">
        <Button variant="primary">Return Home</Button>
      </Link>
    </div>
  );
};

export default NotFound;