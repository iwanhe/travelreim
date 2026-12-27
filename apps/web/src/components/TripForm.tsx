'use client';
import { FormEvent, useState } from 'react';
import { api, errorText, Trip } from '@/lib/api';
import { dateOnly, today } from '@/lib/format';
import { Sheet } from './Sheet';

export function TripForm({ trip, onClose, onSaved }: { trip?: Trip; onClose: () => void; onSaved: (trip: Trip) => void }) {
  const [destination, setDestination] = useState(trip?.destination ?? '');
  const [purpose, setPurpose] = useState(trip?.purpose ?? '');
  const [startDate, setStartDate] = useState(trip ? dateOnly(trip.startDate) : today());
  const [endDate, setEndDate] = useState(trip ? dateOnly(trip.endDate) : today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { destination: destination.trim(), purpose: purpose.trim(), startDate, endDate };
      onSaved(await (trip ? api<Trip>('PATCH', `/travels/${trip.id}`, body) : api<Trip>('POST', '/travels', body)));
    } catch (e) { setError(errorText(e)); setBusy(false); }
  }

  return (
    <Sheet title={trip ? 'Ubah perjalanan' : 'Perjalanan baru'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <label>Tujuan<input value={destination} onChange={e => setDestination(e.target.value)} required minLength={2} placeholder="Semarang" autoFocus /></label>
        <label>Keperluan<input value={purpose} onChange={e => setPurpose(e.target.value)} required minLength={3} placeholder="Kunjungan kerja" /></label>
        <div className="pair">
          <label>Berangkat<input type="date" value={startDate} required onChange={e => { setStartDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} /></label>
          <label>Pulang<input type="date" value={endDate} min={startDate} required onChange={e => setEndDate(e.target.value)} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan perjalanan'}</button></div>
      </form>
    </Sheet>
  );
}
