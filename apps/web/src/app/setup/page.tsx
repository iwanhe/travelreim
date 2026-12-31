'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, errorText } from '@/lib/api';

export default function Setup() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // The code may arrive in the link, after the #, which browsers never send to a server.
  useEffect(() => {
    const fromLink = window.location.hash.slice(1);
    if (!fromLink) return;
    setCode(fromLink);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await api('POST', '/auth/setup', { code: code.trim(), name: name.trim(), email: email.trim(), password });
      router.replace('/');
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? 'Kode salah, atau akun sudah pernah dibuat.' : errorText(e));
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>Buat akun</h1>
      <p>Hanya bisa dilakukan sekali. Setelah itu halaman ini tidak berlaku lagi.</p>
      <form className="form" onSubmit={create}>
        <label>Kode pembuatan akun<input value={code} onChange={e => setCode(e.target.value)} required autoComplete="off" /></label>
        <label>Nama lengkap<input value={name} onChange={e => setName(e.target.value)} required maxLength={200} autoComplete="name" /></label>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password, minimal 12 karakter<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={12} maxLength={72} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Membuat akun…' : 'Buat akun'}</button></div>
      </form>
    </main>
  );
}
