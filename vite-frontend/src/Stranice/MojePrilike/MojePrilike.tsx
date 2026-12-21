import { useEffect, useState } from "react";
import {
  Anchor,
  Badge,
  Button,
  Card,
  Group,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useNavigate } from "react-router-dom";
import {
  getMyOpportunities,
  getOpportunityTypes,
  deleteOpportunity,
  getArtAreas,
  OpportunityApiError,
  startSelection,
} from "../../api/opportunities";
import {
  type ArtArea,
  type Opportunity,
  type OpportunityStatus,
  type OpportunityType,
} from "../../api/types";
import {
  showError,
  showSuccess,
} from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import GumbSObjasnjenjem from "../../Komponente/GumbSObjasnjenjem";
import { razlogZabraneUredivanja } from "../../api/pravilaPrilika";

const statusi: Record<OpportunityStatus, { label: string; color: string }> = {
  priprema: { label: "Priprema", color: "gray" },
  otvoreno_za_prijave: { label: "Otvoreno za prijave", color: "green" },
  prijave_zatvorene: { label: "Prijave zatvorene", color: "orange" },
  u_procesu_odabira: { label: "U procesu odabira", color: "blue" },
  zavrseno: { label: "Završeno", color: "dark" },
};

// "1 prijavu", "3 prijave", "5 prijava", "12 prijava", "21 prijavu"
function brojPrijava(broj: number): string {
  const jedinice = broj % 10;
  const desetice = broj % 100;

  if (jedinice === 1 && desetice !== 11) return `${broj} prijavu`;
  if (jedinice >= 2 && jedinice <= 4 && (desetice < 12 || desetice > 14)) {
    return `${broj} prijave`;
  }
  return `${broj} prijava`;
}

// "Galerija Klovićevi dvori, Jezuitski trg 4, 10000 Zagreb", ili null ako lokacije nema.
function lokacija(prilika: Opportunity): string | null {
  const dijelovi = [prilika.mjesto, prilika.adresa].filter(Boolean);
  return dijelovi.length > 0 ? dijelovi.join(", ") : null;
}

// Razlozi zbog kojih je gumb na kartici onemogućen (null = gumb je dostupan).

function razlogZaUredivanje(prilika: Opportunity): string | null {
  return razlogZabraneUredivanja(prilika.status);
}

function razlogZaBrisanje(prilika: Opportunity): string | null {
  return prilika.broj_prijava > 0
    ? `Prilika ima ${brojPrijava(prilika.broj_prijava)} i ne može se obrisati.`
    : null;
}

function razlogZaPocetakOdabira(prilika: Opportunity): string | null {
  switch (prilika.status) {
    case "prijave_zatvorene":
      return prilika.broj_prijava === 0
        ? "Prilika nema nijednu prijavu, pa se odabir ne može započeti. Možeš je obrisati."
        : null;
    case "priprema":
      return "Prilika još nije objavljena. Odabir se može započeti kad se prijave zatvore.";
    case "otvoreno_za_prijave":
      return `Prijave su otvorene do ${formatirajDatum(prilika.prijave_do)}. Odabir se može započeti kad se zatvore.`;
    case "u_procesu_odabira":
      return "Odabir je već započeo.";
    case "zavrseno":
      return "Odabir je završen.";
  }
}

function razlogZaPrijave(prilika: Opportunity): string | null {
  return prilika.status === "priprema"
    ? "Prilika još nije objavljena, pa nema prijava."
    : null;
}

