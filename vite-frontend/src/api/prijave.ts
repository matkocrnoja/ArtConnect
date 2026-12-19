import { API_URL, req_priv } from "./client";
import type {
  MojaPrijava,
  PrijavaDetalji,
  PrijavaUPopisu,
  Sudjelovanje,
} from "./types";

// Ako odgovor nije u redu, baca grešku s porukom iz "detail" (backend je piše odmah za korisnika).
async function provjeriOdgovor(odgovor: Response): Promise<Response> {
  if (odgovor.ok) {
    return odgovor;
  }

  let poruka = "Radnja nije uspjela (" + odgovor.status + ").";
  try {
    const tijelo = await odgovor.json();
    if (typeof tijelo.detail === "string") {
      poruka = tijelo.detail;
    }
  } catch {
    // tijelo nije JSON, ostaje zadana poruka
  }
  throw new Error(poruka);
}

// Backend vraća samo putanje datoteka, pa se ispred dodaje adresa backenda.
function sPunimUrlovima(prijava: PrijavaDetalji): PrijavaDetalji {
  for (const datoteka of prijava.datoteke) {
    datoteka.url = API_URL + datoteka.url;
  }
  for (const djelo of prijava.djela) {
    for (const datoteka of djelo.datoteke) {
      datoteka.url = API_URL + datoteka.url;
    }
  }
  return prijava;
}

// POST /prijave (multipart: "data" je JSON, "files" su privitci)
export async function predajPrijavu(
  prilikaId: string,
  djela: string[],
  poruka: string,
  datoteke: File[],
): Promise<PrijavaDetalji> {
  const forma = new FormData();
  forma.append("data", JSON.stringify({ prilika_id: prilikaId, djela: djela, poruka: poruka }));
  for (const datoteka of datoteke) {
    forma.append("files", datoteka);
  }

  const odgovor = await provjeriOdgovor(await req_priv("/prijave", { method: "POST", body: forma }));
  return sPunimUrlovima(await odgovor.json());
}

// GET /prijave/moje
export async function getMojePrijave(): Promise<MojaPrijava[]> {
  const odgovor = await provjeriOdgovor(await req_priv("/prijave/moje"));
  return odgovor.json();
}

// GET /prijave/{id}
export async function getPrijava(id: string): Promise<PrijavaDetalji> {
  const odgovor = await provjeriOdgovor(await req_priv("/prijave/" + id));
  return sPunimUrlovima(await odgovor.json());
}

// DELETE /prijave/{id}
export async function povuciPrijavu(id: string): Promise<void> {
  await provjeriOdgovor(await req_priv("/prijave/" + id, { method: "DELETE" }));
}

// PUT /prijave/{id}/dopuna
export async function dopuniPrijavu(
  id: string,
  djela: string[],
  poruka: string,
  noveDatoteke: File[],
  uklonjeneDatoteke: string[],
): Promise<PrijavaDetalji> {
  const forma = new FormData();
  forma.append("data", JSON.stringify({ djela: djela, poruka: poruka }));
  for (const datoteka of noveDatoteke) {
    forma.append("files", datoteka);
  }
  for (const datotekaId of uklonjeneDatoteke) {
    forma.append("removedFileIds", datotekaId);
  }

  const odgovor = await provjeriOdgovor(
    await req_priv("/prijave/" + id + "/dopuna", { method: "PUT", body: forma }),
  );
  return sPunimUrlovima(await odgovor.json());
}

// GET /prijave/sudjelovanja
export async function getMojaSudjelovanja(): Promise<Sudjelovanje[]> {
  const odgovor = await provjeriOdgovor(await req_priv("/prijave/sudjelovanja"));
  return odgovor.json();
}

// PATCH /prijave/{id}/sudjelovanje
export async function urediSudjelovanje(id: string, skriveno: boolean, istaknuto: boolean): Promise<void> {
  await provjeriOdgovor(
    await req_priv("/prijave/" + id + "/sudjelovanje", {
      method: "PATCH",
      body: { skriveno: skriveno, istaknuto: istaknuto },
    }),
  );
}

// GET /prijave/prilika/{prilika_id} (organizator)
export async function getPrijaveNaPrilici(prilikaId: string): Promise<PrijavaUPopisu[]> {
  const odgovor = await provjeriOdgovor(await req_priv("/prijave/prilika/" + prilikaId));
  return odgovor.json();
}

// POST /prijave/{id}/zatrazi-dopunu (organizator)
export async function zatraziDopunu(id: string, poruka: string): Promise<PrijavaDetalji> {
  const odgovor = await provjeriOdgovor(
    await req_priv("/prijave/" + id + "/zatrazi-dopunu", { method: "POST", body: { poruka: poruka } }),
  );
  return sPunimUrlovima(await odgovor.json());
}

// PUT /prijave/{id}/odabir (organizator, dok je prilika u procesu odabira)
export async function oznaciPrijavu(id: string, pobjednik: boolean, razlogOdbijanja: string): Promise<void> {
  await provjeriOdgovor(
    await req_priv("/prijave/" + id + "/odabir", {
      method: "PUT",
      body: { pobjednik: pobjednik, razlog_odbijanja: razlogOdbijanja },
    }),
  );
}
