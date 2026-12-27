import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Briefcase, BriefcaseBusiness, CalendarDays, Car, Check, Clock, Gamepad2, GraduationCap, HeartPulse,
  Info, Loader2, MapPin, Scissors, ShoppingBag, Smartphone, Sparkles, Star, Store, Tag, UtensilsCrossed, Wrench, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { usePageScrollLock } from '../lib/scrollLock';

const ICONS: Record<string, LucideIcon> = {
  UtensilsCrossed, ShoppingBag, Wrench, Smartphone, GraduationCap, HeartPulse, Scissors, Car, Gamepad2,
  BriefcaseBusiness, CalendarDays, Sparkles, Tag, Store, MapPin, Clock, Briefcase,
};

export function CategoryIcon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon size={size} className={className} aria-hidden="true" />;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 shrink-0 grid-cols-3 grid-rows-3 gap-[2px] rounded-[9px] border border-accent/40 bg-panel p-[5px] shadow-glow-sm" aria-hidden="true">
        <i className="col-span-1 rounded-[1px] bg-accent" />
        <i className="col-span-2 rounded-[1px] bg-accent" />
        <i className="col-span-1 row-span-2 rounded-[1px] bg-text-main" />
        <i className="rounded-[1px] bg-mint" />
        <i className="rounded-[1px] bg-mint" />
        <i className="col-start-3 rounded-[1px] bg-accent-deep" />
      </span>
      {!compact && (
        <span className="font-display text-[21px] font-bold leading-none tracking-[-0.03em] text-text-main">
          FIND<span className="text-lavender">IT</span>
        </span>
      )}
    </span>
  );
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-text-muted">
      <Loader2 size={26} className="animate-spin text-accent" />
      <span className="font-mono text-[11px] uppercase tracking-[0.18em]">{label}</span>
    </div>
  );
}

export function Spinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-white/[0.06] ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden p-4">
      <Skeleton className="mb-4 h-44 w-full" />
      <Skeleton className="mb-2 h-4 w-24" />
      <Skeleton className="mb-2 h-6 w-3/4" />
      <Skeleton className="mb-4 h-4 w-full" />
      <div className="flex gap-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-24" />
      </div>
    </div>
  );
}

