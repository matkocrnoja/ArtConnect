import { useEffect, useState } from "react";
import { Badge, Button, Card, Group, Skeleton, Stack, Text, Title } from "@mantine/core";
import { getMojaSudjelovanja, urediSudjelovanje } from "../../api/prijave";
import type { Sudjelovanje } from "../../api/types";
import { showError } from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

function formatirajDatum(datum: string): string {
  const vrijednost = new Date(datum);
  if (Number.isNaN(vrijednost.getTime())) return "Nepoznat datum";
  return new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium" }).format(vrijednost);
}

export default function Sudjelovanja() {
  const [sudjelovanja, setSudjelovanja] = useState<Sudjelovanje[] | null>(null);
  const [zauzetoId, setZauzetoId] = useState<string | null>(null);

  useEffect(() => {
    async function ucitaj() {
      try {
        setSudjelovanja(await getMojaSudjelovanja());
      } catch (error) {
        showError(
          error instanceof Error ? error.message : "Nije moguće učitati sudjelovanja.",
        );
        setSudjelovanja([]);
      }
    }

    void ucitaj();
  }, []);

  async function promijeni(s: Sudjelovanje, skriveno: boolean, istaknuto: boolean) {
    setZauzetoId(s.id);
    try {
      await urediSudjelovanje(s.id, skriveno, istaknuto);
      setSudjelovanja((trenutna) =>
        (trenutna ?? []).map((item) =>
          item.id === s.id ? { ...item, skriveno, istaknuto } : item,
        ),
      );
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Promjena nije uspjela.",
      );
    } finally {
      setZauzetoId(null);
    }
  }

  return (
    <Stack gap="sm">
      <Title order={2}>Sudjelovanja</Title>

      {sudjelovanja === null ? (
        <Skeleton height={80} />
      ) : sudjelovanja.length === 0 ? (
        <Text c="dimmed" size="sm">
          Još nemaš sudjelovanja. Pojavit će se kad pobijediš na nekoj prilici.
        </Text>
      ) : (
        sudjelovanja.map((s) => (
          <Card key={s.id} withBorder padding="md">
            <Group justify="space-between" align="flex-start">
              <Stack gap={2}>
                <Group gap="xs">
                  <Text fw={600}>{s.naziv_prilike}</Text>
                  {s.istaknuto && <Badge color="yellow">Istaknuto</Badge>}
                  {s.skriveno && (
                    <Badge color="gray" variant="light">
                      Skriveno
                    </Badge>
                  )}
                </Group>
                <Text size="sm">{s.naziv_organizacije}</Text>
                <Text size="xs" c="dimmed">
                  {formatirajDatum(s.pocetak_dogadanja)}
                </Text>
              </Stack>

              <Group gap="xs">
                <Button
                  size="xs"
                  variant="light"
                  loading={zauzetoId === s.id}
                  onClick={() => void promijeni(s, s.skriveno, !s.istaknuto)}
                  disabled={s.skriveno}
                >
                  {s.istaknuto ? "Ukloni isticanje" : "Istakni"}
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  color="gray"
                  loading={zauzetoId === s.id}
                  onClick={() => void promijeni(s, !s.skriveno, false)}
                >
                  {s.skriveno ? "Prikaži" : "Sakrij"}
                </Button>
              </Group>
            </Group>
          </Card>
        ))
      )}
    </Stack>
  );
}