// Prekidač "Koristi mock podatke". Pamti se u localStorage, a zadano je uključen.
// Uključen: MSW presreće zahtjeve za prilike (rad s mock podacima, kao dosad).
// Isključen: MSW se ne pokreće i svi zahtjevi idu na pravi backend.
// Mock postoji samo u razvojnom načinu (npm run dev); u produkciji se uvijek koristi API.

const KLJUC = "artconnect.koristiMock";

export function koristiMock(): boolean {
  if (!import.meta.env.DEV) return false;
  return localStorage.getItem(KLJUC) !== "false";
}

// MSW se pokreće pri učitavanju aplikacije, pa se promjena primjenjuje ponovnim učitavanjem.
export function postaviKoristiMock(ukljuceno: boolean): void {
  localStorage.setItem(KLJUC, String(ukljuceno));
  window.location.reload();
}
