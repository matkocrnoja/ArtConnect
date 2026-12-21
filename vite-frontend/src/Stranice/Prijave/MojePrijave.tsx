import { useEffect, useState } from "react";
import { Alert, Anchor, Button, Card, Center, Container, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { modals } from "@mantine/modals";
import { Link, useNavigate } from "react-router-dom";
import { getMojePrijave, povuciPrijavu } from "../../api/prijave";
import type { MojaPrijava } from "../../api/types";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import StatusPrijaveBadge from "../../Komponente/Prijave/StatusPrijaveBadge";
import { formatirajDatum } from "../../Komponente/Prijave/datum";
import { showError, showSuccess } from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

// prijava se može povući samo dok su prijave na prilici otvorene (isto pravilo je na backendu)
function mozeSePovuci(prijava: MojaPrijava): boolean {
  if (prijava.status_prilike !== "otvoreno_za_prijave") {
    return false;
  }
  const rok = new Date(prijava.prijave_do);
  return rok > new Date();
}

interface KarticaPrijaveProps {
  prijava: MojaPrijava;
  onPovuci: (prijava: MojaPrijava) => void;
}

function KarticaPrijave({ prijava, onPovuci }: KarticaPrijaveProps) {
  const navigate = useNavigate();

  return (
    <Card withBorder padding="md">
      <Stack gap="xs">
        <Group justify="space-between">
          <Anchor component={Link} to={"/prilike/" + prijava.prilika_id} fw={600}>
            {prijava.naziv_prilike}
          </Anchor>
          <StatusPrijaveBadge status={prijava.status} />
        </Group>
        <Text size="sm" c="dimmed">
          Predano: {formatirajDatum(prijava.trenutak_prijave)}
        </Text>

        {prijava.status === "odbijena" && prijava.razlog_odbijanja !== null && (
          <Text size="sm">
            <strong>Razlog odbijanja:</strong> {prijava.razlog_odbijanja}
          </Text>
        )}

        {prijava.status === "potrebna_dopuna" && (
          <Alert color="orange" title="Organizator traži dopunu">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">{prijava.poruka_dopune}</Text>
              <Button size="xs" onClick={() => navigate("/moje-prijave/" + prijava.id + "/dopuna")}>
                Dopuni prijavu
              </Button>
            </Stack>
          </Alert>
        )}

        {mozeSePovuci(prijava) && (
          <Button size="xs" variant="light" color="red" w="fit-content" onClick={() => onPovuci(prijava)}>
            Povuci prijavu
          </Button>
        )}
      </Stack>
    </Card>
  );
}

export default function MojePrijave() {
  const [prijave, setPrijave] = useState<MojaPrijava[] | null>(null);
  const [greska, setGreska] = useState(false);

  useEffect(() => {
    async function ucitajPrijave() {
      try {
        setPrijave(await getMojePrijave());
      } catch {
        setGreska(true);
      }
    }

    ucitajPrijave();
  }, []);

  function povuci(prijava: MojaPrijava) {
    modals.openConfirmModal({
      title: "Povlačenje prijave",
      children: (
        <Text size="sm">
          Želiš li povući prijavu na priliku <b>{prijava.naziv_prilike}</b>? Prijava i privitci se brišu, a
          ponovno se možeš prijaviti dok su prijave otvorene.
        </Text>
      ),
      labels: { confirm: "Povuci", cancel: "Odustani" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await povuciPrijavu(prijava.id);
          setPrijave(await getMojePrijave());
          showSuccess("Prijava je povučena.");
        } catch (error) {
          if (error instanceof Error) {
            showError(error.message);
          } else {
            showError("Povlačenje nije uspjelo.");
          }
        }
      },
    });
  }

  let sadrzaj;
  if (greska) {
    sadrzaj = <Alert color="red">Prijave nije moguće učitati. Osvježi stranicu.</Alert>;
  } else if (prijave === null) {
    sadrzaj = (
      <Center py="xl">
        <Loader />
      </Center>
    );
  } else if (prijave.length === 0) {
    sadrzaj = (
      <Text c="dimmed">
        Još se nisi prijavio/la ni na jednu priliku.{" "}
        <Anchor component={Link} to="/otvorene-prilike">
          Pogledaj otvorene prilike
        </Anchor>
      </Text>
    );
  } else {
    // prijave na završene prilike idu u povijest
    const aktivne: MojaPrijava[] = [];
    const povijest: MojaPrijava[] = [];
    for (const prijava of prijave) {
      if (prijava.status_prilike === "zavrseno") {
        povijest.push(prijava);
      } else {
        aktivne.push(prijava);
      }
    }

    sadrzaj = (
      <Stack gap="xl">
        <Stack gap="sm">
          <Title order={2}>Aktivne prijave</Title>
          {aktivne.length === 0 && <Text c="dimmed">Nemaš aktivnih prijava.</Text>}
          {aktivne.map((prijava) => (
            <KarticaPrijave key={prijava.id} prijava={prijava} onPovuci={povuci} />
          ))}
        </Stack>

        <Stack gap="sm">
          <Title order={2}>Povijest</Title>
          {povijest.length === 0 && <Text c="dimmed">Još nemaš prijava na završene prilike.</Text>}
          {povijest.map((prijava) => (
            <KarticaPrijave key={prijava.id} prijava={prijava} onPovuci={povuci} />
          ))}
        </Stack>
      </Stack>
    );
  }

  return (
    <>
      <HeaderTabs />
      <Container size="md" py="md">
        <Stack gap="lg">
          <Title order={1}>Moje prijave</Title>
          {sadrzaj}
        </Stack>
      </Container>
    </>
  );
}
