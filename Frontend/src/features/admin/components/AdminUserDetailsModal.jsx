import React from 'react';
import { Badge } from '../../../shared/components/ui/Badge.jsx';
import { Modal } from '../../../shared/components/ui/Modal.jsx';
import { Avatar } from '../../../shared/components/ui/Avatar.jsx';

/**
 * Feature Subcomponent: AdminUserDetailsModal
 * Layer: features/admin/components/
 * Responsibility: Modal dialog presenting comprehensive profile details for a selected organization member.
 */
export const AdminUserDetailsModal = ({ user, onClose }) => {
  if (!user) return null;

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={onClose}
      title="User Profile Details"
      maxWidth="max-w-md"
      bodyClassName="p-6 space-y-5"
    >
      <div className="text-center space-y-2">
        <Avatar
          src={user.avatar}
          name={user.name}
          size="xl"
          className="mx-auto ring-4 ring-indigo-50 shadow-xs"
        />
        <h4 className="text-base font-bold text-slate-900">{user.name}</h4>
        <p className="text-xs text-slate-500">@{user.username}</p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <Badge variant={user.role === 'Admin' ? 'danger' : 'primary'}>
            {user.role}
          </Badge>
          <Badge variant={user.status === 'active' ? 'success' : 'default'}>
            {user.status}
          </Badge>
        </div>
      </div>

      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2.5 text-xs">
        <div className="flex justify-between">
          <span className="text-slate-400">Email:</span>
          <span className="font-semibold text-slate-800">{user.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Department:</span>
          <span className="font-semibold text-slate-800 capitalize">{user.department || 'General'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Job Title:</span>
          <span className="font-semibold text-slate-800">{user.jobTitle || 'Member'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Last Active:</span>
          <span className="font-semibold text-slate-800">{user.lastActive}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Joined Organization:</span>
          <span className="font-semibold text-slate-800">{user.joinedDate || '2026-01-01'}</span>
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </Modal>
  );
};

export default AdminUserDetailsModal;
