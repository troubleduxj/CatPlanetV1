import { useEffect } from 'react';
import { useUIStore } from '../../store/useStore';
import { useI18n } from '../../i18n';
import { IconCheck, IconSparkles } from './Icons';

export function Toasts() {
  const toasts = useUIStore((s) => s.toasts);
  const clearToast = useUIStore((s) => s.clearToast);
  const { t } = useI18n();

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((toast) => setTimeout(() => clearToast(toast.id), 2900));
    return () => timers.forEach(clearTimeout);
  }, [toasts, clearToast]);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.tone}`}>
          {toast.tone === 'ok' ? <IconCheck /> : <IconSparkles />}
          <span>
            {toast.message.startsWith('@')
              ? t(toast.message.slice(1) as never)
              : toast.message}
          </span>
        </div>
      ))}
    </div>
  );
}
