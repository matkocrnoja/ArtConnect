import { useEffect, useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Card,
  Center,
  Checkbox,
  FileInput,
  Group,
  Loader,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { Link } from "react-router-dom";
import { getPortfolio } from "../../api/portfolio";
import type { Artwork, DatotekaPrijave } from "../../api/types";
import { showError } from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

// Forma za novu prijavu i za dopunu prijave.
// Kod nove prijave početne vrijednosti su prazne, a kod dopune dolaze iz postojeće prijave.
interface PrijavaFormaProps {
  pocetnaDjela: string[];
  pocetnaPoruka: string;
  postojeceDatoteke: DatotekaPrijave[];
  tekstGumba: string;
  onPosalji: (
    djela: string[],
    poruka: string,
    noveDatoteke: File[],
    uklonjeneDatoteke: string[],
  ) => Promise<void>;
}

function oznakaDjela(djelo: Artwork): string {
  if (djelo.isPublic) {
    return djelo.title + " (javno)";
  }
  return djelo.title + " (privatno)";
}

export default function PrijavaForma(props: PrijavaFormaProps) {
  const [djelaPortfolija, setDjelaPortfolija] = useState<Artwork[] | null>(null);
  const [greskaUcitavanja, setGreskaUcitavanja] = useState(false);

  const [odabranaDjela, setOdabranaDjela] = useState<string[]>(props.pocetnaDjela);
  const [poruka, setPoruka] = useState(props.pocetnaPoruka);
  const [datoteke, setDatoteke] = useState<DatotekaPrijave[]>(props.postojeceDatoteke);
  const [uklonjeneDatoteke, setUklonjeneDatoteke] = useState<string[]>([]);
  const [noveDatoteke, setNoveDatoteke] = useState<File[]>([]);
  const [slanje, setSlanje] = useState(false);

  useEffect(() => {
    async function ucitajPortfolio() {
      try {
        const portfolio = await getPortfolio();
        setDjelaPortfolija(portfolio.artworks);
      } catch {
        setGreskaUcitavanja(true);
      }
    }

    ucitajPortfolio();
  }, []);

  function ukloniDatoteku(uklonjena: DatotekaPrijave) {
    const preostale: DatotekaPrijave[] = [];
    for (const datoteka of datoteke) {
      if (datoteka.id !== uklonjena.id) {
        preostale.push(datoteka);
      }
    }
    setDatoteke(preostale);

    const uklonjene = uklonjeneDatoteke.slice();
    uklonjene.push(uklonjena.id);
    setUklonjeneDatoteke(uklonjene);
  }

  async function posalji() {
    if (odabranaDjela.length === 0) {
      showError("Odaberi barem jedno djelo iz portfolija.");
      return;
    }

    setSlanje(true);
    try {
      await props.onPosalji(odabranaDjela, poruka, noveDatoteke, uklonjeneDatoteke);
    } catch (greska) {
      if (greska instanceof Error) {
        showError(greska.message);
      } else {
        showError("Slanje nije uspjelo.");
      }
    } finally {
      setSlanje(false);
    }
  }

  if (greskaUcitavanja) {
    return <Alert color="red">Portfolio nije moguće učitati. Osvježi stranicu.</Alert>;
  }

  if (djelaPortfolija === null) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    );
  }

  if (djelaPortfolija.length === 0) {
    return (
      <Alert>
        Nemaš nijedno djelo u portfoliju.{" "}
        <Anchor component={Link} to="/moj-portfolio">
          Dodaj djelo
        </Anchor>{" "}
        pa se prijavi.
      </Alert>
    );
  }

  return (
    <Stack gap="lg">
      <Card withBorder>
        <Checkbox.Group
          label="Djela iz portfolija"
          description="Odaberi barem jedno djelo. Organizator vidi i privatna djela koja odabereš."
          value={odabranaDjela}
          onChange={setOdabranaDjela}
        >
          <Stack gap="xs" mt="xs">
            {djelaPortfolija.map((djelo) => (
              <Checkbox key={djelo.id} value={djelo.id} label={oznakaDjela(djelo)} />
            ))}
          </Stack>
        </Checkbox.Group>
      </Card>

      <Textarea
        label="Poruka organizatoru"
        placeholder="Nije obavezno"
        autosize
        minRows={4}
        maxLength={2000}
        value={poruka}
        onChange={(event) => setPoruka(event.currentTarget.value)}
      />

      {datoteke.length > 0 && (
        <Stack gap="xs">
          <Text fw={500} size="sm">
            Postojeći privitci
          </Text>
          {datoteke.map((datoteka) => (
            <Group key={datoteka.id} justify="space-between">
              <Anchor href={datoteka.url} target="_blank" rel="noopener noreferrer">
                {datoteka.naziv_datoteke}
              </Anchor>
              <Button size="compact-sm" variant="light" color="red" onClick={() => ukloniDatoteku(datoteka)}>
                Ukloni
              </Button>
            </Group>
          ))}
        </Stack>
      )}

      <FileInput
        label="Privitci"
        placeholder="Odaberi datoteke (nije obavezno)"
        multiple
        clearable
        value={noveDatoteke}
        onChange={setNoveDatoteke}
      />

      <Button onClick={posalji} loading={slanje} w="fit-content">
        {props.tekstGumba}
      </Button>
    </Stack>
  );
}
