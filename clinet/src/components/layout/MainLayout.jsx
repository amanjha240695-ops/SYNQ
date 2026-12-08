import Navbar from './Navbar';
import '../../styles/chat.css';

const MainLayout = ({
  children,
  archivedCount = 0,
  viewingArchived = false,
  onOpenArchived,
  onOpenAllChats,
}) => {
  return (
    <div className="synq-app-shell">
      <Navbar
        archivedCount={archivedCount}
        viewingArchived={viewingArchived}
        onOpenArchived={onOpenArchived}
        onOpenAllChats={onOpenAllChats}
      />
      {children}
    </div>
  );
};

export default MainLayout;