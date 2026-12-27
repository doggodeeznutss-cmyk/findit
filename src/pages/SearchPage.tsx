import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

export default function SearchPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!q.trim()) return;
    setLoading(true); setError('');
    try {
      const res = await api<any>('/api/search', { method: 'POST', body: { q, location: 'all' } });
      setResults(res);
    } catch (err: any) {
      setError(err?.message || 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-x py-8">
      <h1 className="text-2xl font-bold mb-4">Search FindIt</h1>
      <form onSubmit={run} className="flex gap-2 mb-6">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What are you looking for?" className="input flex-1" />
        <button type="submit" className="btn-primary" disabled={loading}>{loading ? 'Searching...' : 'Search'}</button>
      </form>
      {error && <p className="text-red-400 mb-4">{error}</p>}
      {results && (
        <div className="space-y-3">
          <p className="text-sm text-text-muted">{results.total ?? results.results?.length ?? 0} results</p>
          {(results.results || []).map((b: any) => (
            <div key={b.id} className="card p-4">
              <h3 className="font-semibold">{b.name}</h3>
              <p className="text-sm text-text-muted">{b.category} · {b.location}</p>
              {b.description && <p className="text-sm mt-1">{b.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
