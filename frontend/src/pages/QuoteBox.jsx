import { useEffect, useState } from 'react';
import { api } from '../api';
import { Alert, Field, pkr } from '../components';

const EMPTY = { price: '', turnaround_days: '', note: '' };

// Shown on each incoming request: the shop sends, edits or withdraws its quote (repair) or offer (trade-in).
export default function QuoteBox({ request }) {
  const word = request.request_type === 'trade_in' ? 'offer' : 'quote';
  const [quote, setQuote] = useState(undefined); // undefined = loading, null = none yet
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listQuotes(request.request_id).then((d) => setQuote(d.quotes[0] || null)).catch((e) => setMessage(e.message));
  }, [request.request_id]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const startEdit = () => {
    setForm({ price: String(Number(quote.price)), turnaround_days: quote.turnaround_days ?? '', note: quote.note || '' });
    setEditing(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      const body = { ...form, request_id: request.request_id };
      const { quote: saved } = quote ? await api.updateQuote(quote.quote_id, body) : await api.createQuote(body);
      setQuote(saved); setEditing(false);
    } catch (err) { setErrors(err.fields || {}); setMessage(err.message); }
    setBusy(false);
  };

  const withdraw = async () => {
    if (!window.confirm(`Withdraw your ${word}? The owner will no longer see it.`)) return;
    try { setQuote((await api.withdrawQuote(quote.quote_id)).quote); } catch (err) { setMessage(err.message); }
  };

  if (quote === undefined) return <p className="muted small">Loading your {word}…</p>;

  if (quote && !editing) {
    const open = quote.status === 'pending' && request.status === 'open';
    return (
      <div className="quote-box">
        <p><strong>Your {word}: {pkr(quote.price)}</strong>{quote.turnaround_days != null ? ` · ${quote.turnaround_days} day${quote.turnaround_days === 1 ? '' : 's'}` : ''} · <span className="muted">{quote.status}</span></p>
        {quote.note && <p className="muted small">{quote.note}</p>}
        <Alert>{message}</Alert>
        {open && (
          <div className="actions">
            <button type="button" className="btn ghost small" onClick={startEdit}>Edit</button>
            <button type="button" className="btn danger small" onClick={withdraw}>Withdraw</button>
          </div>
        )}
      </div>
    );
  }

  if (!quote && request.status !== 'open') return null;

  return (
    <form className="quote-box" onSubmit={save} noValidate>
      <Alert>{message}</Alert>
      <div className="grid-2">
        <Field label="Price (PKR)" error={errors.price}>
          <input type="number" min="1" value={form.price} onChange={set('price')} placeholder="e.g. 4500" />
        </Field>
        <Field label="Turnaround (days)" error={errors.turnaround_days} hint="Optional">
          <input type="number" min="0" max="60" value={form.turnaround_days} onChange={set('turnaround_days')} placeholder="e.g. 3" />
        </Field>
      </div>
      <Field label="Note" error={errors.note} hint="Optional, e.g. parts included">
        <input value={form.note} onChange={set('note')} maxLength={500} />
      </Field>
      <div className="actions">
        <button className="btn small" disabled={busy}>{busy ? 'Saving…' : quote ? 'Save changes' : `Send ${word}`}</button>
        {editing && <button type="button" className="btn ghost small" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    </form>
  );
}