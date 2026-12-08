'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';

export function AdminLoginForm() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      window.location.reload();
    } else {
      const data = await res.json();
      setError(data.error || 'Contraseña incorrecta');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-obsidian-950 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-gold-500/30 bg-obsidian-900 p-6 shadow-2xl"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gold-500/15 text-gold-400">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-center font-serif text-xl font-bold text-white">
          Acceso Administrador
        </h1>
        <p className="mt-1 text-center text-xs text-zinc-400">
          Ingresá tu clave de administrador
        </p>

        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Contraseña"
          className="mt-5 w-full rounded-xl border border-white/10 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
        />

        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-4 w-full rounded-xl bg-gold-500 py-3 text-xs font-bold text-obsidian-950 transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? 'Verificando...' : 'Ingresar'}
        </button>
      </form>
    </div>
  );
}

