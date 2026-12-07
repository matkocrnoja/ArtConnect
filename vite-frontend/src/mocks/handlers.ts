import { http, HttpResponse, delay } from "msw";
import {
  MOCK_ORGANIZATOR_ID,
  PRILIKE_S_PRIJAVOM_U_MEDJUVREMENU,
  mockOpportunities,
  mockOpportunityTypes,
} from "./data";
import type {
  Opportunity,
  OpportunityFile,
  OpportunityInput,
} from "../api/types";
import { razlogZabraneUredivanja } from "../api/pravilaPrilika";

const API_URL = import.meta.env.DEV ? "http://localhost:8000" : "/api";

function createId() {
  return crypto.randomUUID();
}

// Redak datoteke_prilike (+ izvedeni url) za prenesenu datoteku.
function novaDatoteka(prilikaId: string, file: File): OpportunityFile {
  return {
    id: createId(),
    prilika_id: prilikaId,
    naziv_datoteke: file.name,
    mime_tip: file.type,
    url: URL.createObjectURL(file),
  };
}

// Redoslijed je bitan: MSW koristi prvi handler koji odgovara, pa statične putanje
// (/prilike/vrste-prilika) moraju biti prije /prilike/:id.
export const handlers = [
  // GET /prilike
  http.get(`${API_URL}/prilike`, async () => {
    await delay(500);
    return HttpResponse.json(mockOpportunities);
  }),

  // GET /prilike/vrste-prilika (mora biti prije GET /prilike/:id)
  http.get(`${API_URL}/prilike/vrste-prilika`, async () => {
    await delay(300);
    return HttpResponse.json(mockOpportunityTypes);
  }),

  // GET /prilike/:id
  http.get(`${API_URL}/prilike/:id`, async ({ params }) => {
    await delay(300);

    const opportunity = mockOpportunities.find((item) => item.id === params.id);

    if (!opportunity) {
      return HttpResponse.json(
        { message: "Prilika nije pronađena." },
        { status: 404 },
      );
    }

    return HttpResponse.json(opportunity);
  }),

  // POST /prilike/create
  http.post(`${API_URL}/prilike/create`, async ({ request }) => {
    await delay(500);

    const formData = await request.formData();
    const rawData = formData.get("data");

    if (typeof rawData !== "string") {
      return HttpResponse.json(
        { message: "Nedostaju podaci prilike." },
        { status: 400 },
      );
    }

    let data: OpportunityInput;

    try {
      data = JSON.parse(rawData) as OpportunityInput;
    } catch {
      return HttpResponse.json(
        { message: "Neispravni podaci prilike." },
        { status: 400 },
      );
    }

    const files = formData
      .getAll("files")
      .filter((file): file is File => file instanceof File);

    const id = createId();

    // Zadane vrijednosti kao u tablici prilike (status DEFAULT 'priprema', trenutak_izrade DEFAULT now()).
    const newOpportunity: Opportunity = {
      ...data,
      id,
      organizator_id: MOCK_ORGANIZATOR_ID,
      status: "priprema",
      trenutak_izrade: new Date().toISOString(),
      trenutak_objave: null,
      uklonjeno_zbog: null,
      datoteke: files.map((file) => novaDatoteka(id, file)),
      broj_prijava: 0,
    };

    mockOpportunities.unshift(newOpportunity);

    return HttpResponse.json(newOpportunity, { status: 201 });
  }),

  // POST /prilike/objavi/:id (priprema -> otvoreno_za_prijave)
  http.post(`${API_URL}/prilike/objavi/:id`, async ({ params }) => {
    await delay(500);

    const opportunity = mockOpportunities.find((item) => item.id === params.id);

    if (!opportunity) {
      return HttpResponse.json(
        { message: "Prilika nije pronađena." },
        { status: 404 },
      );
    }

    if (opportunity.status !== "priprema") {
      return HttpResponse.json(
        { message: "Objaviti se može samo prilika u pripremi." },
        { status: 409 },
      );
    }

    if (new Date(opportunity.prijave_do) <= new Date()) {
      return HttpResponse.json(
        { message: "Rok prijave mora biti u budućnosti da bi se prilika objavila." },
        { status: 400 },
      );
    }

    opportunity.status = "otvoreno_za_prijave";
    opportunity.trenutak_objave = new Date().toISOString();

    return HttpResponse.json(opportunity);
  }),

  // POST /prilike/zapocni-odabir/:id (prijave_zatvorene -> u_procesu_odabira)
  http.post(`${API_URL}/prilike/zapocni-odabir/:id`, async ({ params }) => {
    await delay(500);

    const opportunity = mockOpportunities.find((item) => item.id === params.id);

    if (!opportunity) {
      return HttpResponse.json(
        { message: "Prilika nije pronađena." },
        { status: 404 },
      );
    }

    if (opportunity.status !== "prijave_zatvorene") {
      return HttpResponse.json(
        { message: "Odabir se može započeti samo kad su prijave zatvorene." },
        { status: 409 },
      );
    }

    if (opportunity.broj_prijava === 0) {
      return HttpResponse.json(
        { message: "Prilika nema nijednu prijavu, pa se odabir ne može započeti." },
        { status: 409 },
      );
    }

    opportunity.status = "u_procesu_odabira";

    return HttpResponse.json(opportunity);
  }),

  // PUT /prilike/update/:id
  http.put(`${API_URL}/prilike/update/:id`, async ({ params, request }) => {
    await delay(500);

    const opportunityIndex = mockOpportunities.findIndex(
      (item) => item.id === params.id,
    );

    if (opportunityIndex === -1) {
      return HttpResponse.json(
        { message: "Prilika nije pronađena." },
        { status: 404 },
      );
    }

    const zabrana = razlogZabraneUredivanja(
      mockOpportunities[opportunityIndex].status,
    );

    if (zabrana) {
      return HttpResponse.json({ message: zabrana }, { status: 409 });
    }

    const formData = await request.formData();
    const rawData = formData.get("data");

    if (typeof rawData !== "string") {
      return HttpResponse.json(
        { message: "Nedostaju podaci prilike." },
        { status: 400 },
      );
    }

    let data: OpportunityInput;

    try {
      data = JSON.parse(rawData) as OpportunityInput;
    } catch {
      return HttpResponse.json(
        { message: "Neispravni podaci prilike." },
        { status: 400 },
      );
    }

    const existing = mockOpportunities[opportunityIndex];

    const removedFileIds = formData
      .getAll("removedFileIds")
      .filter((id): id is string => typeof id === "string");

    const newFiles = formData
      .getAll("files")
      .filter((file): file is File => file instanceof File);

    const updatedOpportunity: Opportunity = {
      ...existing,
      ...data,
      datoteke: [
        ...existing.datoteke.filter(
          (file) => !removedFileIds.includes(file.id),
        ),
        ...newFiles.map((file) => novaDatoteka(existing.id, file)),
      ],
    };

    mockOpportunities[opportunityIndex] = updatedOpportunity;

    return HttpResponse.json(updatedOpportunity);
  }),

  // DELETE /prilike/update/:id (namjerno ista putanja kao PUT)
  http.delete(`${API_URL}/prilike/update/:id`, async ({ params }) => {
    await delay(500);

    const opportunityIndex = mockOpportunities.findIndex(
      (item) => item.id === params.id,
    );

    if (opportunityIndex === -1) {
      return HttpResponse.json(
        { message: "Prilika nije pronađena." },
        { status: 404 },
      );
    }

    const opportunity = mockOpportunities[opportunityIndex];

    // Simulacija prijave koja je stigla dok je stranica bila otvorena.
    if (PRILIKE_S_PRIJAVOM_U_MEDJUVREMENU.has(opportunity.id)) {
      PRILIKE_S_PRIJAVOM_U_MEDJUVREMENU.delete(opportunity.id);
      opportunity.broj_prijava += 1;
    }

    if (opportunity.broj_prijava > 0) {
      return HttpResponse.json(
        {
          status: 409,
          code: "OPPORTUNITY_HAS_APPLICATIONS",
          applicationCount: opportunity.broj_prijava,
        },
        { status: 409 },
      );
    }

    mockOpportunities.splice(opportunityIndex, 1);

    return new HttpResponse(null, { status: 204 });
  }),
];
