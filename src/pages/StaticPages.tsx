import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, Compass, FileText, Flag, Mail, MapPin, MessageCircleQuestion, Search, ShieldCheck, Sparkles, Users,
} from 'lucide-react';
import { Logo, SectionHeading } from '../components/ui';

export function AboutPage() {
  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="absolute left-1/2 top-[-20rem] -z-10 h-[34rem] w-[56rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="container-x relative pb-16 pt-16 text-center sm:pb-20 sm:pt-24">
          <p className="eyebrow mb-4 justify-center"><Compass size={13} /> About FindIt</p>
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl lg:text-6xl">
            Local discovery, built for <span className="text-gradient">South Africa.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
            FindIt connects residents with the businesses, services, products and opportunities around them. Whatever you're looking for, FindIt.
          </p>
          <p className="mt-7 inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/[0.06] px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-mint"><span className="h-1.5 w-1.5 rounded-full bg-mint" /> Started in Benoni, Gauteng</p>
        </div>
      </section>

      <section className="section-pad">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div>
            <p className="eyebrow mb-3">Why we exist</p>
            <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">Everything local should be easier to find.</h2>
            <div className="mt-5 space-y-4 text-sm leading-relaxed text-text-muted sm:text-[15px]">
              <p>Finding a reliable plumber, a maths tutor, a computer shop or a weekend market should not take ten tabs, three group chats and a guess. Local knowledge is scattered. FindIt brings it together.</p>
              <p>We started with Benoni and the East Rand: Boksburg, Brakpan, Kempton Park and Springs. The platform is built to grow to Johannesburg, Pretoria, other South African cities and eventually beyond.</p>
              <p>Search works the way people speak. Type “Where can I repair my phone?” and FindIt works out the category, the service and the area. You get clear results, useful filters and profiles you can act on.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { Icon: Search, title: 'Natural-language search', text: 'Ask a full question. We read the intent, category and location behind it.' },
              { Icon: MapPin, title: 'Location at the centre', text: 'Search a city, a suburb, or within a radius around you. No permission required to browse.' },
              { Icon: ShieldCheck, title: 'Clear information', text: 'Verified badges mean something. Example listings are always marked as examples.' },
              { Icon: Users, title: 'Community powered', text: 'Can’t find it? Post a request and let local people and businesses help.' },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="card p-5">
                <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-lavender"><Icon size={18} /></span>
                <h3 className="text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-panel/40 py-16">
        <div className="container-x">
          <SectionHeading center eyebrow="How it works" title="Three steps from question to local answer." />
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { n: '01', title: 'Tell us what you need', text: 'Use the search bar, pick a location and ask in normal language. Or browse a category if you prefer.' },
              { n: '02', title: 'Compare local options', text: 'See profiles, services, hours, locations and reviews. Filter, sort and switch to the map when it helps.' },
              { n: '03', title: 'Connect and get going', text: 'Call, email, visit the website or get directions. Save favourites for later or ask the community if you are stuck.' },
            ].map((step) => (
              <div key={step.n} className="relative rounded-2xl border border-white/[0.07] bg-card p-6">
                <span className="font-mono text-4xl font-bold text-accent/30">{step.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-muted">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad">
        <div className="container-x grid gap-6 lg:grid-cols-2">
          <div className="card overflow-hidden p-7 sm:p-9">
            <span className="mb-5 inline-grid h-11 w-11 place-items-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300"><BadgeCheck size={21} /></span>
            <p className="eyebrow mb-2 text-amber-300">Our honesty rule</p>
            <h2 className="text-2xl font-bold text-white">Real information, clearly marked.</h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-text-muted">
              <p>We never want you to mistake demo content for a real business. Every example listing on FindIt carries an “Example listing” badge. Its reviews are marked “Example review”, its rating is an “Example rating”, and contact buttons are disabled.</p>
              <p>Businesses may be submitted by their owners, or compiled from publicly available business information and shown as “Unclaimed listing” until the owner takes them over. New listings are reviewed by an administrator before they go live. A “Verified” badge appears only after ownership or details are checked.</p>
              <p>If you see something wrong, use the Report Listing button on any profile. Moderators review every report.</p>
            </div>
          </div>
          <div className="card overflow-hidden p-7 sm:p-9">
            <span className="mb-5 inline-grid h-11 w-11 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint"><Building2 size={21} /></span>
            <p className="eyebrow mb-2">For business owners</p>
            <h2 className="text-2xl font-bold text-white">Built for local businesses, not buried under ads.</h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-text-muted">
              <p>Add your business for free. Your listing enters a review queue, and after approval you get a dashboard for contact details, photos, hours and services.</p>
              <p>You can respond to customer reviews, track profile views and contact clicks, and request ownership of a listing that belongs to you. Business tools are kept separate from personal FindIt Premium plans.</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2"><Link to="/owner/new" className="btn-mint">List your business <ArrowRight size={15} /></Link><Link to="/pricing" className="btn-secondary">See user plans</Link></div>
          </div>
        </div>
      </section>

      <section id="faq" className="border-t border-white/[0.06] bg-panel/40 py-16">
        <div className="container-x mx-auto max-w-3xl">
          <SectionHeading center eyebrow="Questions" title="Frequently asked" />
          <div className="space-y-3">
            {[
              { q: 'Is FindIt free to use?', a: 'Yes. The Free plan includes 10 searches per day, category browsing, business profiles and up to 5 saved favourites. FindIt Premium adds unlimited searches, advanced filters, unlimited favourites and search history for R49.99 per month or R399 per year.' },
              { q: 'Why do some listings say “Example listing”?', a: 'Those are clearly marked demonstration entries used to show how FindIt works. They are not real businesses and their details, photos, ratings and reviews are illustrative. Real listings come from business owners, or are compiled from publicly available business information and approved before they appear.' },
              { q: 'How do I get my business on FindIt?', a: 'Create a free account, open the business dashboard and submit your listing. An administrator reviews it before it becomes public. If an unclaimed listing for your business already exists, use Claim this listing on its profile to take it over.' },
              { q: 'Do I have to share my location?', a: 'No. You can choose a city or suburb from the list. The “Use my location” button is optional and only runs when you tap it.' },
              { q: 'How do reviews work?', a: 'Any signed-in user can leave one review per business, with a 1–5 star rating and written feedback. Business owners can respond publicly. Reviews can be reported for moderation, and example listings cannot receive new reviews.' },
            ].map((item) => (
              <details key={item.q} className="card group p-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-text-main [&::-webkit-details-marker]:hidden">{item.q}<span className="text-lg leading-none text-text-muted transition group-open:rotate-45">+</span></summary>
                <p className="border-t border-line px-5 py-4 text-sm leading-relaxed text-text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function ContactPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
      <div className="container-x py-16 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="eyebrow mb-3 justify-center">Contact</p>
          <h1 className="text-4xl font-bold text-white sm:text-5xl">Talk to the FindIt team.</h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-text-muted sm:text-base">Questions about your account, a listing, a review or a payment? Send us a message and we will get back to you.</p>
        </div>
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-3">
          <div className="card p-6">
            <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-lavender"><Mail size={18} /></span>
            <h2 className="text-base font-semibold text-white">Email us</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">For support, listing questions, privacy requests or payment help.</p>
            <a href="mailto:hello@findit.example" className="link mt-4 inline-block text-sm font-semibold">hello@findit.example</a>
          </div>
          <div className="card p-6">
            <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint"><MapPin size={18} /></span>
            <h2 className="text-base font-semibold text-white">Where we are</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">Benoni, Gauteng, South Africa. We serve the East Rand first and grow city by city.</p>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-text-muted">Support hours: Mon–Fri · 08:00–17:00 SAST</p>
          </div>
          <div className="card p-6">
            <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-lavender/30 bg-lavender/10 text-lavender"><MessageCircleQuestion size={18} /></span>
            <h2 className="text-base font-semibold text-white">Looking for something?</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">The fastest way to get local help is the public request board.</p>
            <Link to="/requests/new" className="link mt-4 inline-block text-sm font-semibold">Post a request →</Link>
          </div>
        </div>
        <div className="card mx-auto mt-6 flex max-w-4xl flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3"><Flag size={18} className="mt-0.5 shrink-0 text-red-300" /><div><h2 className="text-sm font-semibold text-white">Report a listing or review</h2><p className="mt-1 text-xs leading-relaxed text-text-muted">Use the Report Listing button on the profile itself. Reports go straight to the moderation queue with the right context.</p></div></div>
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-[11px] leading-relaxed text-text-muted/80">hello@findit.example is a placeholder contact address during setup. Replace it with your live support address before launch. The page has no contact form, so no message is stored here.</p>
      </div>
    </div>
  );
}

type LegalKind = 'privacy' | 'terms' | 'cookies';

const LEGAL: Record<LegalKind, { eyebrow: string; title: string; intro: string; sections: { heading: string; paragraphs: string[] }[] }> = {
  privacy: {
    eyebrow: 'Legal',
    title: 'Privacy Policy',
    intro: 'This policy explains what FindIt collects, why we collect it, how we protect it and the choices you have. It is written for South Africa’s Protection of Personal Information Act (POPIA).',
    sections: [
      { heading: '1. Who we are', paragraphs: ['FindIt is a local discovery platform based in Benoni, Gauteng, South Africa. For privacy questions, contact hello@findit.example. This policy applies to the FindIt website and services.'] },
      { heading: '2. Information we collect', paragraphs: ['Account information: your name, email address, hashed password, optional phone number, city and suburb. We never store your password in plain text.', 'Search and usage information: your search text, selected location, result count, time of search and daily search count. For signed-in users this forms your search history. For visitors, we use a one-way hash of your IP address to enforce the daily search limit.', 'Content you submit: business listings, logos, photos, reviews, owner responses, community requests and replies, reports and ownership claims.', 'Payment information: when you upgrade, Whop processes your payment. We receive a payment reference, amount, billing cycle, status and confirmation data. We never receive or store your full card details.', 'Technical information: session records, IP address and browser user-agent for security and rate limiting, and local browser storage for your chosen city and search preferences.'] },
      { heading: '3. Why we use it', paragraphs: ['To provide search, accounts, favourites, listings, reviews and the request board; to enforce free-plan limits and prevent abuse; to activate and manage Premium after Whop confirms payment; to moderate content and respond to reports; to show business owners anonymous engagement counts; and to meet legal obligations.'] },
      { heading: '4. Sharing', paragraphs: ['Public content, such as approved listings, reviews, owner responses and request-board posts, is visible to everyone. Business owners see aggregate statistics and the reviews on their listings. Whop receives the information needed to process your payment. We do not sell personal information. We may disclose information if the law requires it or to protect the rights and safety of users.'] },
      { heading: '5. Retention and security', paragraphs: ['We keep account and content data while your account is active and as needed for legal or moderation purposes. Passwords are hashed with scrypt. Sessions use HTTP-only cookies. Access to administrative tools is restricted by role. You can delete your account from the dashboard; this removes your account, favourites, reviews, requests, responses and search history. Some records, such as reports or payment references, may be kept where needed to resolve disputes or meet legal duties.'] },
      { heading: '6. Your rights', paragraphs: ['Under POPIA you may ask what personal information we hold about you, request correction or deletion, object to processing, and complain to the Information Regulator. Use the account settings to edit or delete your data, or email hello@findit.example.'] },
      { heading: '7. Cookies and local storage', paragraphs: ['We use an essential session cookie to keep you signed in, and local browser storage for your city and optional search preferences. See our Cookie Policy for details.'] },
      { heading: '8. Changes', paragraphs: ['We may update this policy as FindIt grows. Material changes will be made clear on the site, and the effective date below will change.'] },
    ],
  },
  terms: {
    eyebrow: 'Legal',
    title: 'Terms of Service',
    intro: 'These terms govern your use of FindIt. By creating an account or using the platform, you agree to them. If you do not agree, do not use FindIt.',
    sections: [
      { heading: '1. The service', paragraphs: ['FindIt helps people discover local businesses, services, products and opportunities. Listings are supplied by business owners or marked as demonstration examples. FindIt is a discovery platform, not a party to any transaction between you and a business.'] },
      { heading: '2. Accounts', paragraphs: ['You must give accurate information and keep your password secure. You are responsible for activity under your account. Tell us promptly if you believe your account is compromised. You may delete your account from the dashboard.'] },
      { heading: '3. Free and Premium plans', paragraphs: ['The Free plan includes 10 genuine searches per day, reset at midnight South African Standard Time, and up to 5 saved favourites. FindIt Premium currently costs R49.99 per month or R399 per year. Premium activates only after Whop confirms payment to our server. Premium is a one-time payment for the chosen period and does not renew automatically. If you cancel, access continues until the end of the paid period and then ends. Manual grants by administrators are for support or testing and create no payment obligation.'] },
      { heading: '4. Listings and reviews', paragraphs: ['Business owners are responsible for the accuracy of their listings, including contact details, hours, services and photos. You may not submit false, misleading or unlawful content, or impersonate another business. Reviews must reflect genuine experiences. One review per user per business is allowed. Business owners may respond publicly. Example listings are demonstrations and cannot receive new reviews.'] },
      { heading: '5. Community requests', paragraphs: ['Request-board posts and replies must be lawful, relevant and free of spam, hate speech, personal information of others, or misleading claims. Requests are public. Do not post urgent safety or medical emergencies there.'] },
      { heading: '6. Acceptable use', paragraphs: ['Do not attempt to bypass search limits, scrape the service, probe or disrupt our systems, access another user’s account, upload malware, or use FindIt for fraud or harassment. We may suspend accounts, hide content or remove listings that break these terms.'] },
      { heading: '7. Ownership claims', paragraphs: ['If you claim an unowned listing, you confirm that you are authorised to act for that business. We may ask for reasonable proof. If a claim is approved for an example listing, example content is removed and the listing must be reviewed again after you add real details.'] },
      { heading: '8. Third-party services', paragraphs: ['Whop processes payments under its own terms. Maps use OpenStreetMap data. Links to business websites and social media are provided for convenience; we do not control those sites.'] },
      { heading: '9. Disclaimers and liability', paragraphs: ['FindIt is provided “as is”. We work to keep information accurate and available but cannot guarantee that listings, hours, prices or reviews are complete or correct. To the extent allowed by law, FindIt is not liable for indirect or consequential loss arising from use of the platform or dealings with a listed business. Nothing in these terms limits rights that cannot be limited under South African law.'] },
      { heading: '10. Governing law', paragraphs: ['These terms are governed by the laws of the Republic of South Africa.'] },
    ],
  },
  cookies: {
    eyebrow: 'Legal',
    title: 'Cookie Policy',
    intro: 'FindIt uses only the cookies and browser storage needed to run the service. We do not use third-party advertising or tracking cookies at launch.',
    sections: [
      { heading: 'Essential cookies', paragraphs: ['findit_session: an HTTP-only, SameSite=Lax cookie that keeps you signed in. It contains a random session token, not your password. It expires after 30 days or when you sign out.'] },
      { heading: 'Browser storage', paragraphs: ['findit_city: remembers the city you selected for search. findit_search_prefs: stores optional Premium search preferences such as default radius and sort order. These stay on your device and are not sent to us except as part of a search request you make.'] },
      { heading: 'Third-party content', paragraphs: ['Maps load tiles and attribution from Esri. Demo listing photos load from Unsplash. When those images or tiles load, your browser makes a request to that provider, which receives standard technical data such as your IP address. Whop receives your data only when you continue to its checkout page.'] },
      { heading: 'Managing cookies', paragraphs: ['You can clear or block cookies and browser storage in your browser settings. If you block the essential session cookie, you will not be able to sign in or use account features.'] },
    ],
  },
};

export function LegalPage({ kind }: { kind: LegalKind }) {
  const doc = LEGAL[kind];
  const other = kind === 'privacy' ? '/terms' : '/privacy';
  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="container-x py-14 sm:py-18">
          <p className="eyebrow mb-3"><FileText size={13} /> {doc.eyebrow}</p>
          <h1 className="text-4xl font-bold text-white sm:text-5xl">{doc.title}</h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-text-muted sm:text-base">{doc.intro}</p>
          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted/70">Last updated · 25 December 2026</p>
        </div>
      </section>
      <div className="container-x grid gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_260px]">
        <article className="card p-6 sm:p-9">
          <div className="space-y-8">
            {doc.sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-lg font-bold text-white sm:text-xl">{section.heading}</h2>
                <div className="mt-3 space-y-3">
                  {section.paragraphs.map((paragraph, i) => <p key={i} className="text-sm leading-7 text-text-muted">{paragraph}</p>)}
                </div>
              </section>
            ))}
          </div>
          <div className="mt-9 border-t border-line pt-5 text-xs text-text-muted">Questions about this document? Email <a href="mailto:hello@findit.example" className="link">hello@findit.example</a>.</div>
        </article>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">Legal documents</p>
            <nav className="mt-3 grid gap-1.5 text-sm">
              <Link to="/privacy" className={kind === 'privacy' ? 'rounded-lg bg-accent/15 px-3 py-2 font-medium text-lavender' : 'rounded-lg px-3 py-2 text-text-muted hover:bg-white/5 hover:text-white'}>Privacy Policy</Link>
              <Link to="/terms" className={kind === 'terms' ? 'rounded-lg bg-accent/15 px-3 py-2 font-medium text-lavender' : 'rounded-lg px-3 py-2 text-text-muted hover:bg-white/5 hover:text-white'}>Terms of Service</Link>
              <Link to="/cookies" className={kind === 'cookies' ? 'rounded-lg bg-accent/15 px-3 py-2 font-medium text-lavender' : 'rounded-lg px-3 py-2 text-text-muted hover:bg-white/5 hover:text-white'}>Cookie Policy</Link>
            </nav>
          </div>
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4 text-xs leading-relaxed text-amber-100/80">
            Template notice: this document is a practical starting point for FindIt. Have a South African attorney review it before you launch commercially.
          </div>
          <Link to={other} className="btn-secondary w-full">Read the other policy</Link>
        </aside>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
      <div className="container-x flex min-h-[62vh] flex-col items-center justify-center py-16 text-center">
        <Logo />
        <p className="mt-8 font-mono text-[11px] font-bold uppercase tracking-[0.24em] text-mint">ERROR_CODE // 404</p>
        <h1 className="mt-4 text-5xl font-bold tracking-tight text-white sm:text-7xl">Lost in the network.</h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-text-muted sm:text-base">This page does not exist. But there is plenty to discover around you.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <Link to="/" className="btn-primary btn-lg">Back to home</Link>
          <Link to="/explore" className="btn-secondary btn-lg">Explore local <Sparkles size={15} /></Link>
        </div>
      </div>
    </div>
  );
}
