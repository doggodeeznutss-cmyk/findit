import { Link } from 'react-router-dom';

export default function PricingPage() {
  return (
    <div className="container-x py-10">
      <h1 className="text-3xl font-bold mb-2">FindIt Premium</h1>
      <p className="text-text-muted mb-6">Unlimited searches, advanced filters, and priority support.</p>
      <div className="card p-6 max-w-md">
        <h2 className="text-xl font-semibold mb-1">Monthly plan</h2>
        <p className="text-3xl font-bold mb-4">R49.99<span className="text-sm font-normal text-text-muted">/month</span></p>
        <ul className="space-y-2 text-sm text-text-muted mb-6">
          <li>Unlimited searches</li>
          <li>Advanced filters and radius search</li>
          <li>Verified business badge</li>
          <li>Priority support</li>
        </ul>
        <a href="https://whop.com/starbytedigital/findit-6f/" className="btn-primary w-full text-center block" target="_blank" rel="noopener noreferrer">
          Subscribe with Whop
        </a>
        <p className="mt-3 text-xs text-text-muted text-center">Secure payment via Whop. Cancel anytime.</p>
      </div>
      <div className="mt-8">
        <Link to="/" className="link">Back to home</Link>
      </div>
    </div>
  );
}
