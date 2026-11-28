import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { Alert, StatusBadge, pkr } from '../components';

// Owner compares the quotes (repair) or offers (trade-in) that shops sent on one request.
export default function RequestQuotes() {
  const { id } = useParams();
  const [request, setRequest] = useState(null);
  const [quotes, setQuotes] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getRequest(id), api.listQuotes(id)])
      .then(([r, q]) => { setRequest(r.request); setQuotes(q.quotes); })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <section><Alert>{error}</Alert><Link to="/requests">Back to My Requests</Link></section>;
  if (!request || !quotes) return <p className="muted">Loading…</p>;
  const word = request.request_type === 'trade_in' ? 'offer' : 'quote';

  return (
    <section>
      <Link to="/requests" className="small">← My Requests</Link>
      <div className="row-between">
        <h1>{word === 'offer' ? 'Offers' : 'Quotes'} for {request.brand_model}</h1>
        <StatusBadge status={request.status} />
      </div>
      <p className="muted">{word === 'offer' ? 'Highest offer first' : 'Cheapest first'}. Prices are set by each shop.</p>
      {quotes.length === 0 && <div className="empty"><p>No {word}s yet. Shops you sent this request to will reply here.</p></div>}
      <div className="list">
        {(word === 'offer' ? [...quotes].reverse() : quotes).map((q) => (
          <article key={q.quote_id} className="card">
            <div className="row-between">
              <h3><Link to={`/shops/${q.shop_id}`}>{q.shop_name}</Link></h3>
              <strong>{pkr(q.price)}</strong>
            </div>
            <p className="muted small">
              {q.address}{q.turnaround_days != null ? ` · ready in ${q.turnaround_days} day${q.turnaround_days === 1 ? '' : 's'}` : ''} · sent {new Date(q.created_at).toLocaleDateString()}
            </p>
            {q.note && <p className="desc">{q.note}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}