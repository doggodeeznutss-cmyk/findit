import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, Briefcase, Heart, HelpCircle, Mail, Shield, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AppContext';

function PageShell({ title, eyebrow, children }: { title: string; eyebrow?: string; children: React.ReactNode }) {
  return (
    <div className="container-x py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="text-3xl font-bold text-white sm:text-[34px]">{title}</h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-text-muted">{children}</div>
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <PageShell title="About FindIt" eyebrow="About">
      <p>FindIt is a local business directory built for South Africa. We help people discover businesses in their own towns and suburbs — from hairdressers and mechanics to plumbers, bakeries and tutors — and we help business owners reach the customers who live nearby.</p>
      <p>We believe local business information should be accurate, easy to find and free to use. Every listing on FindIt is reviewed by our team before it appears in search, and unverified listings stay hidden until the real owner claims them.</p>
      <p>FindIt is built and operated in South Africa. We are independent, we do not sell user data, and we do not take a cut of transactions between customers and businesses.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { title: 'Verified listings', body: 'Every public listing is reviewed before going live.', Icon: ShieldCheck },
          { title: 'Owner control', body: 'Business owners edit their own details and photos.', Icon: Briefcase },
          { title: 'No fake data', body: 'We only publish real businesses with public sources.', Icon: Heart },
        ].map(({ title, body, Icon }) => (
          <div key={title} className="card p-4">
            <Icon size={18} className="text-lavender" />
            <p className="mt-2 font-semibold text-white">{title}</p>
            <p className="mt-1 text-xs">{body}</p>
          </div>
        ))}
      </div>
    </PageShell>
  );
}

export function ContactPage() {
  return (
    <PageShell title="Contact us" eyebrow="Contact">
      <p>Need help with your listing, account or a report? Reach us and we will get back to you.</p>
      <div className="card p-5">
        <div className="flex items-center gap-3"><Mail size={18} className="text-lavender" /><div><p className="font-semibold text-white">Email</p><p className="text-xs">support@findit.co.za</p></div></div>
      </div>
      <p className="text-xs">For safety concerns or abuse reports, please include the listing name and a short description of the issue.</p>
    </PageShell>
  );
}

export function PrivacyPage() {
  return (
    <PageShell title="Privacy policy" eyebrow="Privacy">
      <p>We collect the minimum information needed to run the directory: account details, saved businesses and listing statistics. We do not sell personal data. Listings and reviews are public by design.</p>
      <p>Business owners are responsible for the accuracy of their own listings. We review listings before publication but cannot guarantee every detail.</p>
      <p>You can request deletion of your account and personal data at any time by contacting us.</p>
    </PageShell>
  );
}

export function TermsPage() {
  return (
    <PageShell title="Terms of service" eyebrow="Terms">
      <p>By using FindIt you agree to use the directory fairly: do not scrape, spam or misrepresent businesses. Listings must be accurate and must not infringe on others' rights.</p>
      <p>Business owners are responsible for the content they submit, including photos, services and pricing. FindIt reserves the right to remove listings that violate these terms.</p>
      <p>FindIt Premium is a personal subscription billed monthly. You can cancel at any time; access continues until the end of the paid period.</p>
    </PageShell>
  );
}

export function FAQPage() {
  const items = [
    { q: 'Is FindIt free to use?', a: 'Yes. Searching and browsing the directory is free. Business owners can list their business for free during launch.' },
    { q: 'How do I list my business?', a: 'Create a free account, open your business dashboard and submit your listing. An administrator reviews it before it goes live.' },
    { q: 'What is FindIt Premium?', a: 'A personal subscription for users who want ad-free browsing, priority support and early access to new features. It is separate from business plans.' },
    { q: 'How long does review take?', a: 'Most listings are reviewed within one to three business days.' },
    { q: 'Can I edit my listing after it is live?', a: 'Yes. Edits are reviewed again before the changes go public.' },
    { q: 'How do I claim an unverified listing?', a: 'Open the listing and use the claim option. You will need to provide evidence of ownership.' },
  ];
  return (
    <PageShell title="Frequently asked questions" eyebrow="Help">
      <div className="space-y-3">
        {items.map((item) => (
          <details key={item.q} className="card group p-4">
            <summary className="cursor-pointer list-none text-sm font-semibold text-white">{item.q}</summary>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </PageShell>
  );
}

export function NotFoundPage() {
  return (
    <div className="container-x py-20 text-center">
      <p className="font-mono text-6xl font-bold text-lavender/40">404</p>
      <h1 className="mt-3 text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-text-muted">The page you are looking for does not exist or has moved.</p>
      <Link to="/" className="btn-primary mt-6"><ArrowLeft size={14} /> Back to home</Link>
    </div>
  );
}

export function AdminGatePage() {
  const { user } = useAuth();
  if (user?.role === 'admin' || user?.role === 'super_admin') return null;
  return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-lg p-8 text-center">
        <Shield size={28} className="mx-auto text-lavender" />
        <h1 className="mt-3 text-2xl font-bold text-white">Admin access required</h1>
        <p className="mt-2 text-sm text-text-muted">This area is restricted to FindIt administrators.</p>
        <Link to="/" className="btn-primary mt-6">Back to home</Link>
      </div>
    </div>
  );
}
