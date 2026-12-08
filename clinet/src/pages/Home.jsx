import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Loader from '../components/common/Loader';

const Home = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader text="Starting Synq..." />
      </div>
    );
  }

  return <Navigate to={isAuthenticated ? '/chat' : '/login'} replace />;
};

export default Home;