export function Avatar({ name, color = '#A855F7', size = 'md' }: { name: string; color?: string; size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl font-display font-bold text-ink ${dims}`} style={{ backgroundColor: color }} aria-hidden="true">
      {letters}
    </span>
  );
}

export function Stars({ value, size = 14, className = '' }: { value: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-line'} />
      ))}
    </span>
  );
}

export function StarPicker({ value, onChange, disabled = false }: { value: number; onChange: (value: number) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          disabled={disabled}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 transition hover:scale-110 disabled:cursor-not-allowed"
        >
          <Star size={26} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-line hover:text-amber-300'} />
        </button>
      ))}
    </div>
  );
}

export function ListingBadges({ isDemo, verified, featured, className = '' }: { isDemo?: boolean; verified?: boolean; featured?: boolean; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {isDemo && (
        <span className="badge-amber" title="Demonstration data. This is not a real business.">
          Example listing
        </span>
      )}
      {!isDemo && verified && (
        <span className="badge-mint" title="Ownership or details checked by FindIt.">
          <Check size={11} /> Verified
        </span>
      )}
      {!isDemo && !verified && (
        <span className="badge-neutral" title="This business has not claimed this listing yet. Details come from publicly available business information.">
          Unclaimed listing
        </span>
      )}
      {featured && !isDemo && <span className="badge-purple">Featured</span>}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const cls =
    status === 'approved' || status === 'open'
      ? 'badge-mint'
      : status === 'pending' || status === 'answered'
        ? 'badge-amber'
        : status === 'rejected' || status === 'suspended' || status === 'closed'
          ? 'badge-red'
          : 'badge-neutral';
  const label: Record<string, string> = {
    approved: 'Approved', pending: 'Pending review', rejected: 'Rejected', suspended: 'Suspended',
    open: 'Open', answered: 'Answered', resolved: 'Resolved', closed: 'Closed',
  };
  return <span className={cls}>{label[status] ?? status}</span>;
}

export function EmptyState({
  icon, title, children, action, tone = 'default',
}: {
  icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; tone?: 'default' | 'error';
}) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center ${tone === 'error' ? 'border-red-400/30 bg-red-500/[0.03]' : 'border-line bg-panel/50'}`}>
      <div className={`mb-4 grid h-12 w-12 place-items-center rounded-2xl ${tone === 'error' ? 'bg-red-500/10 text-red-300' : 'bg-accent/10 text-lavender'}`}>
        {icon ?? (tone === 'error' ? <AlertTriangle size={22} /> : <Sparkles size={22} />)}
      </div>
      <h3 className="mb-2 text-lg font-semibold text-text-main">{title}</h3>
      {children && <div className="max-w-md text-sm leading-relaxed text-text-muted">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Notice({ children, tone = 'info', className = '' }: { children: ReactNode; tone?: 'info' | 'warn' | 'success' | 'error'; className?: string }) {
  const styles = {
    info: 'border-lavender/25 bg-lavender/[0.06] text-lavender',
    warn: 'border-amber-400/25 bg-amber-400/[0.06] text-amber-200',
    success: 'border-mint/25 bg-mint/[0.06] text-mint',
    error: 'border-red-400/25 bg-red-400/[0.06] text-red-200',
  }[tone];
  const Icon = tone === 'warn' || tone === 'error' ? AlertTriangle : tone === 'success' ? Check : Info;
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${styles} ${className}`}>
      <Icon size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function SectionHeading({
  eyebrow, title, description, action, center = false,
}: {
  eyebrow?: string; title: string; description?: string; action?: ReactNode; center?: boolean;
}) {
  return (
    <div className={`mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${center ? 'text-center sm:flex-col sm:items-center' : ''}`}>
      <div className={center ? 'mx-auto max-w-2xl' : 'max-w-2xl'}>
        {eyebrow && <p className={`eyebrow mb-3 ${center ? 'justify-center' : ''}`}>{eyebrow}</p>}
        <h2 className="text-2xl font-bold leading-tight text-text-main sm:text-3xl">{title}</h2>
        {description && <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-[15px]">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Modal({
  open, onClose, title, children, size = 'md', hideClose = false,
}: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; size?: 'sm' | 'md' | 'lg'; hideClose?: boolean;
}) {
  usePageScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const maxW = size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto overscroll-contain bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`relative w-full ${maxW} animate-fade-up rounded-t-2xl border border-accent/25 bg-panel shadow-glow sm:rounded-2xl`}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h3 className="text-lg font-semibold text-text-main">{title}</h3>
          {!hideClose && <button onClick={onClose} className="rounded-lg p-1.5 text-text-muted hover:bg-white/5 hover:text-white" aria-label="Close dialog"><X size={18} /></button>}
        </div>
        <div className="max-h-[78vh] overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

type CoverProps = { src?: string | null; alt?: string; className?: string; icon?: string; label?: string; style?: CSSProperties; eager?: boolean };

/** Image with a branded fallback when the photo is missing or cannot load. */
export function CoverImage({ src, alt = '', className = '', icon = 'Sparkles', label, style, eager = false }: CoverProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-accent-deep/55 via-panel to-ink ${className}`} style={style}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label={alt || label || 'Placeholder image'}>
          <div className="absolute inset-0 bg-grid-fine opacity-70" />
          <div className="relative flex flex-col items-center gap-2 text-lavender/80">
            <CategoryIcon name={icon} size={34} />
            {label && <span className="font-mono text-[9px] uppercase tracking-[0.18em]">{label}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition hover:text-lavender">
      <ArrowRight size={13} className="rotate-180" /> {children}
    </Link>
  );
}