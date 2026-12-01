import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Alert, Field, StatusBadge, pkr } from '../components';

// Owner compares quotes (repair) or offers (trade-in) and accepts one, booking a drop-off slot.
export default function RequestQuotes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [quotes, setQuotes] = useState(null);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(null); // quote_id being accepted
  const [slot, setSlot] = useState('');
  const [slotError, setSlotError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.getRequest(id), api.listQuotes(id)])
      .then(([r, q]) => { setRequest(r.request); setQuotes(q.quotes); })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <section><Alert>{error}</Alert><Link to="/requests">Back to My Requests</Link></section>;
  if (!request || !quotes) return <p className="muted">Loading…</p>;
  const word = request.request_type === 'trade_in' ? 'offer' : 'quote';
  const canAccept = request.status === 'open';

  const accept = async (e) => {
    e.preventDefault();
    setBusy(true); setSlotError('');
    try {
      await api.acceptQuote(picking, slot);
      navigate('/requests', { state: { notice: `${word === 'offer' ? 'Offer' : 'Quote'} accepted. Your slot is booked.` } });
    } catch (err) {
      setSlotError(err.fields?.slot_time || err.message);
      setBusy(false);
    }
  };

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
            {q.status === 'accepted' && <p><strong>Accepted</strong></p>}
            {canAccept && q.status === 'pending' && picking !== q.quote_id && (
              <button type="button" className="btn small" onClick={() => { setPicking(q.quote_id); setSlot(''); setSlotError(''); }}>
                Accept and pick a slot
              </button>
            )}
            {picking === q.quote_id && (
              <form onSubmit={accept} noValidate>
                <Field label="Drop-off date and time" error={slotError} hint="Must be in the future">
                  <input type="datetime-local" value={slot} onChange={(e) => setSlot(e.target.value)} />
                </Field>
                <div className="actions">
                  <button className="btn small" disabled={busy || !slot}>{busy ? 'Booking…' : 'Confirm and book'}</button>
                  <button type="button" className="btn ghost small" onClick={() => setPicking(null)}>Cancel</button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}