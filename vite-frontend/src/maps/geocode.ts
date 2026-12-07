// Geokodiranje adrese preko OpenStreetMap Nominatima (besplatno, bez API ključa).
// Pravila korištenja: https://operations.osmfoundation.org/policies/nominatim/
// - najviše 1 upit u sekundi  -> upiti se razmiču (cekajRed)
// - rezultati se ne traže stalno ispočetka -> rezultati se pamte (cache), a koordinate
//   se spremaju u prilike.geo_sirina / prilike.geo_duzina, pa karta ne geokodira pri prikazu
// Preglednik sam šalje Referer, kojim se aplikacija identificira.

export type Koordinate = {
  lat: number;
  lng: number;
};

// Rezultat geokodiranja: formatirana adresa (sprema se u prilike.adresa) i koordinate.
export type GeokodiranaAdresa = Koordinate & {
  adresa: string;
};

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const RAZMAK_UPITA_MS = 1100;

type NominatimRezultat = {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    road?: string;
    pedestrian?: string;
    house_number?: string;
    postcode?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
  };
};

const cache = new Map<string, GeokodiranaAdresa | null>();
let zadnjiUpit: Promise<unknown> = Promise.resolve();
let vrijemeZadnjegUpita = 0;

function normaliziraj(adresa: string): string {
  return adresa
    .trim()
    .toLocaleLowerCase("hr-HR")
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Kratka adresa ("Unska ulica 3, 10000 Zagreb"); ako dijelovi nedostaju, puni naziv iz Nominatima.
function formatirajAdresu(rezultat: NominatimRezultat): string {
  const a = rezultat.address;
  const ulica = a?.road ?? a?.pedestrian;
  // Za Zagreb Nominatim vraća službeni naziv "Grad Zagreb"; u adresi treba samo "Zagreb".
  const grad = (a?.city ?? a?.town ?? a?.village ?? a?.municipality)?.replace(
    /^Grad\s+/,
    "",
  );

  if (!ulica || !grad) return rezultat.display_name;

  const ulicaIBroj = a?.house_number ? `${ulica} ${a.house_number}` : ulica;
  const postanskiIGrad = a?.postcode ? `${a.postcode} ${grad}` : grad;

  return `${ulicaIBroj}, ${postanskiIGrad}`;
}

// Upiti idu jedan po jedan, s najmanje RAZMAK_UPITA_MS između.
function cekajRed<T>(posao: () => Promise<T>): Promise<T> {
  const rezultat = zadnjiUpit.then(async () => {
    const cekanje = vrijemeZadnjegUpita + RAZMAK_UPITA_MS - Date.now();
    if (cekanje > 0) {
      await new Promise((resolve) => setTimeout(resolve, cekanje));
    }
    vrijemeZadnjegUpita = Date.now();
    return posao();
  });

  zadnjiUpit = rezultat.catch(() => undefined);
  return rezultat;
}

// Vraća formatiranu adresu i koordinate, ili null ako adresa nije pronađena.
// Baca grešku ako geokoder nije dostupan (mreža, 5xx, prekoračen limit), kako se
// nedostupan servis ne bi prikazao kao neprepoznata adresa.
export async function geocodeAddress(
  address: string,
): Promise<GeokodiranaAdresa | null> {
  const kljuc = normaliziraj(address);
  if (!kljuc) return null;

  const spremljeno = cache.get(kljuc);
  if (spremljeno !== undefined) return spremljeno;

  const parametri = new URLSearchParams({
    q: address.trim(),
    format: "jsonv2",
    addressdetails: "1",
    limit: "1",
    "accept-language": "hr",
  });

  const odgovor = await cekajRed(() =>
    fetch(`${NOMINATIM_URL}?${parametri}`, {
      headers: { Accept: "application/json" },
    }),
  );

  if (!odgovor.ok) {
    throw new Error(`Geokoder nije dostupan (${odgovor.status}).`);
  }

  const rezultati = (await odgovor.json()) as NominatimRezultat[];
  const prvi = rezultati[0];

  const rezultat: GeokodiranaAdresa | null = prvi
    ? {
        adresa: formatirajAdresu(prvi),
        lat: Number(prvi.lat),
        lng: Number(prvi.lon),
      }
    : null;

  cache.set(kljuc, rezultat);
  if (rezultat) cache.set(normaliziraj(rezultat.adresa), rezultat);
  return rezultat;
}
