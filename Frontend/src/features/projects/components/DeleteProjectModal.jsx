import React from "react";
import { DestructiveReasonModal } from "../../../shared/components/ui/DestructiveReasonModal.jsx";

/**
 * Feature Component: DeleteProjectModal
 * Layer: features/projects/components/
 * Standardized project deletion confirmation modal wrapping DestructiveReasonModal.
 */
export const DeleteProjectModal = ({
  isOpen,
  onClose,
  onConfirm,
  projectName = "this project",
  isDeleting = false,
  apiError = "",
}) => (
  <DestructiveReasonModal
    isOpen={isOpen}
    onClose={onClose}
    onConfirm={onConfirm}
    title="Delete Project?"
    itemName={projectName}
    impactDescription="This action cannot be undone and will permanently remove all associated tasks, task subtasks, comments, and member assignments."
    placeholder="Explain why this project needs to be deleted..."
    confirmLabel="Delete Project"
    deletingLabel="Deleting Project..."
    iconColorClass="text-rose-500"
    isDeleting={isDeleting}
    apiError={apiError}
  />
);

export default DeleteProjectModal;
