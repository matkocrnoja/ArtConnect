import {
    Badge,
    Button,
    Card,
    Flex,
    Group,
    Select,
    SimpleGrid,
    Stack,
    Text,
    TextInput,
    Title,
} from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";

// Samo vizual: nema dohvaćanja ni podataka. Kartice su predlošci koji pokazuju
// raspored, a filteri zasad ne rade ništa. Stranica prikazuje samo prilike sa
// statusom "otvoreno_za_prijave", pa filtera po statusu nema.
const BROJ_PREDLOZAKA = 6;

function KarticaPrilike() {
    return (
        <Card withBorder padding="lg" h="100%">
            <Stack gap="sm" h="100%">
                <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <Badge color="green" style={{ flexShrink: 0 }}>
                        Otvoreno za prijave
                    </Badge>
                    <Text size="xs" c="dimmed">
                        Organizator
                    </Text>
                </Group>

                <Title
                    order={3}
                    lineClamp={2}
                    style={{
                        minHeight:
                            "calc(2 * var(--mantine-h3-line-height) * var(--mantine-h3-font-size))",
                    }}
                >
                    Naziv prilike
                </Title>

                <Text size="sm">
                    <strong>Vrsta:</strong> /
                </Text>
                <Text size="sm">
                    <strong>Područje:</strong> /
                </Text>
                <Text size="sm">
                    <strong>Rok prijave:</strong> /
                </Text>
                <Text size="sm">
                    <strong>Početak događanja:</strong> /
                </Text>
                <Text size="sm" lineClamp={1}>
                    <strong>Lokacija:</strong> /
                </Text>

                <Flex direction="row" align="center" gap="sm" mt="auto">
                    <Button variant="light" flex={1}>
                        Pogledaj detalje
                    </Button>
                    <Button disabled flex={1}>
                        Prijavi se
                    </Button>
                </Flex>
            </Stack>
        </Card>
    );
}

export default function SvePrilike() {
    return (
        <>
            <HeaderTabs />
            <Stack p="md" pt={0}>
                <Title order={1}>Sve prilike</Title>

                <Group align="flex-end" grow wrap="wrap">
                    <TextInput
                        label="Pretraga"
                        placeholder="Pretraži po nazivu"
                        leftSection={<IconSearch size={16} stroke={1.5} />}
                    />
                    <Select label="Vrsta" placeholder="Sve vrste" data={[]} clearable />
                    <Select label="Područje" placeholder="Sva područja" data={[]} clearable />
                </Group>

                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
                    {Array.from({ length: BROJ_PREDLOZAKA }).map((_, index) => (
                        <KarticaPrilike key={index} />
                    ))}
                </SimpleGrid>
            </Stack>
        </>
    );
}