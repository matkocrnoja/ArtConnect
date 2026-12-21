import { useEffect, useState } from "react";
import {
  Anchor,
  Badge,
  Button,
  Card,
  Group,
  Image,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useNavigate, useParams } from "react-router-dom";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import GumbSObjasnjenjem from "../../Komponente/GumbSObjasnjenjem";
import StatusPrijaveBadge from "../../Komponente/Prijave/StatusPrijaveBadge";
import { getPrijava, zatraziDopunu } from "../../api/prijave";
import type { PrijavaDetalji } from "../../api/types";
import {
  showError,
  showSuccess,
} from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

function formatirajDatum(datum: string): string {
  const vrijednost = new Date(datum);
  if (Number.isNaN(vrijednost.getTime())) return "Nepoznat datum";
  return new Intl.DateTimeFormat("hr-HR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(vrijednost);
}

// Razlog zbog kojeg je gumb "Zatraži dopunu" onemogućen (null = dostupan).
function razlogZaDopunu(prijava: PrijavaDetalji): string | null {
  if (prijava.status === "potrebna_dopuna") {
    return "Dopuna je već zatražena. Čeka se odgovor umjetnika.";
  }
  if (prijava.status === "prihvacena" || prijava.status === "odbijena") {
    return "Prijava je već prihvaćena ili odbijena, pa se dopuna ne može zatražiti.";
  }
  if (prijava.status_prilike === "zavrseno") {
    return "Odabir je završen, pa se dopuna ne može zatražiti.";
  }
  return null;
}

// Sadržaj prozora: zasebna komponenta da polje drži svoje stanje.
function DopunaPoruka({
  onPosalji,
}: {
  onPosalji: (poruka: string) => Promise<void>;
}) {
  const [tekst, setTekst] = useState("");
  const [saljem, setSaljem] = useState(false);

  async function posalji() {
    if (tekst.trim() === "") {
      showError("Upiši poruku umjetniku.");
      return;
    }
    setSaljem(true);
    try {
      await onPosalji(tekst.trim());
    } finally {
      setSaljem(false);
    }
  }

  return (
    <Stack>
      <Textarea
        label="Poruka umjetniku"
        placeholder="Što umjetnik treba dopuniti?"
        minRows={4}
        autosize
        value={tekst}
        onChange={(e) => setTekst(e.currentTarget.value)}
      />
      <Group justify="flex-end">
        <Button variant="default" onClick={() => modals.closeAll()}>
          Odustani
        </Button>
        <Button loading={saljem} onClick={() => void posalji()}>
          Pošalji
        </Button>
      </Group>
    </Stack>
  );
}

export default function PrijavaOrganizator() {
  const { id, prijavaId } = useParams<{ id: string; prijavaId: string }>();
  const navigate = useNavigate();

  const [prijava, setPrijava] = useState<PrijavaDetalji | null>(null);
  const [ucitavanje, setUcitavanje] = useState(true);

  useEffect(() => {
    if (!prijavaId) return;
    const idPrijave = prijavaId;

    async function ucitaj() {
      try {
        setPrijava(await getPrijava(idPrijave));
      } catch (error) {
        showError(
          error instanceof Error ? error.message : "Nije moguće učitati prijavu.",
        );
      } finally {
        setUcitavanje(false);
      }
    }

    void ucitaj();
  }, [prijavaId]);

  function otvoriDopunu() {
    if (!prijava) return;
    const idPrijave = prijava.id;

    modals.open({
      title: "Zatraži dopunu",
      children: (
        <DopunaPoruka
          onPosalji={async (poruka) => {
            try {
              const azurirana = await zatraziDopunu(idPrijave, poruka);
              setPrijava(azurirana);
              modals.closeAll();
              showSuccess("Zahtjev za dopunu je poslan.");
            } catch (error) {
              showError(
                error instanceof Error
                  ? error.message
                  : "Slanje zahtjeva nije uspjelo.",
              );
            }
          }}
        />
      ),
    });
  }

  return (
    <>
      <HeaderTabs />
      <Stack p="md" pt={0}>
        <Group justify="space-between" align="center">
          <Title order={1}>Prijava</Title>
          <Button
            variant="light"
            onClick={() => navigate(`/moje-prilike/${id}/prijave`)}
          >
            Natrag na prijave
          </Button>
        </Group>

        {ucitavanje ? (
          <Skeleton height={240} />
        ) : !prijava ? (
          <Text c="dimmed">Prijava nije pronađena.</Text>
        ) : (
          <>
            <Card withBorder padding="lg">
              <Stack gap="xs">
                <Group justify="space-between">
                  <Text fw={600}>{prijava.ime_prezime}</Text>
                  <StatusPrijaveBadge status={prijava.status} />
                </Group>
                <Text size="sm">
                  <strong>Prilika:</strong> {prijava.naziv_prilike}
                </Text>
                <Text size="sm">
                  <strong>Predano:</strong>{" "}
                  {formatirajDatum(prijava.trenutak_prijave)}
                </Text>
                {prijava.oznacena_kao_pobjednik && (
                  <Badge color="green" w="fit-content">
                    Označena kao pobjednik
                  </Badge>
                )}
                {prijava.razlog_odbijanja && (
                  <Text size="sm">
                    <strong>Razlog odbijanja:</strong> {prijava.razlog_odbijanja}
                  </Text>
                )}
                <Group mt="xs">
                  <GumbSObjasnjenjem
                    variant="light"
                    razlogOnemogucenja={razlogZaDopunu(prijava)}
                    onClick={otvoriDopunu}
                  >
                    Zatraži dopunu
                  </GumbSObjasnjenjem>
                </Group>
              </Stack>
            </Card>

            <Title order={3}>Djela</Title>
            {prijava.djela.length === 0 ? (
              <Text c="dimmed" size="sm">
                Prijava nema djela.
              </Text>
            ) : (
              <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
                {prijava.djela.map((djelo) => (
                  <Card key={djelo.id} withBorder padding="md">
                    <Stack gap="xs">
                      <Group gap="xs">
                        <Text fw={600}>{djelo.naziv}</Text>
                        {!djelo.javno && (
                          <Badge color="gray" variant="light">
                            Privatno
                          </Badge>
                        )}
                      </Group>
                      {djelo.datoteke.map((datoteka) =>
                        datoteka.mime_tip.startsWith("image/") ? (
                          <Image
                            key={datoteka.id}
                            src={datoteka.url}
                            alt={djelo.naziv}
                            radius="sm"
                            mah={300}
                            fit="contain"
                          />
                        ) : (
                          <Anchor
                            key={datoteka.id}
                            href={datoteka.url}
                            target="_blank"
                            rel="noreferrer"
                            size="sm"
                          >
                            Otvori PDF
                          </Anchor>
                        ),
                      )}
                    </Stack>
                  </Card>
                ))}
              </SimpleGrid>
            )}

            <Title order={3}>Poruka</Title>
            {prijava.poruka ? (
              <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                {prijava.poruka}
              </Text>
            ) : (
              <Text c="dimmed" size="sm">
                Umjetnik nije napisao poruku.
              </Text>
            )}

            <Title order={3}>Privitci</Title>
            {prijava.datoteke.length === 0 ? (
              <Text c="dimmed" size="sm">
                Nema privitaka.
              </Text>
            ) : (
              <Stack gap={4}>
                {prijava.datoteke.map((datoteka) => (
                  <Anchor
                    key={datoteka.id}
                    href={datoteka.url}
                    target="_blank"
                    rel="noreferrer"
                    size="sm"
                  >
                    {datoteka.naziv_datoteke}
                  </Anchor>
                ))}
              </Stack>
            )}

            <Title order={3}>Zahtjevi za dopunu</Title>
            {prijava.zahtjevi_za_dopunu.length === 0 ? (
              <Text c="dimmed" size="sm">
                Dopuna nije zatražena.
              </Text>
            ) : (
              <Stack gap="xs">
                {prijava.zahtjevi_za_dopunu.map((zahtjev, index) => (
                  <Card key={index} withBorder padding="sm">
                    <Stack gap={2}>
                      <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                        {zahtjev.poruka}
                      </Text>
                      <Text size="xs" c="dimmed">
                        Zatraženo: {formatirajDatum(zahtjev.trenutak_zahtjeva)}
                        {" · "}
                        {zahtjev.trenutak_dopune
                          ? `Dopunjeno: ${formatirajDatum(zahtjev.trenutak_dopune)}`
                          : "Čeka se dopuna"}
                      </Text>
                    </Stack>
                  </Card>
                ))}
              </Stack>
            )}
          </>
        )}
      </Stack>
    </>
  );
}
