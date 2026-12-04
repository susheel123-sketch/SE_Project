import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Alert, Field } from '../components';

const OUTCOME_LABELS = {
  refurbish_resell: 'Refurbish & resell',
  harvest_parts: 'Harvest parts',
  recycle: 'Recycle',
};

function JobCard({ job, isOwner, onUpdated }) {
  const [checks, setChecks] = useState({
    data_erased: false,
    accounts_removed: false,
    locks_removed: false,
  });
  const [outcome, setOutcome] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const allChecked = checks.data_erased && checks.accounts_removed && checks.locks_removed;

  const submitHandover = async (e) => {
    e.preventDefault();
    if (!allChecked) {
      setError('Please tick all data-erase checklist items before confirming handover.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { job: updated } = await api.confirmHandover(job.job_id, checks);
      onUpdated({ ...job, ...updated });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitOutcome = async (e) => {
    e.preventDefault();
    if (!outcome) {
      setError('Please select an outcome before closing the job.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { job: updated } = await api.recordJobOutcome(job.job_id, outcome);
      onUpdated({ ...job, ...updated });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel" style={{ marginBottom: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>
            Job #{job.job_id} — {job.brand_model} ({job.device_type})
          </h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {isOwner ? `Shop: ${job.shop_name}` : `Owner: ${job.owner_name}`} · Type:{' '}
            {job.request_type === 'trade_in' ? 'Trade-in' : 'Repair'}
          </p>
        </div>
        <span className="role-tag">{job.status}</span>
      </div>

      <Alert>{error}</Alert>

      {job.status === 'closed' ? (
        <p style={{ marginTop: '0.75rem' }}>
          <strong>Handover complete & job closed.</strong> Outcome recorded:{' '}
          <strong>{OUTCOME_LABELS[job.outcome] || job.outcome}</strong>
        </p>
      ) : isOwner ? (
        job.erase_checklist_done ? (
          <p className="muted" style={{ marginTop: '0.75rem' }}>
            Data-erase checklist confirmed. Waiting for {job.shop_name} to record the device outcome and close the job.
          </p>
        ) : (
          <form onSubmit={submitHandover} style={{ marginTop: '0.75rem' }}>
            <p>
              <strong>Data-Erase Handover Checklist</strong> (all items required before handover):
            </p>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
              <input
                type="checkbox"
                checked={checks.data_erased}
                onChange={(e) => setChecks({ ...checks, data_erased: e.target.checked })}
              />
              All personal data, photos, and files have been erased
            </label>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
              <input
                type="checkbox"
                checked={checks.accounts_removed}
                onChange={(e) => setChecks({ ...checks, accounts_removed: e.target.checked })}
              />
              All accounts (Google, Apple ID, Samsung, etc.) have been signed out and removed
            </label>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
              <input
                type="checkbox"
                checked={checks.locks_removed}
                onChange={(e) => setChecks({ ...checks, locks_removed: e.target.checked })}
              />
              Screen lock, PIN, and activation locks have been disabled
            </label>
            <button className="btn" disabled={busy || !allChecked}>
              {busy ? 'Confirming…' : 'Confirm Handover'}
            </button>
          </form>
        )
      ) : !job.erase_checklist_done ? (
        <p className="muted" style={{ marginTop: '0.75rem' }}>
          Waiting for the owner to complete the data-erase handover checklist before you can record the outcome.
        </p>
      ) : (
        <form onSubmit={submitOutcome} style={{ marginTop: '0.75rem' }}>
          <p className="muted">Owner has confirmed the data-erase checklist. Record the outcome to close this job:</p>
          <Field label="Device outcome">
            <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="">Choose outcome…</option>
              <option value="refurbish_resell">Refurbish &amp; resell</option>
              <option value="harvest_parts">Harvest parts</option>
              <option value="recycle">Recycle</option>
            </select>
          </Field>
          <button className="btn" disabled={busy || !outcome}>
            {busy ? 'Closing job…' : 'Record Outcome & Close Job'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function Jobs() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api
      .getJobs()
      .then((data) => {
        setJobs(data.jobs || []);
        setLoading(false);
      })
      .catch((err) => {
        setMessage(err.message);
        setLoading(false);
      });
  }, []);

  const handleUpdated = (updatedJob) => {
    setJobs((prev) => prev.map((j) => (j.job_id === updatedJob.job_id ? { ...j, ...updatedJob } : j)));
  };

  if (loading) return <p className="muted">Loading jobs…</p>;

  return (
    <div>
      <h1>My Jobs &amp; Handover</h1>
      <p className="muted">
        {user.role === 'owner'
          ? 'Complete the data-erase checklist to confirm safe device handover.'
          : 'Record the device outcome once the owner confirms handover to close the job.'}
      </p>
      <Alert>{message}</Alert>
      {jobs.length === 0 ? (
        <div className="panel">
          <p className="muted">No active or closed jobs yet.</p>
        </div>
      ) : (
        jobs.map((job) => (
          <JobCard
            key={job.job_id}
            job={job}
            isOwner={user.role === 'owner'}
            onUpdated={handleUpdated}
          />
        ))
      )}
    </div>
  );
}
