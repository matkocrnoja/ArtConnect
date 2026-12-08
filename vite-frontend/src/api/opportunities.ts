import { API_URL, req, req_priv } from "./client";
import type {
  ArtArea,
  Opportunity,
  OpportunityInput,
  OpportunityType,
} from "./types";

export class OpportunityApiError extends Error {
  status: number;
  code?: string;
  applicationCount?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    applicationCount?: number,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.applicationCount = applicationCount;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    // MSW mock vraća poruku u "message", a FastAPI (HTTPException) u "detail".
    let errorData: {
      message?: string;
      detail?: unknown;
      code?: string;
      applicationCount?: number;
    } = {};

    try {
      errorData = await response.json();
    } catch {
      // tijelo nije JSON; koristi se zadana poruka ispod
    }

    throw new OpportunityApiError(
      errorData.message ??
        (typeof errorData.detail === "string" ? errorData.detail : undefined) ??
        `Server error (${response.status}).`,
      response.status,
      errorData.code,
      errorData.applicationCount,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

// backend vraca samo putanju privitka (/media/prilike/...), pa se ispred dodaje adresa backenda (API_URL)
// inace bi preglednik putanju zavrsaval s adresom frontenda (localhost:5173) i link ne bi radil
// mock vraca blob: i /mock-files/ adrese pa se njih ne dira
function sApsolutnimUrlovima(prilika: Opportunity): Opportunity {
  //prilika kopira sva polja, a zamijene se samo datoteke s novim url-ovima
  return {
    ...prilika,
    datoteke: prilika.datoteke.map((datoteka) =>
      datoteka.url.startsWith("/media/")
        ? { ...datoteka, url: `${API_URL}${datoteka.url}` }
        : datoteka,
    ),
  };
}

// cita odgovor s jednom prilikom i odmah dodaje pune adrese
async function prilikaIzOdgovora(response: Response): Promise<Opportunity> {
  return sApsolutnimUrlovima(await handleResponse<Opportunity>(response));
}

// GET /prilike
export async function getMyOpportunities(): Promise<Opportunity[]> {
  const response = await req_priv("/prilike");
  const prilike = await handleResponse<Opportunity[]>(response);
  // lista prilika pa se adrese dodaju svakoj posebno
  return prilike.map(sApsolutnimUrlovima);
}

// GET /prilike/{id}
// req_priv salje cookie sessiona da backend prepozna organizatora, jer priliku u pripremi vidi samo on
// neprijavljeni i dalje vide javne prilike
export async function getOpportunity(id: string): Promise<Opportunity> {
  const response = await req_priv(`/prilike/${encodeURIComponent(id)}`);
  return prilikaIzOdgovora(response);
}

// GET /prilike/vrste-prilika
export async function getOpportunityTypes(): Promise<OpportunityType[]> {
  const response = await req("/prilike/vrste-prilika");
  return handleResponse<OpportunityType[]>(response);
}

// GET /podrucja
export async function getArtAreas(): Promise<ArtArea[]> {
  const response = await req("/podrucja");
  return handleResponse<ArtArea[]>(response);
}

function createFormData(
  data: OpportunityInput,
  files: File[],
  removedFileIds: string[] = [],
): FormData {
  const formData = new FormData();

  formData.append("data", JSON.stringify(data));

  files.forEach((file) => {
    formData.append("files", file);
  });

  removedFileIds.forEach((id) => {
    formData.append("removedFileIds", id);
  });

  return formData;
}

// POST /prilike/create
export async function createOpportunity(
  data: OpportunityInput,
  files: File[] = [],
): Promise<Opportunity> {
  const response = await req_priv("/prilike/create", {
    method: "POST",
    body: createFormData(data, files),
  });

  return prilikaIzOdgovora(response);
}

// PUT /prilike/update/{id}
export async function updateOpportunity(
  id: string,
  data: OpportunityInput,
  files: File[] = [],
  removedFileIds: string[] = [],
): Promise<Opportunity> {
  const response = await req_priv(`/prilike/update/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: createFormData(data, files, removedFileIds),
  });

  return prilikaIzOdgovora(response);
}

// POST /prilike/objavi/{id}: priprema -> otvoreno_za_prijave (postavlja trenutak_objave)
export async function publishOpportunity(id: string): Promise<Opportunity> {
  const response = await req_priv(`/prilike/objavi/${encodeURIComponent(id)}`, {
    method: "POST",
  });

  return prilikaIzOdgovora(response);
}

// POST /prilike/zapocni-odabir/{id}: prijave_zatvorene -> u_procesu_odabira
export async function startSelection(id: string): Promise<Opportunity> {
  const response = await req_priv(
    `/prilike/zapocni-odabir/${encodeURIComponent(id)}`,
    { method: "POST" },
  );

  return prilikaIzOdgovora(response);
}

// DELETE /prilike/update/{id} (namjerno ista putanja kao PUT)
export async function deleteOpportunity(id: string): Promise<void> {
  const response = await req_priv(`/prilike/update/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  return handleResponse<void>(response);
}