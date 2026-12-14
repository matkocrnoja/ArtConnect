import { createContext, useContext } from 'react';
import { odjavi } from '../api/auth';
import type { Korisnik, PostavkeMedia } from '../api/types';

interface VrijednostKonteksta {
  korisnik: Korisnik;
  postavkeDatoteke: PostavkeMedia | null;
  ocistiKorisnika: () => void;
  azurirajKorisnika: (promjene: Partial<Korisnik>) => void;
}

export const KorisnikContext = createContext<VrijednostKonteksta | null>(null);

function useKontekst(): VrijednostKonteksta {
  const vrijednost = useContext(KorisnikContext);
  if (!vrijednost) throw new Error('Kontekst korisnika dostupan je samo unutar ProtectedRoute');
  return vrijednost;
}

export function useKorisnik(): Korisnik {
  return useKontekst().korisnik;
}

// Za javne stranice (JavnaRuta): vraća prijavljenog korisnika ili null ako nitko nije prijavljen.
export function useMozdaKorisnik(): Korisnik | null {
  const vrijednost = useContext(KorisnikContext);
  return vrijednost ? vrijednost.korisnik : null;
}

// Vraća funkciju koja mijenja podatke prijavljenog korisnika u kontekstu (npr. ime nakon
// spremanja postavki), pa se promjena odmah vidi svugdje gdje se koristi useKorisnik().
export function useAzurirajKorisnika(): (promjene: Partial<Korisnik>) => void {
  return useKontekst().azurirajKorisnika;
}

// Limiti za upload datoteka iz postavki sustava; null ako ih backend nije uspio vratiti.
export function usePostavkeMedia(): PostavkeMedia | null {
  return useKontekst().postavkeDatoteke;
}

// Vraća funkciju koja odjavljuje korisnika na backendu i briše ga iz konteksta.
// ProtectedRoute nakon toga sam preusmjerava na početnu stranicu.
export function useOdjava(): () => Promise<void> {
  const { ocistiKorisnika } = useKontekst();
  return async () => {
    await odjavi();
    ocistiKorisnika();
  };
}
