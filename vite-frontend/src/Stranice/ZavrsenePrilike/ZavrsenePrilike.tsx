import { useEffect, useState } from "react";
import {
  Alert,
  Anchor,
  Box,
  Card,
  Center,
  Container,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { Link } from "react-router-dom";
import { getFinishedOpportunities } from "../../api/opportunities";
import type { ZavrsenaPrilika } from "../../api/types";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import { useMozdaKorisnik } from "../../context/KorisnikContext";

// Javna stranica sa završenim prilikama i njihovim pobjednicima.

function formatirajDatum(datum: string): string {
  return new Date(datum).toLocaleDateString("hr-HR");
}

function KarticaZavrsenePrilike({ prilika }: { prilika: ZavrsenaPrilika }) {
  let dogadanje = formatirajDatum(prilika.pocetak_dogadanja);
  if (prilika.zavrsetak_dogadanja !== null) {
    dogadanje = dogadanje + " - " + formatirajDatum(prilika.zavrsetak_dogadanja);
  }

  const imenaPobjednika: string[] = [];
  for (const pobjednik of prilika.pobjednici) {
    imenaPobjednika.push(pobjednik.ime_prezime);
  }
  let pobjednici = "Prilika nema pobjednika.";
  if (imenaPobjednika.length > 0) {
    pobjednici = imenaPobjednika.join(", ");
  }

  return (
    <Card withBorder padding="lg" radius="md">
      <Stack gap="xs">
        <Title order={3}>
          <Anchor component={Link} to={"/prilike/" + prilika.id} inherit c="inherit">
            {prilika.naziv}
          </Anchor>
        </Title>
        <Text size="sm" c="dimmed">
          {prilika.naziv_organizacije}
        </Text>
        <Text size="sm">
          <strong>Događanje:</strong> {dogadanje}
        </Text>
        {prilika.mjesto !== null && (
          <Text size="sm">
            <strong>Mjesto:</strong> {prilika.mjesto}
          </Text>
        )}
        <Text size="sm">
          <strong>Pobjednici:</strong> {pobjednici}
        </Text>
      </Stack>
    </Card>
  );
}

export default function ZavrsenePrilike() {
  // null ako korisnik nije prijavljen (stranica je javna, vidi JavnaRuta)
  const korisnik = useMozdaKorisnik();

  const [prilike, setPrilike] = useState<ZavrsenaPrilika[] | null>(null);
  const [greska, setGreska] = useState(false);

  useEffect(() => {
    async function ucitajPrilike() {
      try {
        setPrilike(await getFinishedOpportunities());
      } catch {
        setGreska(true);
      }
    }

    ucitajPrilike();
  }, []);

  let sadrzaj;
  if (greska) {
    sadrzaj = <Alert color="red">Prilike nije moguće učitati. Osvježi stranicu.</Alert>;
  } else if (prilike === null) {
    sadrzaj = (
      <Center py="xl">
        <Loader />
      </Center>
    );
  } else if (prilike.length === 0) {
    sadrzaj = <Text c="dimmed">Još nema završenih prilika.</Text>;
  } else {
    sadrzaj = (
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        {prilike.map((prilika) => (
          <KarticaZavrsenePrilike key={prilika.id} prilika={prilika} />
        ))}
      </SimpleGrid>
    );
  }

  let zaglavlje = <HeaderTabs />;
  if (korisnik === null) {
    zaglavlje = (
      <Box bg="gray.0" py="sm" style={{ borderBottom: "1px solid var(--mantine-color-gray-2)" }}>
        <Container size="xl">
          <Link to="/">
            <img src="/images/logo.svg" alt="ArtConnect" style={{ height: 32, display: "block" }} />
          </Link>
        </Container>
      </Box>
    );
  }

  return (
    <>
      {zaglavlje}
      <Container size="xl" py="xl">
        <Stack gap="lg">
          <div>
            <Title order={1}>Završene prilike</Title>
            <Text c="dimmed" mt="xs">
              Prilike na kojima je odabir završen i njihovi pobjednici.{" "}
              <Anchor component={Link} to="/otvorene-prilike">
                Pogledaj otvorene prilike
              </Anchor>
            </Text>
          </div>
          {sadrzaj}
        </Stack>
      </Container>
    </>
  );
}
