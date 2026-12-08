import { useState } from 'react';
import { Check, Search, Users } from 'lucide-react';
import { chatService } from '../../services/chatService';
import ProfilePicture from '../profile/ProfilePicture';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/chatModals.css';

const MAX_GROUP_MEMBERS = 45;

const CreateGroupModal = ({ isOpen, onClose, onGroupCreated }) => {
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (value) => {
    setSearchQuery(value);
    if (value.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      setSearching(true);
      const res = await chatService.searchUsers(value.trim());
      if (res.success) {
        setSearchResults(res.data.users || []);
      }
    } catch (err) {
      console.error('User search failed:', err);
    } finally {
      setSearching(false);
    }
  };

  const toggleSelectUser = (person) => {
    setError('');
    setSelectedUsers((prev) => {
      const exists = prev.some((u) => u._id === person._id);
      if (exists) {
        return prev.filter((u) => u._id !== person._id);
      }
      if (prev.length >= MAX_GROUP_MEMBERS - 1) {
        setError(`Maximum ${MAX_GROUP_MEMBERS} members allowed in a group.`);
        return prev;
      }
      return [...prev, person];
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');

    if (!groupName.trim()) {
      setError('Please enter a group name.');
      return;
    }

    if (selectedUsers.length < 1) {
      setError('Select at least 1 member to create a group.');
      return;
    }

    try {
      setCreating(true);
      const res = await chatService.createGroup({
        groupName: groupName.trim(),
        groupDescription: groupDescription.trim(),
        memberIds: selectedUsers.map((u) => u._id),
      });

      if (res.success && res.data?.conversation) {
        onGroupCreated?.(res.data.conversation);
        setGroupName('');
        setGroupDescription('');
        setSelectedUsers([]);
        setSearchQuery('');
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create a New Group">
      <form className="auth-form" onSubmit={handleCreate}>
        {error && <div className="auth-error">{error}</div>}

        <div className="auth-field">
          <label>Group Name</label>
          <input
            type="text"
            className="auth-input"
            placeholder="e.g., College Squad, Family, Project Team"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            maxLength={60}
          />
        </div>

        <div className="auth-field">
          <label>Description (Optional)</label>
          <input
            type="text"
            className="auth-input"
            placeholder="What is this group about?"
            value={groupDescription}
            onChange={(e) => setGroupDescription(e.target.value)}
            maxLength={250}
          />
        </div>

        <div className="auth-field">
          <div className="synq-modal-label-row">
            <label>Add Members ({selectedUsers.length + 1}/{MAX_GROUP_MEMBERS})</label>
          </div>
          <div className="synq-modal-search-wrap">
            <Search size={16} className="synq-modal-search-icon" />
            <input
              type="text"
              className="auth-input synq-modal-search-input"
              placeholder="Search people by name or @username..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Selected Members Pills */}
        {selectedUsers.length > 0 && (
          <div className="synq-selected-pills-wrap">
            {selectedUsers.map((u) => (
              <span
                key={u._id}
                onClick={() => toggleSelectUser(u)}
                className="synq-selected-member-pill"
              >
                {u.name} ×
              </span>
            ))}
          </div>
        )}

        {/* Search Results List */}
        <div className="synq-modal-results-box">
          {searching ? (
            <p className="synq-modal-results-empty">
              Searching...
            </p>
          ) : searchResults.length === 0 ? (
            <p className="synq-modal-results-empty">
              Type a name or @username above to add friends
            </p>
          ) : (
            searchResults.map((person) => {
              const isSelected = selectedUsers.some((u) => u._id === person._id);
              return (
                <div
                  key={person._id}
                  onClick={() => toggleSelectUser(person)}
                  className={`synq-modal-user-row ${isSelected ? 'selected' : ''}`}
                >
                  <div className="synq-modal-user-info">
                    <ProfilePicture src={person.avatar} name={person.name} size={36} />
                    <div>
                      <div className="synq-modal-user-name">{person.name}</div>
                      <div className="synq-modal-user-handle">
                        @{person.username}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check size={18} color="var(--brand-accent)" />}
                </div>
              );
            })
          )}
        </div>

        <div className="synq-modal-footer-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={creating}>
            <Users size={16} /> {creating ? 'Creating...' : 'Create Group'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default CreateGroupModal;