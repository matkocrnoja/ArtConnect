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
  Tooltip,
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
import MockPrekidac from "../../Komponente/MockPrekidac";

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
        const [dohvacenePrilike, dohvaceneVrste, dohvacenaPodrucja] = await Promise.all([
          getMyOpportunities(),
          getOpportunityTypes(),
          getArtAreas()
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
            trenutne.map((item) => (item.id === azurirana.id ? azurirana : item)),
          );
          showSuccess("Odabir je započeo.");
        } catch (error) {
          showError(
            error instanceof Error ? error.message : "Pokretanje odabira nije uspjelo.",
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
      podrucja.find(
        (podrucje) => podrucje.sifra_podrucja === sifraPodrucja,
      )?.naziv_podrucja ?? "Nepoznato područje"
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

          <Group gap="lg" align="center">
            <MockPrekidac />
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
                <Card key={prilika.id} withBorder padding="lg">
                  <Stack gap="sm">
                    <Group justify="space-between" align="flex-start">
                      <Badge color={status.color}>{status.label}</Badge>
                      <Text size="xs" c="dimmed">
                        ID: {prilika.id}
                      </Text>
                    </Group>

                    <Title order={3}>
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

                    {prilika.zavrsetak_dogadanja && (
                      <Text size="sm">
                        <strong>Završetak događanja:</strong>{" "}
                        {formatirajDatum(prilika.zavrsetak_dogadanja)}
                      </Text>
                    )}

                    <Text size="sm">
                      Broj prijava: <strong>{prilika.broj_prijava}</strong>
                    </Text>

                    <Group grow mt="sm">
                      <Tooltip
                        label="Prijave su zatvorene, pa se prilika više ne može uređivati."
                        disabled={prilika.status !== "prijave_zatvorene"}
                        multiline
                        w={220}
                      >
                        <Button
                          variant="light"
                          data-disabled={
                            prilika.status === "prijave_zatvorene" || undefined
                          }
                          aria-disabled={prilika.status === "prijave_zatvorene"}
                          onClick={(event) => {
                            if (prilika.status === "prijave_zatvorene") {
                              event.preventDefault();
                              return;
                            }
                            navigate(`/moje-prilike/${prilika.id}/uredi`);
                          }}
                        >
                          Uredi
                        </Button>
                      </Tooltip>

                      {/* Onemogućeni gumb ne okida mouse evente, pa se za Tooltip
                          koristi data-disabled uz blokiran onClick. */}
                      <Tooltip
                        label={`Prilika ima ${brojPrijava(prilika.broj_prijava)} i ne može se obrisati.`}
                        disabled={prilika.broj_prijava === 0}
                        multiline
                        w={220}
                      >
                        <Button
                          color="red"
                          variant="light"
                          data-disabled={prilika.broj_prijava > 0 || undefined}
                          aria-disabled={prilika.broj_prijava > 0}
                          onClick={(event) => {
                            if (prilika.broj_prijava > 0) {
                              event.preventDefault();
                              return;
                            }
                            obrisiPriliku(prilika);
                          }}
                        >
                          Obriši
                        </Button>
                      </Tooltip>
                    </Group>

                    {prilika.status === "prijave_zatvorene" && (
                      <Button
                        fullWidth
                        onClick={() => zapocniOdabir(prilika)}
                      >
                        Započni odabir
                      </Button>
                    )}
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
