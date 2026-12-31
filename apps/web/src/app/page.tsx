'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ProfileForm } from '@/components/ProfileForm';
import { TripForm } from '@/components/TripForm';
import { api, ApiError, errorText, statuses, Trip } from '@/lib/api';
import { add, dateRange, rupiah } from '@/lib/format';

export default function Trips() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>();
  const [error, setError] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try { setTrips(await api<Trip[]>('GET', '/travels')); }
    catch (e) { if (!(e instanceof ApiError && e.status === 401)) setError(errorText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function logout() {
    try { await api('POST', '/auth/logout'); router.replace('/login'); } catch (e) { setError(errorText(e)); }
  }

  const unpaid = trips?.filter(t => t.status !== 'PAID') ?? [];
  return (
    <main className="page">
      <header className="bar"><span className="brand">TRAVELREIM</span><nav><button className="quiet" onClick={() => setEditingProfile(true)}>Data karyawan</button><button className="quiet" onClick={logout}>Keluar</button></nav></header>
      {error && <div className="error" role="alert">{error} <button className="quiet" onClick={load}>Coba lagi</button></div>}
      {!trips && !error && <p className="muted" role="status">Memuat perjalanan…</p>}
      {trips && <>
        <section className="headline">
          <h1>Perjalanan</h1>
          {trips.length > 0 && <p>{unpaid.length ? <>Belum dibayar <strong className="figure">{rupiah(add(unpaid.map(t => t.claim.total)))}</strong> dari {unpaid.length} perjalanan</> : 'Semua perjalanan sudah dibayar.'}</p>}
        </section>
        {trips.length === 0
          ? <p className="empty">Belum ada perjalanan. Buat satu, lalu tambahkan biaya dan foto kwitansinya.</p>
          : <ul className="trips">{trips.map(trip => (
              <li key={trip.id}><Link href={`/trips/${trip.id}`}>
                <span className="trip-name">{trip.destination}</span>
                <span className="figure trip-total">{rupiah(trip.claim.total)}</span>
                <span className="muted">{dateRange(trip.startDate, trip.endDate)}</span>
                <span className="status" data-status={trip.status}>{statuses[trip.status]}</span>
              </Link></li>))}
            </ul>}
        {trips.length > 0 && <p className="backup"><a className="quiet" href="/api/backup" download>Unduh cadangan</a> <span className="muted">Semua data dan foto dalam satu file ZIP. Simpan di Google Drive atau laptop.</span></p>}
        <div className="dock"><button className="primary" onClick={() => setAdding(true)}>Perjalanan baru</button></div>
      </>}
      {editingProfile && <ProfileForm onClose={() => setEditingProfile(false)} />}
      {adding && <TripForm last={trips?.[0]} onClose={() => setAdding(false)} onSaved={trip => router.push(`/trips/${trip.id}`)} />}
    </main>
  );
}
