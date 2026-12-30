import { useState } from 'react';
import { login } from '../api';

export function Login({ mode, onDone, message }: { mode: string; onDone: () => void; message?: string }) {
  const [u, setU] = useState(() => localStorage.getItem('qid.kullanici') ?? '');
  const [p, setP] = useState('');
  const [err, setErr] = useState(message);
  const [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(undefined);
          try {
            await login(u.trim(), p);
            localStorage.setItem('qid.kullanici', u.trim());
            onDone();
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Qlik İfade Denetimi</h2>
        <p className="muted">Active Directory kullanıcı adınız ve şifrenizle giriş yapın.</p>
        <label>
          Kullanıcı
          <input value={u} onChange={(e) => setU(e.target.value)} placeholder="SIRKET\kullanici ya da kullanici" autoFocus={!u} autoComplete="username" />
        </label>
        <label>
          Şifre
          <input type="password" value={p} onChange={(e) => setP(e.target.value)} autoFocus={!!u} autoComplete="current-password" />
        </label>
        {err && <div className="login-err">{err}</div>}
        <button className="primary" disabled={busy || !u || !p}>
          {busy ? 'Doğrulanıyor…' : 'Giriş'}
        </button>
        {mode === 'mock' && <p className="small muted">Deneme modu: AD yerine yapılandırmadaki örnek kullanıcılar (şifre "deneme").</p>}
      </form>
    </div>
  );
}
