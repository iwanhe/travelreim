'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api, errorText, Profile } from '@/lib/api';
import { Sheet } from './Sheet';

const fields: [keyof Profile, string][] = [
  ['name', 'Nama karyawan'], ['employeeNo', 'NIK'], ['position', 'Jabatan'], ['department', 'Departemen / unit'], ['costCenter', 'Cost center'], ['approverName', 'Nama atasan yang menyetujui'],
];

export function ProfileForm({ onClose }: { onClose: () => void }) {
  const [profile, setProfile] = useState<Profile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api<Profile>('GET', '/profile').then(setProfile, e => setError(errorText(e))); }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await api('PATCH', '/profile', profile); onClose(); } catch (e) { setError(errorText(e)); setBusy(false); }
  }

  return (
    <Sheet title="Data karyawan" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="muted">Dipakai untuk mengisi formulir LPJ secara otomatis.</p>
        {profile && fields.map(([key, label]) => (
          <label key={key}>{label}<input value={profile[key] ?? ''} required={key === 'name'} maxLength={200} onChange={e => setProfile({ ...profile, [key]: e.target.value })} /></label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        {profile && <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan data'}</button></div>}
      </form>
    </Sheet>
  );
}
