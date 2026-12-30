import * as Dialog from '@radix-ui/react-dialog'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { AlertCircle, Check, CheckCircle2, Info, X } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

export function Button({ variant = 'secondary', size = 'md', className = '', type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }) {
  return <button type={type} className={`btn btn-${variant} btn-${size} ${className}`} {...props} />
}

export function IconButton({ label, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} {...props}>{children}</button>
}

export function Modal({ open, onOpenChange, title, description, children, wide = false }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="modal-overlay" />
      <Dialog.Content className={`modal-content ${wide ? 'modal-wide' : ''}`} onEscapeKeyDown={() => onOpenChange(false)}>
        <div className="modal-heading">
          <div><Dialog.Title>{title}</Dialog.Title>{description && <Dialog.Description>{description}</Dialog.Description>}</div>
          <Dialog.Close asChild><IconButton label="关闭弹窗"><X size={19} /></IconButton></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = '确认', danger = false, onConfirm, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; children?: ReactNode }) {
  return <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="modal-overlay" />
      <AlertDialog.Content className="modal-content confirm-content">
        <AlertDialog.Title>{title}</AlertDialog.Title>
        <AlertDialog.Description>{description}</AlertDialog.Description>
        {children}
        <div className="modal-actions">
          <AlertDialog.Cancel asChild><Button>取消</Button></AlertDialog.Cancel>
          <AlertDialog.Action asChild><Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button></AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p>{action}</div>
}

export function StatusBadge({ task }: { task: Task }) {
  return <span className={`badge ${task.status === 'completed' ? 'badge-success' : 'badge-neutral'}`}>{task.status === 'completed' ? <Check size={13} /> : <span className="status-dot" />}{task.status === 'completed' ? '已完成' : '未完成'}</span>
}

export function ToastRegion() {
  const { toasts, dismissToast } = useApp()
  return <div className="toast-region" aria-live="polite">{toasts.map((toast) => <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} key={toast.id}>
    {toast.kind === 'success' ? <CheckCircle2 size={19} /> : toast.kind === 'error' ? <AlertCircle size={19} /> : <Info size={19} />}
    <span>{toast.message}</span><IconButton label="关闭提示" onClick={() => dismissToast(toast.id)}><X size={16} /></IconButton>
  </div>)}</div>
}

export function PageHeading({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions && <div className="page-actions">{actions}</div>}</div>
}
