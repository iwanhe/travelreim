'use client';
import { FormEvent, useState } from 'react';
import { api, errorText, TravelType, Trip } from '@/lib/api';
import { dateOnly, formatAmount, parseAmount, toAmountInput, today } from '@/lib/format';
import { Sheet } from './Sheet';

export function TripForm({ trip, last, onClose, onSaved }: { trip?: Trip; last?: Trip; onClose: () => void; onSaved: (trip: Trip) => void }) {
  const [destination, setDestination] = useState(trip?.destination ?? '');
  const [purpose, setPurpose] = useState(trip?.purpose ?? '');
  const [startDate, setStartDate] = useState(trip ? dateOnly(trip.startDate) : today());
  const [endDate, setEndDate] = useState(trip ? dateOnly(trip.endDate) : today());
  const [origin, setOrigin] = useState((trip ?? last)?.origin ?? '');
  // A new trip starts with the caps of the previous one.
  const [mealCap, setMealCap] = useState(toAmountInput((trip ?? last)?.mealCap ?? ''));
  const [laundryCap, setLaundryCap] = useState(toAmountInput((trip ?? last)?.laundryCap ?? ''));
  const [startTime, setStartTime] = useState(trip?.startTime ?? '');
  const [endTime, setEndTime] = useState(trip?.endTime ?? '');
  const [travelType, setTravelType] = useState<TravelType | null>(trip?.travelType ?? null);
  const [requestNo, setRequestNo] = useState(trip?.requestNo ?? '');
  const [notice, setNotice] = useState(trip?.notice ?? '');
  const [notes, setNotes] = useState(trip?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { destination: destination.trim(), purpose: purpose.trim(), startDate, endDate, origin, startTime, endTime, travelType, requestNo, notice, notes, mealCap: parseAmount(mealCap), laundryCap: parseAmount(laundryCap) };
      onSaved(await (trip ? api<Trip>('PATCH', `/travels/${trip.id}`, body) : api<Trip>('POST', '/travels', body)));
    } catch (e) { setError(errorText(e)); setBusy(false); }
  }

  return (
    <Sheet title={trip ? 'Ubah perjalanan' : 'Perjalanan baru'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <label>Berangkat dari<input value={origin} onChange={e => setOrigin(e.target.value)} maxLength={200} placeholder="Kudus" /></label>
        <label>Tujuan<input value={destination} onChange={e => setDestination(e.target.value)} required minLength={2} maxLength={200} placeholder="Semarang" autoFocus /></label>
        <label>Keperluan<input value={purpose} onChange={e => setPurpose(e.target.value)} required minLength={3} placeholder="Kunjungan kerja" /></label>
        <div className="pair">
          <label>Berangkat<input type="date" value={startDate} required onChange={e => { setStartDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} /></label>
          <label>Jam berangkat<input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} /></label>
          <label>Pulang<input type="date" value={endDate} min={startDate} required onChange={e => setEndDate(e.target.value)} /></label>
          <label>Jam pulang<input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} /></label>
        </div>
        <fieldset className="segments">
          <legend>Travel type</legend>
          {([['WITHOUT_BREAKFAST', 'Tanpa breakfast'], ['WITH_BREAKFAST', 'Dengan breakfast']] as const).map(([key, text]) => (
            <label key={key}><input type="radio" name="travelType" checked={travelType === key} onChange={() => setTravelType(key)} />{text}</label>
          ))}
        </fieldset>
        <div className="pair">
          <label>Plafon makan per hari<input inputMode="numeric" value={mealCap} onChange={e => setMealCap(formatAmount(e.target.value))} placeholder="Tanpa batas" autoComplete="off" /></label>
          <label>Plafon laundry per hari<input inputMode="numeric" value={laundryCap} onChange={e => setLaundryCap(formatAmount(e.target.value))} placeholder="Tanpa batas" autoComplete="off" /></label>
        </div>
        <label>No. request ProInt (opsional)<input value={requestNo} onChange={e => setRequestNo(e.target.value)} maxLength={200} autoComplete="off" /></label>
        <label>Catatan di atas formulir (opsional)<textarea rows={2} value={notice} onChange={e => setNotice(e.target.value)} maxLength={300} /></label>
        <label>Keterangan lain-lain (opsional)<textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} placeholder="Bukti struk/e-receipt terlampir." /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan perjalanan'}</button></div>
      </form>
    </Sheet>
  );
}
