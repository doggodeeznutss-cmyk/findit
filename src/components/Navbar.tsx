import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation as useRouterLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, Search, ShieldCheck, Store, X } from 'lucide-react';
import { useAuth } from '../context/AppContext';
import { Avatar, Logo } from './ui';
import { lockPageScroll } from '../lib/scrollLock';
import { NotificationBell } from './NotificationBell';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/explore', label: 'Explore' },
  { to: '/categories', label: 'Categories' },
  { to: '/businesses', label: 'Businesses' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
];

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileScrollY = useRef<number | null>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const y = mobileScrollY.current ?? window.scrollY;
    mobileScrollY.current = null;
    return lockPageScroll(y);
  }, [mobileOpen]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const routerLocation = useRouterLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [routerLocation.pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-ink/85 backdrop-blur-md">
      <div className="container-x flex h-16 items-center justify-between gap-4 lg:h-[70px]">
        <Link to="/" aria-label="FindIt home" className="shrink-0 rounded-lg">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative rounded-lg px-3.5 py-2 text-sm font-medium transition ${isActive ? 'text-text-main' : 'text-text-muted hover:text-text-main'}`
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && <span className="absolute inset-x-3.5 -bottom-[23px] h-[2px] rounded-full bg-mint shadow-[0_0_10px_#00E5C3] lg:-bottom-[25px]" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {loading ? (
            <div className="h-9 w-32 animate-pulse rounded-xl bg-white/[0.05]" />
          ) : user ? (
            <>
              <Link to="/requests" className="btn-ghost px-3 py-2 text-sm">Request board</Link>
              <NotificationBell />
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-1.5 pl-1.5 pr-2.5 text-sm font-medium text-text-main transition hover:border-accent/50"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <Avatar name={user.name} color={user.avatarColor} size="sm" />
                  <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                  {user.subscription.plan === 'premium' && <span className="badge-mint">PRO</span>}
                  <ChevronDown size={14} className={`text-text-muted transition ${menuOpen ? 'rotate-180' : ''}`} />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-64 animate-fade-in rounded-xl border border-line bg-panel p-2 shadow-glow" role="menu">
                    <div className="border-b border-line px-3 py-2.5">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="truncate text-xs text-text-muted">{user.email}</p>
                      <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-lavender">
                        {user.subscription.plan === 'premium' ? 'Premium member' : 'Free plan'}
                      </p>
                    </div>
                    <Link to="/dashboard" className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-white/5 hover:text-white" role="menuitem">
                      <LayoutDashboard size={15} /> Dashboard
                    </Link>
                    <Link to="/owner" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-white/5 hover:text-white" role="menuitem">
                      <Store size={15} /> Business dashboard
                    </Link>
                    <Link to="/requests" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-white/5 hover:text-white" role="menuitem">
                      <Search size={15} /> Request board
                    </Link>
                    {user.role && (
                      <Link to="/admin" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-lavender hover:bg-white/5" role="menuitem">
                        <ShieldCheck size={15} /> Admin console
                      </Link>
                    )}
                    <button onClick={handleLogout} className="mt-1 flex w-full items-center gap-2.5 rounded-lg border-t border-line px-3 py-2.5 text-left text-sm text-text-muted hover:bg-white/5 hover:text-white" role="menuitem">
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost px-3.5 py-2 text-sm">Sign In</Link>
              <Link to="/register" className="btn-primary px-4 py-2.5 text-sm">Get Started</Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-text-main lg:hidden"
          onClick={() => {
            if (!mobileOpen) mobileScrollY.current = window.scrollY;
            setMobileOpen((v) => !v);
          }}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-fade-in border-t border-line bg-panel/98 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden max-h-[75dvh] overflow-y-auto overscroll-contain">
          <nav className="grid gap-1" aria-label="Mobile navigation">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `rounded-xl px-3.5 py-3 text-[15px] font-medium ${isActive ? 'bg-accent/15 text-lavender' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink to="/requests" className={({ isActive }) => `rounded-xl px-3.5 py-3 text-[15px] font-medium ${isActive ? 'bg-accent/15 text-lavender' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}>
              Request board
            </NavLink>
          </nav>
          <div className="mt-4 grid gap-2 border-t border-line pt-4">
            {user ? (
              <>
                <NotificationBell inline className="mb-2" />
                <Link to="/dashboard" className="btn-secondary w-full py-3">My dashboard</Link>
                <Link to="/owner" className="btn-secondary w-full py-3">Business dashboard</Link>
                {user.role && <Link to="/admin" className="btn-secondary w-full py-3">Admin console</Link>}
                <button onClick={handleLogout} className="btn-ghost w-full py-3">Sign out</button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" className="btn-secondary py-3">Sign In</Link>
                <Link to="/register" className="btn-primary py-3">Get Started</Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}