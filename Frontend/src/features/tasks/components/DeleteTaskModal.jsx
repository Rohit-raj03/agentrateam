import React from "react";
import { DestructiveReasonModal } from "../../../shared/components/ui/DestructiveReasonModal.jsx";

/**
 * Feature Component: DeleteTaskModal
 * Layer: features/tasks/components/
 * Standardized task deletion confirmation modal wrapping DestructiveReasonModal.
 */
export const DeleteTaskModal = ({
  isOpen,
  onClose,
  onConfirm,
  taskTitle = "this task",
  isDeleting = false,
  apiError = "",
}) => (
  <DestructiveReasonModal
    isOpen={isOpen}
    onClose={onClose}
    onConfirm={onConfirm}
    title="Delete Task?"
    itemName={taskTitle}
    impactDescription="This action cannot be undone and will permanently remove all associated subtasks and discussions."
    placeholder="Explain why this task needs to be deleted..."
    confirmLabel="Delete Task"
    deletingLabel="Deleting Task..."
    iconColorClass="text-rose-600"
    isDeleting={isDeleting}
    apiError={apiError}
  />
);

export default DeleteTaskModal;
