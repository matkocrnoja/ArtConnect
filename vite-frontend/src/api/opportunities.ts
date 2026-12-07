import { req, req_priv } from "./client";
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

// GET /prilike
export async function getMyOpportunities(): Promise<Opportunity[]> {
  const response = await req_priv("/prilike");
  return handleResponse<Opportunity[]>(response);
}

// GET /prilike/{id}
export async function getOpportunity(id: string): Promise<Opportunity> {
  const response = await req(`/prilike/${encodeURIComponent(id)}`);
  return handleResponse<Opportunity>(response);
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

  return handleResponse<Opportunity>(response);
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

  return handleResponse<Opportunity>(response);
}

// POST /prilike/objavi/{id}: priprema -> otvoreno_za_prijave (postavlja trenutak_objave)
export async function publishOpportunity(id: string): Promise<Opportunity> {
  const response = await req_priv(`/prilike/objavi/${encodeURIComponent(id)}`, {
    method: "POST",
  });

  return handleResponse<Opportunity>(response);
}

// POST /prilike/zapocni-odabir/{id}: prijave_zatvorene -> u_procesu_odabira
export async function startSelection(id: string): Promise<Opportunity> {
  const response = await req_priv(
    `/prilike/zapocni-odabir/${encodeURIComponent(id)}`,
    { method: "POST" },
  );

  return handleResponse<Opportunity>(response);
}

// DELETE /prilike/update/{id} (namjerno ista putanja kao PUT)
export async function deleteOpportunity(id: string): Promise<void> {
  const response = await req_priv(`/prilike/update/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  return handleResponse<void>(response);
}
