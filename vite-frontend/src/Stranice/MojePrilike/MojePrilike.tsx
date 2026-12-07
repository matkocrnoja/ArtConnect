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
import { useNavigate } from "react-router-dom";
import {
  getMyOpportunities,
  getOpportunityTypes,
  deleteOpportunity,
  getArtAreas,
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

const statusi: Record<OpportunityStatus, { label: string; color: string }> = {
  priprema: { label: "Priprema", color: "gray" },
  otvoreno_za_prijave: { label: "Otvoreno za prijave", color: "green" },
  prijave_zatvorene: { label: "Prijave zatvorene", color: "orange" },
  u_procesu_odabira: { label: "U procesu odabira", color: "blue" },
  zavrseno: { label: "Završeno", color: "dark" },
};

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

  async function obrisiPriliku(prilika: Opportunity) {
    if (prilika.broj_prijava > 0) {
      showError(
        `Prilika ima ${prilika.broj_prijava} prijava i ne može se obrisati.`,
      );
      return;
    }

    const potvrda = window.confirm(
      `Želiš li zaista obrisati priliku "${prilika.naziv}"?`,
    );

    if (!potvrda) return;

    try {
      await deleteOpportunity(prilika.id);
      setPrilike((trenutne) =>
        trenutne.filter((item) => item.id !== prilika.id),
      );
      showSuccess("Prilika je uspješno obrisana.");
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : "Brisanje prilike nije uspjelo.",
      );
    }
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

          <Button onClick={() => navigate("/moje-prilike/nova")}>
            Nova prilika
          </Button>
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
                      <Button
                        variant="light"
                        onClick={() =>
                          navigate(`/moje-prilike/${prilika.id}/uredi`)
                        }
                      >
                        Uredi
                      </Button>

                      <Button
                        color="red"
                        variant="light"
                        disabled={prilika.broj_prijava > 0}
                        onClick={() => void obrisiPriliku(prilika)}
                      >
                        Obriši
                      </Button>
                    </Group>

                    {prilika.broj_prijava > 0 && (
                      <Text size="xs" c="dimmed">
                        Prilika ima prijave i ne može se obrisati.
                      </Text>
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
