// Koordinate se ne spremaju u bazu (prilike ima samo tekstualne stupce mjesto i adresa),
// nego se izračunaju iz adrese kad se karta prikazuje.
export type Koordinate = {
  lat: number;
  lng: number;
};

const mockLokacije: Record<string, Koordinate> = {
  "unska 3 zagreb": { lat: 45.8003, lng: 15.9708 },
  "ilica 1 zagreb": { lat: 45.8131, lng: 15.9775 },
};

export async function geocodeAddress(
  address: string,
): Promise<Koordinate | null> {
  // Simulacija kašnjenja geokodiranja.
  await new Promise((resolve) => setTimeout(resolve, 400));

  const normaliziranaAdresa = address
    .trim()
    .toLocaleLowerCase("hr-HR")
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ");

  return mockLokacije[normaliziranaAdresa] ?? null;
}
