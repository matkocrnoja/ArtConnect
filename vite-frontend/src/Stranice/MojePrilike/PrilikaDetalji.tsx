import { useEffect, useState } from "react";
import { Alert, Center, Loader, Button, Stack, Container, Group, Text, Title } from "@mantine/core";
import { useParams, useNavigate } from "react-router-dom";
import {
  getOpportunity,
  getOpportunityTypes,
  getArtAreas,
  getWinners,
} from "../../api/opportunities";
import type { ArtArea, Opportunity, OpportunityType, Pobjednik } from "../../api/types";
import OpportunityView from "../../Komponente/Prilike/OpportunityView";
import { useMozdaKorisnik } from "../../context/KorisnikContext";

export default function PrilikaDetalji() {
  const { id } = useParams();
  const navigate = useNavigate();
  // null ako korisnik nije prijavljen (stranica je javna, vidi JavnaRuta)
  const korisnik = useMozdaKorisnik();

  const [prilika, setPrilika] = useState<Opportunity | null>(null);
  const [pobjednici, setPobjednici] = useState<Pobjednik[]>([]);
  const [vrste, setVrste] = useState<OpportunityType[]>([]);
  const [podrucja, setPodrucja] = useState<ArtArea[]>([]);
  const [ucitavanje, setUcitavanje] = useState(true);
  const [greska, setGreska] = useState("");

  useEffect(() => {
    if (!id) return; // prikazuje se greška ispod, bez dohvaćanja

    async function ucitaj() {
      try {
        setUcitavanje(true);
        setGreska("");

        const [podaciPrilike, podaciVrsta, podaciPodrucja] = await Promise.all([
          getOpportunity(id!),
          getOpportunityTypes(),
          getArtAreas(),
        ]);

        setPrilika(podaciPrilike);
        setVrste(podaciVrsta);
        setPodrucja(podaciPodrucja);

        if (podaciPrilike.status === "zavrseno") {
          setPobjednici(await getWinners(podaciPrilike.id));
        }
      } catch {
        setGreska("Došlo je do greške pri učitavanju prilike.");
      } finally {
        setUcitavanje(false);
      }
    }

    ucitaj();
  }, [id]);

  if (!id) {
    return (
      <Alert color="red" m="lg">
        Prilika nije pronađena.
      </Alert>
    );
  }

  if (ucitavanje) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    );
  }

  if (greska || !prilika) {
    return (
      <Alert color="red" m="lg">
        {greska || "Prilika nije pronađena."}
      </Alert>
    );
  }

  const vrsta = vrste.find((item) => item.sifra_vrste === prilika.sifra_vrste);
  const podrucje = podrucja.find(
    (item) => item.sifra_podrucja === prilika.sifra_podrucja,
  );

  if (!vrsta || !podrucje) {
    return (
      <Alert color="red" m="lg">
        Nije moguće pronaći vrstu ili područje ove prilike.
      </Alert>
    );
  }

  // umjetnik se može prijaviti na otvorenu priliku, a organizator prilike otvara njezine prijave
  let mozePrijaviti = false;
  let vlasnikPrilike = false;
  if (korisnik !== null) {
    if (korisnik.uloga === "umjetnik" && prilika.status === "otvoreno_za_prijave") {
      mozePrijaviti = true;
    }
    if (korisnik.uloga === "organizator" && korisnik.id === prilika.organizator_id) {
      vlasnikPrilike = true;
    }
  }

  const imenaPobjednika: string[] = [];
  for (const pobjednik of pobjednici) {
    imenaPobjednika.push(pobjednik.ime_prezime);
  }

  return (
    <Container size="md" py="xl">
      <Stack gap="md">
        <Group>
          <Button
            variant="light"
            color="gray"
            w="fit-content"
            onClick={() => navigate(-1)}
          >
            Povratak na prijašnju stranicu
          </Button>
          {mozePrijaviti && (
            <Button onClick={() => navigate(`/prilike/${prilika.id}/prijava`)}>
              Prijavi se
            </Button>
          )}
          {vlasnikPrilike && (
            <Button onClick={() => navigate(`/moje-prilike/${prilika.id}/prijave`)}>
              Prijave ({prilika.broj_prijava})
            </Button>
          )}
        </Group>

        {prilika.status === "zavrseno" && (
          <Alert color="green" title="Odabir je završen">
            <Title order={4}>Pobjednici</Title>
            {imenaPobjednika.length === 0 && <Text size="sm">Prilika nema pobjednika.</Text>}
            {imenaPobjednika.length > 0 && <Text size="sm">{imenaPobjednika.join(", ")}</Text>}
          </Alert>
        )}

        <OpportunityView opportunity={prilika} type={vrsta} area={podrucje} />
      </Stack>
    </Container>
  );
}