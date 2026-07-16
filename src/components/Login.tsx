
import React, { useState, useEffect } from 'react';
import { Lock, Phone, AlertCircle, User as UserIcon } from 'lucide-react';

interface LoginProps {
  onLogin: (token: string, user: any) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [telephone, setTelephone] = useState('');
  const [password, setPassword] = useState('');
  const [nom, setNom] = useState(''); // Only for setup
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const res = await fetch('/api/auth/check-admin');
        const data = await res.json();
        setNeedsSetup(!data.hasAdmin);
      } catch (err) {
        console.error("Impossible de vérifier l'existence de l'admin");
      } finally {
        setChecking(false);
      }
    };
    checkAdmin();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (needsSetup) {
      if (!nom || !telephone || !password) {
        setError('Veuillez remplir tous les champs');
        return;
      }
    } else {
      if (!telephone || !password) {
        setError('Veuillez remplir tous les champs');
        return;
      }
    }
    
    try {
      setLoading(true);
      const url = needsSetup ? '/api/auth/setup-admin' : '/api/auth/login';
      const body = needsSetup 
        ? JSON.stringify({ nom, telephone, password })
        : JSON.stringify({ telephone, password });
        
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        setError(data.error || 'Erreur lors de l\'opération');
      } else {
        onLogin(data.token, data.user);
      }
    } catch (err) {
      setError('Erreur de communication avec le serveur');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#141414] shadow-[4px_4px_0px_#f97316]">
        <div className="p-6 border-b border-[#141414] bg-[#141414] text-white">
          <h1 className="text-xl font-bold uppercase tracking-wider flex items-center gap-2">
            <Lock className="w-5 h-5 text-orange-500" />
            {needsSetup ? 'Configuration Initiale' : 'Connexion au Système'}
          </h1>
          <p className="text-xs text-zinc-400 mt-2 font-mono">
            {needsSetup ? 'Création du compte Administrateur' : 'Accès sécurisé réservé au personnel'}
          </p>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 text-red-700 p-3 text-xs font-bold border border-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}
          
          {needsSetup && (
            <div>
              <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">
                Nom Complet
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Votre nom"
                  className="w-full pl-9 pr-3 py-2 border border-[#141414] bg-white text-sm font-bold outline-none focus:ring-1 focus:ring-orange-500"
                  value={nom}
                  onChange={e => setNom(e.target.value)}
                />
              </div>
            </div>
          )}
          
          <div>
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">
              Numéro de téléphone
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="tel"
                placeholder="ex: +223 70000000 ou pseudo"
                className="w-full pl-9 pr-3 py-2 border border-[#141414] bg-white text-sm font-bold outline-none focus:ring-1 focus:ring-orange-500"
                value={telephone}
                onChange={e => setTelephone(e.target.value)}
              />
            </div>
          </div>
          
          <div>
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">
              Mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="password"
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 border border-[#141414] bg-white text-sm font-bold outline-none focus:ring-1 focus:ring-orange-500"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
          </div>
          
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 px-4 text-sm border border-[#141414] shadow-[2px_2px_0px_#141414] transition-all uppercase disabled:opacity-50"
          >
            {loading ? 'Traitement...' : (needsSetup ? 'Créer Administrateur' : 'Se Connecter')}
          </button>
        </form>
      </div>
    </div>
  );
}
