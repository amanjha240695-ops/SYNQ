import Navbar from './Navbar';
import '../../styles/chat.css';

const MainLayout = ({
  children,
  archivedCount = 0,
  viewingArchived = false,
  onOpenArchived,
  onOpenAllChats,
  incomingSyncRequests = [],
  onRespondSyncRequest,
  respondingSyncId = null,
}) => {
  return (
    <div className="synq-app-shell">
      <Navbar
        archivedCount={archivedCount}
        viewingArchived={viewingArchived}
        onOpenArchived={onOpenArchived}
        onOpenAllChats={onOpenAllChats}
        incomingSyncRequests={incomingSyncRequests}
        onRespondSyncRequest={onRespondSyncRequest}
        respondingSyncId={respondingSyncId}
      />
      {children}
    </div>
  );
};

export default MainLayout;
