import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import type { AppNotification } from '../lib/types';
import { useAuth } from '../context/AppContext';

type NotificationsResponse = { notifications: AppNotification[]; unreadCount: number };

export function NotificationBell({ inline = false, className = '' }: { inline?: boolean; className?: string }) {
  const { user } = useAuth();
  const routerLocation = useLocation();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api<NotificationsResponse>('/api/notifications');
      setItems(res.notifications);
      setUnread(res.unreadCount);
    } catch {
      /* notifications are not critical; keep the last known list */
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnread(0);
      return;
    }
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  useEffect(() => {
    if (user) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routerLocation.pathname]);

  useEffect(() => {
    if (inline) return;
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [inline]);

  useEffect(() => {
    setOpen(false);
  }, [routerLocation.pathname]);

  if (!user) return null;

  const openPanel = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      const now = new Date().toISOString();
      setItems((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
      await api('/api/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    }
  };

  const markRead = (id: string) => {
    setItems((list) => list.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)));
    void api(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => undefined);
    setOpen(false);
  };

  const panel = (
    <div
      className={
        inline
          ? 'mt-2 overflow-hidden rounded-xl border border-line bg-panel'
          : 'absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-fade-in overflow-hidden rounded-xl border border-line bg-panel shadow-glow'
      }
      role="menu"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">Notifications</p>
        <span className="text-[11px] text-text-muted">Viewer updates</span>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-text-muted">No notifications yet. When someone opens your listing, you will see a message here.</p>
      ) : (
        <div className="max-h-80 overflow-y-auto overscroll-contain">
          {items.map((n) => (
            <Link
              key={n.id}
              to="/owner"
              onClick={() => markRead(n.id)}
              className={`block border-b border-line/60 px-4 py-3 transition last:border-b-0 hover:bg-white/5 ${n.readAt ? '' : 'bg-mint/[0.06]'}`}
              role="menuitem"
            >
              <div className="flex items-start gap-2.5">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-line' : 'bg-mint'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-text-muted">{n.body}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-text-muted/80">{timeAgo(n.createdAt)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  if (inline) {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={() => void openPanel()}
          className="flex w-full items-center justify-between rounded-xl border border-line bg-white/[0.03] px-3.5 py-3 text-left text-sm font-medium text-text-main"
          aria-expanded={open}
        >
          <span className="flex items-center gap-2.5">
            <Bell size={16} className="text-mint" /> Notifications
          </span>
          {unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mint px-1.5 text-[11px] font-bold text-ink">{unread > 9 ? '9+' : unread}</span>}
        </button>
        {open && panel}
      </div>
    );
  }

  return (
    <div className={`relative ${className}`} ref={wrapRef}>
      <button
        type="button"
        onClick={() => void openPanel()}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-line bg-white/[0.03] text-text-muted transition hover:border-accent/50 hover:text-white"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-mint px-1 text-[10px] font-bold text-ink">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && panel}
    </div>
  );
}