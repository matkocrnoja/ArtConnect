import type { OpportunityStatus } from "./types";

// Prilika se može uređivati samo prije i tijekom prijava. Nakon zatvaranja prijava
// umjetnici su se prijavili na objavljene uvjete, pa se oni više ne mijenjaju.
// Vraća null ako je uređivanje dopušteno, inače razlog (za Tooltip, poruku i 409).
export function razlogZabraneUredivanja(
  status: OpportunityStatus,
): string | null {
  switch (status) {
    case "priprema":
    case "otvoreno_za_prijave":
      return null;
    case "prijave_zatvorene":
      return "Prijave su zatvorene, pa se prilika više ne može uređivati.";
    case "u_procesu_odabira":
      return "Odabir je u tijeku, pa se prilika više ne može uređivati.";
    case "zavrseno":
      return "Prilika je završena i više se ne može uređivati.";
  }
}
