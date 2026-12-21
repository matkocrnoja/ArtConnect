import { useEffect, useState } from "react";
import { Alert, Center, Container, Loader, Stack, Text, Title } from "@mantine/core";
import { useNavigate, useParams } from "react-router-dom";
import { dopuniPrijavu, getPrijava } from "../../api/prijave";
import type { PrijavaDetalji } from "../../api/types";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import PrijavaForma from "../../Komponente/Prijave/PrijavaForma";
import { showSuccess } from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

// poruka zahtjeva na koji umjetnik još nije odgovorio
function porukaOtvorenogZahtjeva(prijava: PrijavaDetalji): string {
  for (const zahtjev of prijava.zahtjevi_za_dopunu) {
    if (zahtjev.trenutak_dopune === null) {
      return zahtjev.poruka;
    }
  }
  return "";
}

export default function DopunaPrijave() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [prijava, setPrijava] = useState<PrijavaDetalji | null>(null);
  const [greska, setGreska] = useState(false);

  useEffect(() => {
    if (id === undefined) {
      return;
    }
    const prijavaId = id;

    async function ucitajPrijavu() {
      try {
        setPrijava(await getPrijava(prijavaId));
      } catch {
        setGreska(true);
      }
    }

    ucitajPrijavu();
  }, [id]);

  async function posalji(djela: string[], poruka: string, noveDatoteke: File[], uklonjeneDatoteke: string[]) {
    if (prijava === null) {
      return;
    }
    await dopuniPrijavu(prijava.id, djela, poruka, noveDatoteke, uklonjeneDatoteke);
    showSuccess("Dopuna je poslana.");
    navigate("/moje-prijave");
  }

  let sadrzaj;
  if (greska) {
    sadrzaj = <Alert color="red">Prijava nije pronađena.</Alert>;
  } else if (prijava === null) {
    sadrzaj = (
      <Center py="xl">
        <Loader />
      </Center>
    );
  } else if (prijava.status !== "potrebna_dopuna") {
    sadrzaj = <Alert>Ova prijava trenutno ne treba dopunu.</Alert>;
  } else {
    const pocetnaDjela: string[] = [];
    for (const djelo of prijava.djela) {
      pocetnaDjela.push(djelo.id);
    }

    let pocetnaPoruka = "";
    if (prijava.poruka !== null) {
      pocetnaPoruka = prijava.poruka;
    }

    sadrzaj = (
      <Stack gap="lg">
        <Title order={2}>{prijava.naziv_prilike}</Title>
        <Alert color="orange" title="Poruka organizatora">
          <Text size="sm">{porukaOtvorenogZahtjeva(prijava)}</Text>
        </Alert>
        <PrijavaForma
          pocetnaDjela={pocetnaDjela}
          pocetnaPoruka={pocetnaPoruka}
          postojeceDatoteke={prijava.datoteke}
          tekstGumba="Pošalji dopunu"
          onPosalji={posalji}
        />
      </Stack>
    );
  }

  return (
    <>
      <HeaderTabs />
      <Container size="md" py="md">
        <Stack gap="lg">
          <Title order={1}>Dopuna prijave</Title>
          {sadrzaj}
        </Stack>
      </Container>
    </>
  );
}
