'use client';
import { useMemo, useState } from 'react';

type Category = 'MEAL' | 'TRANSPORT' | 'LAUNDRY';
type Expense = { id: number; category: Category; date: string; description: string; amount: number; files: File[] };
const rupiah = (n: number) => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);

export default function Home() {
  const [destination,setDestination] = useState('Semarang');
  const [purpose,setPurpose] = useState('Kunjungan kerja');
  const [category,setCategory] = useState<Category>('MEAL');
  const [date,setDate] = useState(new Date().toISOString().slice(0,10));
  const [description,setDescription] = useState('');
  const [amount,setAmount] = useState('');
  const [expenses,setExpenses] = useState<Expense[]>([]);
  const total = useMemo(()=>expenses.reduce((s,e)=>s+e.amount,0),[expenses]);
  function addExpense() {
    if (!description.trim() || Number(amount)<=0) return alert('Isi deskripsi dan nominal yang valid.');
    setExpenses(old=>[...old,{id:Date.now(),category,date,description,amount:Number(amount),files:[]}]);
    setDescription(''); setAmount('');
  }
  function attach(id:number, files:FileList|null) {
    if (!files) return;
    setExpenses(old=>old.map(e=>e.id===id?{...e,files:[...e.files,...Array.from(files)]}:e));
  }
  return <main className="container">
    <header className="top"><div><div className="eyebrow">TRAVEL EXPENSE MANAGEMENT</div><h1>TRAVELREIM</h1><p>Kelola perjalanan dinas dan reimbursement dalam satu tempat.</p></div><span className="pill">MVP Preview</span></header>
    <section className="panel"><h2>Informasi perjalanan</h2><div className="formgrid">
      <label>Tujuan perjalanan<input value={destination} onChange={e=>setDestination(e.target.value)}/></label>
      <label>Keperluan<input value={purpose} onChange={e=>setPurpose(e.target.value)}/></label>
    </div></section>
    <section className="panel"><h2>Tambah pengeluaran</h2><div className="formgrid">
      <label>Kategori<select value={category} onChange={e=>setCategory(e.target.value as Category)}><option value="MEAL">Makan</option><option value="TRANSPORT">Transportasi</option><option value="LAUNDRY">Laundry</option></select></label>
      <label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label className="wide">Deskripsi<input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Contoh: makan siang dengan tim"/></label>
      <label>Nominal (Rp)<input inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="125000"/></label>
    </div><button onClick={addExpense}>+ Tambah pengeluaran</button></section>
    <section className="panel"><div className="sectionhead"><h2>Daftar pengeluaran</h2><strong>{rupiah(total)}</strong></div>
      {expenses.length===0?<p className="muted">Belum ada transaksi. Tambahkan pengeluaran di atas.</p>:<div className="tablewrap"><table><thead><tr><th>Kategori</th><th>Tanggal</th><th>Deskripsi</th><th>Nominal</th><th>Bukti (preview)</th></tr></thead><tbody>{expenses.map(e=><tr key={e.id}><td>{e.category}</td><td>{e.date}</td><td>{e.description}</td><td>{rupiah(e.amount)}</td><td><label className="upload">Tambah file<input type="file" accept="image/*" multiple onChange={ev=>attach(e.id,ev.target.files)}/></label><small>{e.files.length} file</small></td></tr>)}</tbody></table></div>}
    </section>
    <section className="panel summary"><h2>Ringkasan kategori</h2>{(['MEAL','TRANSPORT','LAUNDRY'] as Category[]).map(c=><div className="sumrow" key={c}><span>{c==='MEAL'?'Makan':c==='TRANSPORT'?'Transportasi':'Laundry'}</span><b>{rupiah(expenses.filter(e=>e.category===c).reduce((s,e)=>s+e.amount,0))}</b></div>)}<hr/><div className="sumrow grand"><span>Total reimbursement</span><b>{rupiah(total)}</b></div><p className="muted">UI prototype: integrasikan ke REST API untuk penyimpanan, upload permanen, approval, dan PDF final.</p></section>
    <footer>TRAVELREIM · Internal reimbursement tool</footer>
  </main>;
}
