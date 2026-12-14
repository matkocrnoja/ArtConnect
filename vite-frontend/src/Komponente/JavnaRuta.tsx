import { useEffect, useState, type ReactNode } from 'react';
import { dohvatiKorisnika } from '../api/auth';
import { KorisnikContext } from '../context/KorisnikContext';
import type { Korisnik } from '../api/types';

// Kao ProtectedRoute, ali stranicu vide i neprijavljeni korisnici.
// Ako je korisnik prijavljen, stranica dobiva kontekst korisnika (pa rade HeaderTabs i useKorisnik),
// a ako nije, prikazuje se bez konteksta i useMozdaKorisnik() vraća null.
export default function JavnaRuta({ children }: { children: ReactNode }) {
    const [korisnik, setKorisnik] = useState<Korisnik | null | undefined>(undefined);

    useEffect(() => {
        dohvatiKorisnika().then(setKorisnik);
    }, []);

    // dok se ne zna je li korisnik prijavljen ne prikazuje se ništa
    if (korisnik === undefined) return null;

    if (korisnik === null) return <>{children}</>;

    // postavke za upload javnim stranicama ne trebaju pa se ne dohvaćaju
    // nakon odjave (ocistiKorisnika) stranica ostaje otvorena, samo kao za neprijavljenog
    const vrijednost = {
        korisnik,
        postavkeDatoteke: null,
        ocistiKorisnika: () => setKorisnik(null),
        azurirajKorisnika: (promjene: Partial<Korisnik>) => setKorisnik({ ...korisnik, ...promjene }),
    };
    return (
        <KorisnikContext.Provider value={vrijednost}>
            {children}
        </KorisnikContext.Provider>
    );
}
