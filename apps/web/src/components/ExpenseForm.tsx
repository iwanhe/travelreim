'use client';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { api, categories, Category, errorText, Expense, quantities, Receipt, receiptUrl, shrinkPhoto, Trip } from '@/lib/api';
import { dateOnly, formatAmount, parseAmount, toAmountInput, today } from '@/lib/format';
import { Sheet } from './Sheet';

// Naming the types makes iPhones convert HEIC photos to JPEG.
const ACCEPT = 'image/jpeg,image/png,image/webp';
type Photo = { file: File; url: string };

export function ExpenseForm({ trip, expense, onClose, onChanged }: { trip: Trip; expense?: Expense; onClose: () => void; onChanged: () => Promise<void> }) {
  const start = dateOnly(trip.startDate), end = dateOnly(trip.endDate), now = today();
  const [category, setCategory] = useState<Category>(expense?.category ?? 'MEAL');
  const [amount, setAmount] = useState(expense ? toAmountInput(expense.amount) : '');
  const [quantity, setQuantity] = useState(expense?.quantity ? toAmountInput(expense.quantity) : '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [merchant, setMerchant] = useState(expense?.merchant ?? '');
  const [expenseDate, setExpenseDate] = useState(expense ? dateOnly(expense.expenseDate) : now < start ? start : now > end ? end : now);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>(expense?.receipts ?? []);
  const [viewing, setViewing] = useState<Receipt>();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  // Set once the expense exists, so that a retry after a failed upload does not create it twice.
  const savedId = useRef(expense?.id);

  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const added = Array.from(event.target.files ?? []).map(file => ({ file, url: URL.createObjectURL(file) }));
    event.target.value = '';
    urls.current.push(...added.map(p => p.url));
    setPhotos(old => [...old, ...added]);
    setDirty(true);
  }

  function close() {
    if (progress || (dirty && !window.confirm('Tutup tanpa menyimpan?'))) return;
    onClose();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(''); setProgress('Menyimpan…');
    let left = photos;
    try {
      const body = { category, quantity: (quantities[category] && parseAmount(quantity)) || null, amount: parseAmount(amount), description: description.trim(), merchant: merchant.trim(), expenseDate };
      if (savedId.current) await api('PATCH', `/expenses/${savedId.current}`, body);
      else savedId.current = (await api<Expense>('POST', `/travels/${trip.id}/expenses`, body)).id;
      for (const photo of photos) {
        setProgress(`Mengunggah foto ${photos.indexOf(photo) + 1} dari ${photos.length}…`);
        const form = new FormData();
        const blob = await shrinkPhoto(photo.file);
        form.append('files', blob, photo.file.name);
        const added = await api<Receipt[]>('POST', `/expenses/${savedId.current}/receipts`, form);
        left = left.filter(p => p !== photo);
        setPhotos(left);
        setReceipts(old => [...old, ...added]);
      }
      await onChanged();
      onClose();
    } catch (e) {
      setError(savedId.current && left.length ? `Biaya sudah tersimpan, tetapi ${left.length} foto belum terunggah. ${errorText(e)}` : errorText(e));
      setProgress('');
      if (savedId.current) await onChanged().catch(() => {});
    }
  }

  async function removeReceipt(receipt: Receipt) {
    if (!window.confirm('Hapus foto kwitansi ini?')) return;
    try {
      await api('DELETE', `/receipts/${receipt.id}`);
      setReceipts(old => old.filter(r => r.id !== receipt.id));
      setViewing(undefined);
      await onChanged();
    } catch (e) { setViewing(undefined); setError(errorText(e)); }
  }

  async function removeExpense() {
    if (!window.confirm('Hapus biaya ini beserta foto kwitansinya?')) return;
    setProgress('Menghapus…');
    try { await api('DELETE', `/expenses/${savedId.current}`); await onChanged(); onClose(); }
    catch (e) { setError(errorText(e)); setProgress(''); }
  }

  return (
    <Sheet title={expense ? 'Ubah biaya' : 'Tambah biaya'} onClose={close}>
      <form className="form" onSubmit={save} onChange={() => setDirty(true)}>
        <fieldset className="choices">
          <legend>Kategori</legend>
          {(Object.keys(categories) as Category[]).map(key => (
            <label key={key} data-category={key}><input type="radio" name="category" checked={category === key} onChange={() => setCategory(key)} />{categories[key]}</label>
          ))}
        </fieldset>
        <label>Nominal
          <span className="amount-field"><span aria-hidden>Rp</span>
            <input inputMode="decimal" value={amount} onChange={e => setAmount(formatAmount(e.target.value))} required pattern=".*[1-9].*" title="Isi nominal lebih dari 0" placeholder="125.000" autoComplete="off" autoFocus={!expense} />
          </span>
        </label>
        {quantities[category] && <label>{quantities[category]}<input inputMode="decimal" value={quantity} onChange={e => setQuantity(formatAmount(e.target.value))} required={category === 'HOTEL'} pattern=".*[1-9].*" title="Isi angka lebih dari 0" autoComplete="off" /></label>}
        <label>Keterangan<input value={description} onChange={e => setDescription(e.target.value)} required pattern=".*\S.*" title="Isi keterangan" placeholder="Makan siang" /></label>
        <div className="pair">
          <label>Tanggal<input type="date" value={expenseDate} onChange={e => setExpenseDate(e.target.value)} required /></label>
          <label>Tempat (opsional)<input value={merchant} onChange={e => setMerchant(e.target.value)} placeholder="Nama toko" /></label>
        </div>
        <section className="photos" aria-label="Foto kwitansi">
          <h3>Foto kwitansi</h3>
          {(receipts.length > 0 || photos.length > 0) && <ul>
            {receipts.map((r, i) => <li key={r.id}><button type="button" onClick={() => setViewing(r)} aria-label={`Lihat kwitansi ${i + 1}`}><img src={receiptUrl(r.id, true)} alt="" /></button></li>)}
            {photos.map((p, i) => <li key={p.url} className="pending"><img src={p.url} alt={`Foto baru ${i + 1}`} /><button type="button" className="remove" disabled={!!progress} onClick={() => setPhotos(old => old.filter(x => x !== p))}>Buang</button></li>)}
          </ul>}
          <div className="photo-buttons">
            <label className="button">Ambil foto<input type="file" accept={ACCEPT} capture="environment" onChange={addPhotos} disabled={!!progress} /></label>
            <label className="button">Pilih dari galeri<input type="file" accept={ACCEPT} multiple onChange={addPhotos} disabled={!!progress} /></label>
          </div>
        </section>
        {expense && <button type="button" className="danger" disabled={!!progress} onClick={removeExpense}>Hapus biaya</button>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="primary" disabled={!!progress}>{progress || 'Simpan biaya'}</button>
        </div>
      </form>
      {viewing && <Sheet title="Kwitansi" onClose={() => setViewing(undefined)}>
        <div className="viewer"><img src={receiptUrl(viewing.id)} alt="Foto kwitansi" /></div>
        <div className="form-actions viewer-actions"><button type="button" className="danger" onClick={() => removeReceipt(viewing)}>Hapus foto</button></div>
      </Sheet>}
    </Sheet>
  );
}
