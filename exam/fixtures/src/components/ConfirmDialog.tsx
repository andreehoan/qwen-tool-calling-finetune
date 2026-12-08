import React from 'react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" className="dialog">
      <h2>{title}</h2>
      <div className="dialog-body">{message}</div>
      <div className="dialog-actions">
        <button onClick={onCancel}>{cancelLabel}</button>
        <button className={`btn-${confirmVariant}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
