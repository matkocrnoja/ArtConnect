import { useEffect, useState } from "react";
import { Alert, Center, Container, Loader, Stack, Text, Title } from "@mantine/core";
import { useNavigate, useParams } from "react-router-dom";
import { getOpportunity } from "../../api/opportunities";
import { predajPrijavu } from "../../api/prijave";
import type { Opportunity } from "../../api/types";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import PrijavaForma from "../../Komponente/Prijave/PrijavaForma";
import { formatirajDatum } from "../../Komponente/Prijave/datum";
import { showSuccess } from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

export default function NovaPrijava() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [prilika, setPrilika] = useState<Opportunity | null>(null);
  const [greska, setGreska] = useState(false);

  useEffect(() => {
    if (id === undefined) {
      return;
    }
    const prilikaId = id;

    async function ucitajPriliku() {
      try {
        setPrilika(await getOpportunity(prilikaId));
      } catch {
        setGreska(true);
      }
    }

    ucitajPriliku();
  }, [id]);

  async function posalji(djela: string[], poruka: string, noveDatoteke: File[]) {
    if (prilika === null) {
      return;
    }
    await predajPrijavu(prilika.id, djela, poruka, noveDatoteke);
    showSuccess("Prijava je poslana.");
    navigate("/moje-prijave");
  }

  let sadrzaj;
  if (greska) {
    sadrzaj = <Alert color="red">Prilika nije pronađena.</Alert>;
  } else if (prilika === null) {
    sadrzaj = (
      <Center py="xl">
        <Loader />
      </Center>
    );
  } else if (prilika.status !== "otvoreno_za_prijave") {
    sadrzaj = <Alert color="orange">Prijave na ovu priliku nisu otvorene.</Alert>;
  } else {
    sadrzaj = (
      <Stack gap="lg">
        <div>
          <Title order={2}>{prilika.naziv}</Title>
          <Text c="dimmed">Rok prijave: {formatirajDatum(prilika.prijave_do)}</Text>
        </div>
        <PrijavaForma
          pocetnaDjela={[]}
          pocetnaPoruka=""
          postojeceDatoteke={[]}
          tekstGumba="Pošalji prijavu"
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
          <Title order={1}>Prijava na priliku</Title>
          {sadrzaj}
        </Stack>
      </Container>
    </>
  );
}
