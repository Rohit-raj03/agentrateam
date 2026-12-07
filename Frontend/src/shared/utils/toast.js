import toast from 'react-hot-toast';
import { isDoNotDisturb } from './presence.js';

const runIfAllowed = (fn) => {
  if (isDoNotDisturb()) return undefined;
  return fn();
};

/**
 * Extracts a human-friendly error message from any error shape.
 * Returns the meaningful server error message if available, otherwise fallback.
 */
export const extractErrorMessage = (err, fallback = 'Something went wrong.') => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.response?.data?.error) return err.response.data.error;
  if (err.data?.message) return err.data.message;
  if (err.message && err.message !== 'Network Error' && !err.message.includes('unexpected')) {
    return err.message;
  }
  return fallback;
};

/**
 * ZYRA Unified Toast Notification Utility
 * Follows minimal & modern SaaS design principles.
 */
export const showToast = {
  // Generic primitives
  success: (message) => runIfAllowed(() => toast.success(message)),
  error: (err, fallback = 'Something went wrong.') => {
    return runIfAllowed(() => toast.error(extractErrorMessage(err, fallback)));
  },
  loading: (message) => runIfAllowed(() => toast.loading(message)),
  dismiss: (id) => toast.dismiss(id),

  // Promise toast with loading -> success / error transitions
  promise: (promise, messages = {}) => {
    if (isDoNotDisturb()) return promise;
    return toast.promise(promise, {
      loading: messages.loading || 'Loading...',
      success: messages.success || 'Success!',
      error: (err) => extractErrorMessage(err, messages.error || 'Something went wrong.'),
    });
  },

  // Authentication Notifications
  auth: {
    loginSuccess: () => runIfAllowed(() => toast.success('Welcome back!')),
    loginError: (err) => {
      const msg = extractErrorMessage(err, 'Invalid email or password.');
      return runIfAllowed(() => toast.error(msg === 'Login failed' ? 'Invalid email or password.' : msg));
    },
    registerSuccess: () => runIfAllowed(() => toast.success('Account created successfully.')),
    registerError: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Something went wrong.'))),
    logoutSuccess: () => runIfAllowed(() => toast.success('Logged out successfully.')),
  },

  // Task Notifications
  tasks: {
    created: () => runIfAllowed(() => toast.success('Task created.')),
    updated: () => runIfAllowed(() => toast.success('Task updated.')),
    deleted: () => runIfAllowed(() => toast.success('Task deleted.')),
    deleteFailed: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Failed to delete task.'))),
    error: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Something went wrong.'))),
  },

  // Attachment Notifications
  attachments: {
    uploadStarted: (count = 1) =>
      runIfAllowed(() =>
        toast.loading(`Uploading ${count} attachment${count > 1 ? 's' : ''}...`, {
          id: 'upload-attachment-toast',
        })
      ),
    uploadCompleted: (count = 1) => {
      toast.dismiss('upload-attachment-toast');
      return runIfAllowed(() =>
        toast.success(
          `${count} attachment${count > 1 ? 's' : ''} uploaded.`
        )
      );
    },
    uploadFailed: (err) => {
      toast.dismiss('upload-attachment-toast');
      return runIfAllowed(() =>
        toast.error(
          extractErrorMessage(err, 'Failed to upload attachment.')
        )
      );
    },
    removed: () => runIfAllowed(() => toast.success('Attachment removed.')),
    removeFailed: (err) =>
      runIfAllowed(() => toast.error(extractErrorMessage(err, 'Failed to remove attachment.'))),
  },

  // Project Notifications
  projects: {
    created: () => runIfAllowed(() => toast.success('Project created.')),
    updated: () => runIfAllowed(() => toast.success('Project updated.')),
    deleted: () => runIfAllowed(() => toast.success('Project deleted.')),
    deleteFailed: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Failed to delete project.'))),
    error: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Something went wrong.'))),
  },

  // Server error fallback
  serverError: (err) => runIfAllowed(() => toast.error(extractErrorMessage(err, 'Something went wrong.'))),
};

export { toast };
export default showToast;

