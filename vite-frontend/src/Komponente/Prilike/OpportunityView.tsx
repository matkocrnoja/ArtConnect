import { Anchor, Badge, Card, Container, Stack, Text, Title } from "@mantine/core";
import type {
  ArtArea,
  Opportunity,
  OpportunityType,
} from "../../api/types";
import MarkdownView from "./MarkdownView";
import LocationMap from "./LocationMap";

interface OpportunityViewProps {
  opportunity: Opportunity;
  type: OpportunityType;
  area: ArtArea;
}

function formatDatum(datum: string) {
  return new Intl.DateTimeFormat("hr-HR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(datum));
}

export default function OpportunityView({
  opportunity,
  type,
  area,
}: OpportunityViewProps) {
  return (
    <Container size="md" py="xl">
      <Stack gap="lg">
        <div>
          <Badge mb="sm">{type.naziv_vrste}</Badge>
          <Title order={1}>{opportunity.naziv}</Title>
          <Text c="dimmed" mt="xs">
            Područje umjetnosti: {area.naziv_podrucja}
          </Text>
        </div>

        <Card withBorder>
          <Stack gap="sm">
            <div>
              <Text fw={600}>Rok za prijavu</Text>
              <Text>{formatDatum(opportunity.prijave_do)}</Text>
            </div>

            <div>
              <Text fw={600}>Početak događanja</Text>
              <Text>{formatDatum(opportunity.pocetak_dogadanja)}</Text>
            </div>

            {opportunity.zavrsetak_dogadanja && (
              <div>
                <Text fw={600}>Završetak događanja</Text>
                <Text>{formatDatum(opportunity.zavrsetak_dogadanja)}</Text>
              </div>
            )}
          </Stack>
        </Card>

        <section>
          <Title order={2} size="h3" mb="sm">
            Opis prilike
          </Title>
          <MarkdownView content={opportunity.markdown_opis} />
        </section>

        {opportunity.datoteke.length > 0 && (
          <section>
            <Title order={2} size="h3" mb="sm">
              Privici
            </Title>
            <Stack gap="xs">
              {opportunity.datoteke.map((file) => (
                <Anchor
                  key={file.id}
                  href={file.url}
                  download={file.naziv_datoteke}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {file.naziv_datoteke}
                </Anchor>
              ))}
            </Stack>
          </section>
        )}

        {(opportunity.mjesto || opportunity.adresa) && (
          <section>
            <Title order={2} size="h3" mb="sm">
              Lokacija
            </Title>
            {opportunity.mjesto && <Text>{opportunity.mjesto}</Text>}
            {opportunity.adresa && (
              <>
                <Text mb="sm">{opportunity.adresa}</Text>
                <LocationMap
                  adresa={opportunity.adresa}
                  koordinate={
                    opportunity.geo_sirina !== null &&
                    opportunity.geo_duzina !== null
                      ? {
                          lat: opportunity.geo_sirina,
                          lng: opportunity.geo_duzina,
                        }
                      : undefined
                  }
                />
              </>
            )}
          </section>
        )}
      </Stack>
    </Container>
  );
}
