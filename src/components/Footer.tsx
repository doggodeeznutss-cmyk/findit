import { Link } from 'react-router-dom';
import { Facebook, Instagram, Linkedin, Mail, MapPin, Twitter } from 'lucide-react';
import { Logo } from './ui';

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-white/[0.06] bg-panel/60">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
      <div className="container-x grid gap-10 py-14 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Link to="/" className="inline-block" aria-label="FindIt home"><Logo /></Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-text-muted">
            A smarter way to discover what's around you. Local businesses, services, products and opportunities, all in one place.
          </p>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-lavender">Whatever you're looking for, FindIt.</p>
          <div className="mt-5 flex items-center gap-2">
            {[
              { label: 'Facebook', href: 'https://www.facebook.com', Icon: Facebook },
              { label: 'Instagram', href: 'https://www.instagram.com', Icon: Instagram },
              { label: 'X', href: 'https://x.com', Icon: Twitter },
              { label: 'LinkedIn', href: 'https://www.linkedin.com', Icon: Linkedin },
            ].map(({ label, href, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noreferrer noopener" aria-label={`FindIt on ${label} (opens in a new tab)`} className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white/[0.03] text-text-muted transition hover:border-accent/50 hover:text-white">
                <Icon size={15} />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-4 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-text-main">Discover</h3>
          <ul className="space-y-2.5 text-sm text-text-muted">
            <li><Link className="transition hover:text-white" to="/explore">Explore</Link></li>
            <li><Link className="transition hover:text-white" to="/categories">Categories</Link></li>
            <li><Link className="transition hover:text-white" to="/businesses">Businesses</Link></li>
            <li><Link className="transition hover:text-white" to="/requests">Request board</Link></li>
            <li><Link className="transition hover:text-white" to="/pricing">Pricing</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-text-main">For business</h3>
          <ul className="space-y-2.5 text-sm text-text-muted">
            <li><Link className="transition hover:text-white" to="/owner/new">List your business</Link></li>
            <li><Link className="transition hover:text-white" to="/owner">Owner dashboard</Link></li>
            <li><Link className="transition hover:text-white" to="/about">About FindIt</Link></li>
            <li><Link className="transition hover:text-white" to="/contact">Contact us</Link></li>
            <li><Link className="transition hover:text-white" to="/about#faq">How it works</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-text-main">Get in touch</h3>
          <ul className="space-y-3 text-sm text-text-muted">
            <li className="flex items-start gap-2.5"><MapPin size={15} className="mt-0.5 shrink-0 text-mint" /> Benoni, Gauteng, South Africa</li>
            <li className="flex items-start gap-2.5"><Mail size={15} className="mt-0.5 shrink-0 text-mint" /><a className="transition hover:text-white" href="mailto:hello@findit.example">hello@findit.example</a></li>
            <li className="font-mono text-[11px] leading-relaxed text-text-muted">Support hours<br />Mon–Fri · 08:00–17:00 SAST</li>
          </ul>
          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-text-muted">
            <li><Link className="transition hover:text-white" to="/privacy">Privacy Policy</Link></li>
            <li><Link className="transition hover:text-white" to="/terms">Terms of Service</Link></li>
            <li><Link className="transition hover:text-white" to="/cookies">Cookie Policy</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.06]">
        <div className="container-x flex flex-col items-start justify-between gap-3 py-5 text-xs text-text-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} FindIt. All rights reserved.</p>
          <p className="text-right font-mono text-[10px] uppercase tracking-[0.16em]">Built in Benoni · For South Africa<br /><span className="normal-case tracking-normal text-text-muted/70">Town list from GeoNames (CC BY 4.0) and OpenDB · Business data from public sources</span></p>
        </div>
      </div>
    </footer>
  );
}