function formatirajDatum(datum: string): string {
  const vrijednost = new Date(datum);

  if (Number.isNaN(vrijednost.getTime())) {
    return "Nepoznat datum";
  }

  return new Intl.DateTimeFormat("hr-HR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(vrijednost);
}

export default function MojePrilike() {
  const navigate = useNavigate();

  const [prilike, setPrilike] = useState<Opportunity[]>([]);
  const [vrste, setVrste] = useState<OpportunityType[]>([]);
  const [ucitavanje, setUcitavanje] = useState(true);
  const [podrucja, setPodrucja] = useState<ArtArea[]>([]);

  useEffect(() => {
    async function ucitajPodatke() {
      try {
        const [dohvacenePrilike, dohvaceneVrste, dohvacenaPodrucja] =
          await Promise.all([
            getMyOpportunities(),
            getOpportunityTypes(),
            getArtAreas(),
          ]);

        setPrilike(dohvacenePrilike);
        setVrste(dohvaceneVrste);
        setPodrucja(dohvacenaPodrucja);
      } catch (error) {
        showError(
          error instanceof Error
            ? error.message
            : "Nije moguće učitati prilike.",
        );
      } finally {
        setUcitavanje(false);
      }
    }

    void ucitajPodatke();
  }, []);

  // Ponovno dohvaća prilike, npr. kad poslužitelj odbije brisanje jer su u
  // međuvremenu stigle prijave, pa prikazani broj prijava više nije točan.
  async function osvjeziPrilike() {
    try {
      setPrilike(await getMyOpportunities());
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Nije moguće učitati prilike.",
      );
    }
  }

  async function potvrdiBrisanje(prilika: Opportunity) {
    try {
      await deleteOpportunity(prilika.id);
      setPrilike((trenutne) =>
        trenutne.filter((item) => item.id !== prilika.id),
      );
      showSuccess("Prilika je uspješno obrisana.");
    } catch (error) {
      if (error instanceof OpportunityApiError && error.status === 409) {
        showError(
          error.applicationCount
            ? `Prilika u međuvremenu ima ${brojPrijava(error.applicationCount)} i ne može se obrisati.`
            : "Prilika u međuvremenu ima prijave i ne može se obrisati.",
        );
        await osvjeziPrilike();
        return;
      }

      showError(
        error instanceof Error
          ? error.message
          : "Brisanje prilike nije uspjelo.",
      );
    }
  }

  // prijave_zatvorene -> u_procesu_odabira
  function zapocniOdabir(prilika: Opportunity) {
    modals.openConfirmModal({
      title: "Početak odabira",
      children: (
        <Text size="sm">
          Započinješ odabir za priliku <b>{prilika.naziv}</b> (
          {brojPrijava(prilika.broj_prijava)}). Nakon toga rok prijave više se
          ne može mijenjati, a prilika se ne može vratiti u prethodnu fazu.
        </Text>
      ),
      labels: { confirm: "Započni odabir", cancel: "Odustani" },
      onConfirm: async () => {
        try {
          const azurirana = await startSelection(prilika.id);
          setPrilike((trenutne) =>
            trenutne.map((item) =>
              item.id === azurirana.id ? azurirana : item,
            ),
          );
          showSuccess("Odabir je započeo.");
        } catch (error) {
          showError(
            error instanceof Error
              ? error.message
              : "Pokretanje odabira nije uspjelo.",
          );
          // Status se možda promijenio u međuvremenu, pa se popis osvježava.
          await osvjeziPrilike();
        }
      },
    });
  }

  function obrisiPriliku(prilika: Opportunity) {
    if (prilika.broj_prijava > 0) return;

    modals.openConfirmModal({
      title: "Brisanje prilike",
      children: (
        <Text size="sm">
          Želiš li obrisati priliku <b>{prilika.naziv}</b>? Ova radnja se ne
          može poništiti.
        </Text>
      ),
      labels: { confirm: "Obriši", cancel: "Odustani" },
      confirmProps: { color: "red" },
      onConfirm: () => void potvrdiBrisanje(prilika),
    });
  }

  function nazivPodrucja(sifraPodrucja: string): string {
    return (
      podrucja.find((podrucje) => podrucje.sifra_podrucja === sifraPodrucja)
        ?.naziv_podrucja ?? "Nepoznato područje"
    );
  }

  function nazivVrste(sifraVrste: string): string {
    return (
      vrste.find((vrsta) => vrsta.sifra_vrste === sifraVrste)?.naziv_vrste ??
      "Nepoznata vrsta"
    );
  }

  return (
    <>
      <HeaderTabs />
      <Stack p="md" pt={0}>
        <Group justify="space-between" align="center">
          <Title order={1}>Moje prilike</Title>

          <Group>
            <Button
              variant="light"
              onClick={() => navigate("/moje-prilike/statistike")}
            >
              Statistika
            </Button>
            <Button onClick={() => navigate("/moje-prilike/nova")}>
              Nova prilika
            </Button>
          </Group>
        </Group>

        {ucitavanje ? (
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index} withBorder padding="lg">
                <Stack>
                  <Skeleton height={24} width="70%" />
                  <Skeleton height={18} width="45%" />
                  <Skeleton height={18} />
                  <Skeleton height={18} />
                  <Skeleton height={36} />
                </Stack>
              </Card>
            ))}
          </SimpleGrid>
        ) : prilike.length === 0 ? (
          <Card withBorder padding="xl">
            <Stack align="center" gap="sm">
              <Title order={3}>Još nemaš objavljenih prilika</Title>
              <Text c="dimmed" ta="center">
                Kada stvoriš novu priliku, ona će se prikazati ovdje.
              </Text>
              <Button onClick={() => navigate("/moje-prilike/nova")}>
                Stvori prvu priliku
              </Button>
            </Stack>
          </Card>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            {prilike.map((prilika) => {
              const status = statusi[prilika.status];

              return (
                // Kartice su iste visine: Card i Stack zauzimaju cijelu visinu ćelije,
                // svi retci se uvijek prikazuju ("/" ako podatka nema), tekst duljine
                // ovisne o sadržaju ima fiksan broj redaka, a gumbi su na dnu (mt="auto").
                <Card key={prilika.id} withBorder padding="lg" h="100%">
                  <Stack gap="sm" h="100%">
                    <Group
                      justify="space-between"
                      align="flex-start"
                      wrap="nowrap"
                    >
                      <Badge color={status.color} style={{ flexShrink: 0 }}>
                        {status.label}
                      </Badge>
                      <Text
                        size="xs"
                        c="dimmed"
                        truncate="end"
                        style={{ minWidth: 0 }}
                      >
                        ID: {prilika.id}
                      </Text>
                    </Group>

                    <Title
                      order={3}
                      lineClamp={2}
                      title={prilika.naziv}
                      style={{
                        // uvijek visina dva retka, i kad je naslov kratak
                        minHeight:
                          "calc(2 * var(--mantine-h3-line-height) * var(--mantine-h3-font-size))",
                      }}
                    >
                      <Anchor
                        component="button"
                        type="button"
                        onClick={() => navigate(`/prilike/${prilika.id}`)}
                        ta="left"
                      >
                        {prilika.naziv}
                      </Anchor>
                    </Title>

                    <Text size="sm">
                      <strong>Vrsta:</strong> {nazivVrste(prilika.sifra_vrste)}
                    </Text>

                    <Text size="sm">
                      <strong>Područje:</strong>{" "}
                      {nazivPodrucja(prilika.sifra_podrucja)}
                    </Text>

                    <Text size="sm">
                      <strong>Rok prijave:</strong>{" "}
                      {formatirajDatum(prilika.prijave_do)}
                    </Text>

                    <Text size="sm">
                      <strong>Početak događanja:</strong>{" "}
                      {formatirajDatum(prilika.pocetak_dogadanja)}
                    </Text>

                    <Text size="sm">
                      <strong>Završetak događanja:</strong>{" "}
                      {prilika.zavrsetak_dogadanja
                        ? formatirajDatum(prilika.zavrsetak_dogadanja)
                        : "/"}
                    </Text>

                    <Text
                      size="sm"
                      lineClamp={1}
                      title={lokacija(prilika) ?? undefined}
                    >
                      <strong>Lokacija:</strong> {lokacija(prilika) ?? "/"}
                    </Text>

                    <Text size="sm">
                      Broj prijava: <strong>{prilika.broj_prijava}</strong>
                    </Text>

                    <Group grow mt="auto">
                      <GumbSObjasnjenjem
                        variant="light"
                        razlogOnemogucenja={razlogZaUredivanje(prilika)}
                        onClick={() =>
                          navigate(`/moje-prilike/${prilika.id}/uredi`)
                        }
                      >
                        Uredi
                      </GumbSObjasnjenjem>

                      <GumbSObjasnjenjem
                        color="red"
                        variant="light"
                        razlogOnemogucenja={razlogZaBrisanje(prilika)}
                        onClick={() => obrisiPriliku(prilika)}
                      >
                        Obriši
                      </GumbSObjasnjenjem>
                    </Group>

                    <GumbSObjasnjenjem
                      fullWidth
                      variant="light"
                      razlogOnemogucenja={razlogZaPrijave(prilika)}
                      onClick={() =>
                        navigate(`/moje-prilike/${prilika.id}/prijave`)
                      }
                    >
                      Prijave ({prilika.broj_prijava})
                    </GumbSObjasnjenjem>

                    <GumbSObjasnjenjem
                      fullWidth
                      razlogOnemogucenja={razlogZaPocetakOdabira(prilika)}
                      onClick={() => zapocniOdabir(prilika)}
                    >
                      Započni odabir
                    </GumbSObjasnjenjem>
                  </Stack>
                </Card>
              );
            })}
          </SimpleGrid>
        )}
      </Stack>
    </>
  );
}
