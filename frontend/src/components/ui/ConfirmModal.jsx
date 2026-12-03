// frontend/src/components/ui/ConfirmModal.jsx
import React from 'react';
import CommonConfirmModal from '../common/ConfirmModal';

export default function ConfirmModal({
  isOpen,
  open,
  onCancel,
  onConfirm,
  title,
  description,
  message,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  danger = true,
}) {
  return (
    <CommonConfirmModal
      open={Boolean(isOpen ?? open)}
      onCancel={onCancel}
      onConfirm={onConfirm}
      title={title || 'Are you sure?'}
      message={description || message || 'This action cannot be undone.'}
      confirmText={confirmText}
      cancelText={cancelText}
      danger={danger}
    />
  );
}
