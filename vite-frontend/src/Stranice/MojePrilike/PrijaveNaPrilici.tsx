import { useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Group,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useNavigate, useParams } from "react-router-dom";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import StatusPrijaveBadge from "../../Komponente/Prijave/StatusPrijaveBadge";
import { finishSelection, getMyOpportunities } from "../../api/opportunities";
import { getPrijaveNaPrilici, oznaciPrijavu } from "../../api/prijave";
import type { Opportunity, PrijavaUPopisu } from "../../api/types";
import {
  showError,
  showSuccess,
} from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

type Izmjena = { pobjednik: boolean; razlog: string };

function formatirajDatum(datum: string): string {
  const vrijednost = new Date(datum);
  if (Number.isNaN(vrijednost.getTime())) return "Nepoznat datum";
  return new Intl.DateTimeFormat("hr-HR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(vrijednost);
}

function poruka(error: unknown, zadana: string): string {
  return error instanceof Error ? error.message : zadana;
}

export default function PrijaveNaPrilici() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [prilika, setPrilika] = useState<Opportunity | null>(null);
  const [prijave, setPrijave] = useState<PrijavaUPopisu[]>([]);
  // Ono što organizator trenutno upisuje u retke (prije klika na "Spremi").
  const [izmjene, setIzmjene] = useState<Record<string, Izmjena>>({});
  const [ucitavanje, setUcitavanje] = useState(true);
  const [zauzetoId, setZauzetoId] = useState<string | null>(null);
  const [zavrsavanje, setZavrsavanje] = useState(false);

  useEffect(() => {
    if (!id) return;
    const prilikaId = id;

    async function ucitaj() {
      try {
        const [prilike, popis] = await Promise.all([
          getMyOpportunities(),
          getPrijaveNaPrilici(prilikaId),
        ]);
        setPrilika(prilike.find((p) => p.id === prilikaId) ?? null);
        setPrijave(popis);
        setIzmjene(pocetneIzmjene(popis));
      } catch (error) {
        showError(poruka(error, "Nije moguće učitati prijave."));
      } finally {
        setUcitavanje(false);
      }
    }

    void ucitaj();
  }, [id]);

  function pocetneIzmjene(popis: PrijavaUPopisu[]): Record<string, Izmjena> {
    const rezultat: Record<string, Izmjena> = {};
    for (const p of popis) {
      rezultat[p.id] = {
        pobjednik: p.oznacena_kao_pobjednik,
        razlog: p.razlog_odbijanja ?? "",
      };
    }
    return rezultat;
  }

  const uOdabiru = prilika?.status === "u_procesu_odabira";

  function nespremljeno(p: PrijavaUPopisu): boolean {
    const izmjena = izmjene[p.id];
    if (!izmjena) return false;
    if (izmjena.pobjednik !== p.oznacena_kao_pobjednik) return true;
    return (
      !izmjena.pobjednik &&
      izmjena.razlog.trim() !== (p.razlog_odbijanja ?? "").trim()
    );
  }

  function promijeniRedak(prijavaId: string, dio: Partial<Izmjena>) {
    setIzmjene((trenutne) => ({
      ...trenutne,
      [prijavaId]: { ...trenutne[prijavaId], ...dio },
    }));
  }

  async function spremi(p: PrijavaUPopisu) {
    const izmjena = izmjene[p.id];
    const razlog = izmjena.pobjednik ? "" : izmjena.razlog.trim();

    if (!izmjena.pobjednik && razlog === "") {
      showError("Upiši razlog odbijanja ili označi prijavu kao pobjednika.");
      return;
    }

    setZauzetoId(p.id);
    try {
      await oznaciPrijavu(p.id, izmjena.pobjednik, razlog);
      setPrijave((trenutne) =>
        trenutne.map((item) =>
          item.id === p.id
            ? {
                ...item,
                oznacena_kao_pobjednik: izmjena.pobjednik,
                razlog_odbijanja: izmjena.pobjednik ? null : razlog,
              }
            : item,
        ),
      );
      promijeniRedak(p.id, { razlog });
      showSuccess("Spremljeno.");
    } catch (error) {
      showError(poruka(error, "Spremanje nije uspjelo."));
    } finally {
      setZauzetoId(null);
    }
  }

  function zavrsiOdabir() {
    if (!prilika) return;

    if (prijave.some(nespremljeno)) {
      showError(
        "Neke promjene nisu spremljene. Spremi ih prije završetka odabira.",
      );
      return;
    }

    const pobjednici = prijave.filter((p) => p.oznacena_kao_pobjednik);
    const odbijene = prijave.filter((p) => !p.oznacena_kao_pobjednik);
    const bezRazloga = odbijene.filter(
      (p) => (p.razlog_odbijanja ?? "").trim() === "",
    );

    if (bezRazloga.length > 0) {
      showError(
        `Odabir se ne može završiti: ${bezRazloga.length} prijava nema razlog odbijanja.`,
      );
      return;
    }

    modals.openConfirmModal({
      title: "Završetak odabira",
      children: (
        <Stack gap="xs">
          <Text size="sm">
            Pobjednika: <b>{pobjednici.length}</b>, odbijenih prijava:{" "}
            <b>{odbijene.length}</b>.
          </Text>
          {pobjednici.length === 0 && (
            <Text size="sm" c="red">
              Upozorenje: nisi označila nijednog pobjednika.
            </Text>
          )}
          <Text size="sm">Nakon završetka odabir se ne može mijenjati.</Text>
        </Stack>
      ),
      labels: { confirm: "Završi odabir", cancel: "Odustani" },
      onConfirm: async () => {
        setZavrsavanje(true);
        try {
          await finishSelection(prilika.id);
          showSuccess("Odabir je završen.");
          const prilike = await getMyOpportunities();
          setPrilika(prilike.find((p) => p.id === prilika.id) ?? null);
        } catch (error) {
          showError(poruka(error, "Završetak odabira nije uspio."));
        } finally {
          setZavrsavanje(false);
        }
      },
    });
  }

  return (
    <>
      <HeaderTabs />
      <Stack p="md" pt={0}>
        <Group justify="space-between" align="center">
          <Title order={1}>Prijave{prilika ? `: ${prilika.naziv}` : ""}</Title>
          <Button variant="light" onClick={() => navigate("/moje-prilike")}>
            Natrag na prilike
          </Button>
        </Group>

        {ucitavanje ? (
          <Skeleton height={160} />
        ) : prijave.length === 0 ? (
          <Text c="dimmed">Prilika još nema prijava.</Text>
        ) : (
          <>
            <Table withTableBorder verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Umjetnik</Table.Th>
                  <Table.Th>Datum predaje</Table.Th>
                  <Table.Th>Status</Table.Th>
                  {uOdabiru && <Table.Th>Pobjednik</Table.Th>}
                  {uOdabiru && <Table.Th>Razlog odbijanja</Table.Th>}
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {prijave.map((p) => {
                  const izmjena = izmjene[p.id] ?? {
                    pobjednik: p.oznacena_kao_pobjednik,
                    razlog: p.razlog_odbijanja ?? "",
                  };

                  return (
                    <Table.Tr key={p.id}>
                      <Table.Td>{p.ime_prezime}</Table.Td>
                      <Table.Td>{formatirajDatum(p.trenutak_prijave)}</Table.Td>
                      <Table.Td>
                        <StatusPrijaveBadge status={p.status} />
                      </Table.Td>

                      {uOdabiru && (
                        <Table.Td>
                          <Checkbox
                            aria-label={`Pobjednik: ${p.ime_prezime}`}
                            checked={izmjena.pobjednik}
                            onChange={(e) =>
                              promijeniRedak(p.id, {
                                pobjednik: e.currentTarget.checked,
                              })
                            }
                          />
                        </Table.Td>
                      )}
                      {uOdabiru && (
                        <Table.Td>
                          <TextInput
                            placeholder="Razlog odbijanja"
                            value={izmjena.pobjednik ? "" : izmjena.razlog}
                            disabled={izmjena.pobjednik}
                            onChange={(e) =>
                              promijeniRedak(p.id, {
                                razlog: e.currentTarget.value,
                              })
                            }
                          />
                        </Table.Td>
                      )}

                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          <Button
                            size="xs"
                            variant="light"
                            onClick={() =>
                              navigate(
                                `/moje-prilike/${prilika?.id ?? id}/prijave/${p.id}`,
                              )
                            }
                          >
                            Otvori
                          </Button>
                          {uOdabiru && (
                            <Button
                              size="xs"
                              loading={zauzetoId === p.id}
                              disabled={!nespremljeno(p)}
                              onClick={() => void spremi(p)}
                            >
                              Spremi
                            </Button>
                          )}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>

            {uOdabiru && (
              <Group>
                <Button loading={zavrsavanje} onClick={zavrsiOdabir}>
                  Završi odabir
                </Button>
              </Group>
            )}
          </>
        )}
      </Stack>
    </>
  );
}
