'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { api, errorText } from '@/lib/api';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await api('POST', '/auth/login', { email: email.trim(), password }); router.replace('/'); }
    catch (e) { setError(errorText(e)); setBusy(false); }
  }

  return (
    <main className="login">
      <h1>TRAVELREIM</h1>
      <p>Catat biaya perjalanan dinas, foto kwitansinya, lalu cetak jadi satu PDF.</p>
      <form className="form" onSubmit={login}>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button></div>
      </form>
    </main>
  );
}
