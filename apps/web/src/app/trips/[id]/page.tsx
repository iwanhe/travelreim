'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ExpenseForm } from '@/components/ExpenseForm';
import { Share } from '@/components/Share';
import { TripForm } from '@/components/TripForm';
import { api, ApiError, categories, errorText, Expense, receiptUrl, Status, statuses, Trip } from '@/lib/api';
import { dateOnly, dateRange, longDate, rupiah } from '@/lib/format';

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip>();
  const [error, setError] = useState('');
  const [editingTrip, setEditingTrip] = useState(false);
  const [editing, setEditing] = useState<Expense | 'new'>();
  const [perPage, setPerPage] = useState(4);

  const load = useCallback(async () => {
    setTrip(await api<Trip>('GET', `/travels/${id}`));
    setError('');
  }, [id]);
  const report = (e: unknown) => { if (!(e instanceof ApiError && e.status === 401)) setError(errorText(e)); };
  useEffect(() => { load().catch(report); }, [load]);

  async function setStatus(status: Status) {
    try { setTrip(await api<Trip>('PATCH', `/travels/${id}`, { status })); setError(''); } catch (e) { report(e); }
  }
  async function removeTrip() {
    if (!window.confirm('Hapus perjalanan ini beserta semua biaya dan foto kwitansinya? Tindakan ini tidak bisa dibatalkan.')) return;
    try { await api('DELETE', `/travels/${id}`); router.replace('/'); } catch (e) { report(e); }
  }

  const expenses = trip?.expenses ?? [];
  const receipts = expenses.reduce((n, e) => n + e.receipts.length, 0);
  const missing = expenses.filter(e => !e.receipts.length).length;
  const days = [...new Set(expenses.map(e => dateOnly(e.expenseDate)))];
  const budgets = trip?.claim.categories.filter(c => c.limit !== null && c.spent > 0) ?? [];
  const pages = 1 + Math.ceil(receipts / perPage);

  return (
    <main className="page">
      <header className="bar"><Link className="quiet" href="/">Semua perjalanan</Link>{trip && <button className="quiet" onClick={() => setEditingTrip(true)}>Ubah</button>}</header>
      {error && <p className="error" role="alert">{error}</p>}
      {!trip && !error && <p className="muted" role="status">Memuat perjalanan…</p>}
      {trip && <div className="trip">
        <section className="summary">
          <h1>{trip.destination}</h1>
          <p className="muted">{trip.purpose}, {dateRange(trip.startDate, trip.endDate)}</p>
          <p className="total figure" data-testid="total">{rupiah(trip.claim.total)}</p>
          {trip.claim.spent > trip.claim.total && <p className="over">Pengeluaran {rupiah(trip.claim.spent)}, {rupiah(trip.claim.spent - trip.claim.total)} di atas plafon</p>}
          <Share claim={trip.claim} />
          {budgets.map(c => <p key={c.category} className="budget">Plafon {categories[c.category].toLowerCase()} {rupiah(c.limit!)}, {c.spent > c.limit! ? 'sudah habis' : `sisa ${rupiah(c.limit! - c.spent)}`}</p>)}
          <fieldset className="segments">
            <legend>Status</legend>
            {(Object.keys(statuses) as Status[]).map(s => <label key={s}><input type="radio" name="status" checked={trip.status === s} onChange={() => setStatus(s)} />{statuses[s]}</label>)}
          </fieldset>
        </section>

        <section className="expenses" aria-label="Biaya">
          {missing > 0 && <p className="notice">{missing} biaya belum punya foto kwitansi.</p>}
          {expenses.length === 0 && <p className="empty">Belum ada biaya. Tambahkan yang pertama, foto kwitansinya bisa langsung diambil.</p>}
          {days.map(day => <section key={day}>
            <h2>{longDate(day)}</h2>
            <ul className="entries">{expenses.filter(e => dateOnly(e.expenseDate) === day).map(e => (
              <li key={e.id}><button onClick={() => setEditing(e)} data-category={e.category}>
                <span className="thumb">{e.receipts[0] ? <img src={receiptUrl(e.receipts[0].id, true)} alt="" loading="lazy" /> : <span>Tanpa foto</span>}{e.receipts.length > 1 && <b>{e.receipts.length}</b>}</span>
                <span className="entry-text"><span>{e.description}</span><small className="muted">{categories[e.category]}{e.merchant && `, ${e.merchant}`}</small></span>
                <span className="figure">{rupiah(Number(e.amount))}</span>
              </button></li>))}
            </ul>
          </section>)}

          {expenses.length > 0 && <section className="print">
            <h2>Formulir LPJ</h2>
            <fieldset className="segments">
              <legend>Kwitansi per halaman</legend>
              {[2, 4, 6].map(n => <label key={n}><input type="radio" name="perPage" checked={perPage === n} onChange={() => setPerPage(n)} />{n}</label>)}
            </fieldset>
            <a className="button" href={`/api/travels/${trip.id}/pdf?perPage=${perPage}`} target="_blank" rel="noreferrer">Buka PDF, {pages} halaman A4</a>
            <a className="button" href={`/api/travels/${trip.id}/xlsx`}>Unduh Excel</a>
          </section>}
          <button className="danger" onClick={removeTrip}>Hapus perjalanan</button>
        </section>
        <div className="dock"><button className="primary" onClick={() => setEditing('new')}>Tambah biaya</button></div>
      </div>}
      {trip && editingTrip && <TripForm trip={trip} onClose={() => setEditingTrip(false)} onSaved={saved => { setTrip(saved); setEditingTrip(false); }} />}
      {trip && editing && <ExpenseForm trip={trip} expense={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} onChanged={load} />}
    </main>
  );
}
