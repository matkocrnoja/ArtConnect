import {
    ActionIcon,
    Alert,
    Anchor,
    Badge,
    Box,
    Button,
    Card,
    Center,
    Container,
    Grid,
    Group,
    Loader,
    Select,
    SimpleGrid,
    Stack,
    Text,
    TextInput,
    Title,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import {
    IconArrowDown,
    IconArrowUp,
    IconBuilding,
    IconCalendarDue,
    IconCalendarEvent,
    IconInfoCircle,
    IconMapPin,
    IconSearch,
} from "@tabler/icons-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getArtAreas, getOpenOpportunities, getOpportunityTypes } from "../../api/opportunities";
import { getMojePrijave } from "../../api/prijave";
import type { ArtArea, OpenOpportunity, OpportunityType } from "../../api/types";
import GumbSObjasnjenjem from "../../Komponente/GumbSObjasnjenjem";
import HeaderTabs from "../../Komponente/HeaderTabs/HeaderTabs";
import { useMozdaKorisnik } from "../../context/KorisnikContext";

// Javna stranica s prilikama koje su otvorene za prijave.
// Pretraga, filteri i poredak šalju se backendu.

const POREDAK = [
    { value: "prijave_do", label: "Rok prijave" },
    { value: "pocetak_dogadanja", label: "Početak događanja" },
    { value: "trenutak_objave", label: "Datum objave" },
];

function formatirajDatum(datum: string) {
    return new Date(datum).toLocaleDateString("hr-HR");
}

function formatirajDatumIVrijeme(datum: string) {
    return new Date(datum).toLocaleString("hr-HR", { dateStyle: "medium", timeStyle: "short" });
}

function RedakPodatka({ ikona, oznaka, children }: { ikona: ReactNode; oznaka: string; children: ReactNode }) {
    return (
        <Group gap="xs" wrap="nowrap">
            {ikona}
            <Text size="sm" lineClamp={1}>
                <Text component="span" size="sm" c="dimmed">
                    {oznaka}:
                </Text>{" "}
                {children}
            </Text>
        </Group>
    );
}

interface KarticaPrilikeProps {
    prilika: OpenOpportunity;
    nazivVrste: string;
    nazivPodrucja: string;
    uloga: string | null; // null = korisnik nije prijavljen
    vecPrijavljen: boolean;
}

function KarticaPrilike({ prilika, nazivVrste, nazivPodrucja, uloga, vecPrijavljen }: KarticaPrilikeProps) {
    const navigate = useNavigate();

    // gumb "Prijavi se" vide umjetnici i neprijavljeni, a organizatori ga ne vide
    const prikaziPrijavu = uloga === null || uloga === "umjetnik";
    let razlogZaPrijavu: string | null = "Za prijavu na priliku potreban je račun umjetnika.";
    let tekstPrijave = "Prijavi se";
    if (uloga === "umjetnik") {
        razlogZaPrijavu = null;
        if (vecPrijavljen) {
            razlogZaPrijavu = "Već si se prijavio/la na ovu priliku.";
            tekstPrijave = "Prijavljeno";
        }
    }

    let dogadanje = formatirajDatum(prilika.pocetak_dogadanja);
    if (prilika.zavrsetak_dogadanja) {
        dogadanje += " - " + formatirajDatum(prilika.zavrsetak_dogadanja);
    }

    let lokacija = "nije navedena";
    if (prilika.mjesto && prilika.adresa) {
        lokacija = prilika.mjesto + ", " + prilika.adresa;
    } else if (prilika.mjesto) {
        lokacija = prilika.mjesto;
    } else if (prilika.adresa) {
        lokacija = prilika.adresa;
    }

    return (
        <Card withBorder padding="lg" radius="md" h="100%">
            <Stack gap="md" h="100%">
                <Group gap="xs">
                    <Badge variant="light">{nazivVrste}</Badge>
                    <Badge variant="outline" color="gray">
                        {nazivPodrucja}
                    </Badge>
                </Group>

                <div>
                    {/* naslov je uvijek visok dva retka da kartice budu poravnate */}
                    <Title
                        order={3}
                        lineClamp={2}
                        style={{ minHeight: "calc(2 * var(--mantine-h3-line-height) * var(--mantine-h3-font-size))" }}
                    >
                        <Anchor component={Link} to={`/prilike/${prilika.id}`} inherit c="inherit">
                            {prilika.naziv}
                        </Anchor>
                    </Title>
                    <Group gap={6} mt={4} wrap="nowrap">
                        <IconBuilding size={14} stroke={1.5} />
                        <Text size="sm" c="dimmed" truncate="end">
                            {prilika.naziv_organizacije}
                        </Text>
                    </Group>
                </div>

                <Stack gap={6}>
                    <RedakPodatka ikona={<IconCalendarDue size={16} stroke={1.5} />} oznaka="Rok prijave">
                        {formatirajDatumIVrijeme(prilika.prijave_do)}
                    </RedakPodatka>
                    <RedakPodatka ikona={<IconCalendarEvent size={16} stroke={1.5} />} oznaka="Događanje">
                        {dogadanje}
                    </RedakPodatka>
                    <RedakPodatka ikona={<IconMapPin size={16} stroke={1.5} />} oznaka="Lokacija">
                        {lokacija}
                    </RedakPodatka>
                </Stack>

                <Group grow mt="auto">
                    <Button variant="light" onClick={() => navigate(`/prilike/${prilika.id}`)}>
                        Pogledaj detalje
                    </Button>
                    {prikaziPrijavu && (
                        <GumbSObjasnjenjem
                            razlogOnemogucenja={razlogZaPrijavu}
                            onClick={() => navigate(`/prilike/${prilika.id}/prijava`)}
                        >
                            {tekstPrijave}
                        </GumbSObjasnjenjem>
                    )}
                </Group>
            </Stack>
        </Card>
    );
}

export default function OtvorenePrilike() {
    // null ako korisnik nije prijavljen (stranica je javna, vidi JavnaRuta)
    const korisnik = useMozdaKorisnik();
    const uloga = korisnik ? korisnik.uloga : null;

    const [prilike, setPrilike] = useState<OpenOpportunity[]>([]);
    const [vrste, setVrste] = useState<OpportunityType[]>([]);
    const [podrucja, setPodrucja] = useState<ArtArea[]>([]);
    const [ucitavanje, setUcitavanje] = useState(true);
    const [greska, setGreska] = useState(false);

    // filteri
    const [pretraga, setPretraga] = useState("");
    const [vrsta, setVrsta] = useState<string | null>(null);
    const [podrucje, setPodrucje] = useState<string | null>(null);

    // poredak: polje po kojem se slaže i smjer ("asc" uzlazno, "desc" silazno)
    const [poredaj, setPoredaj] = useState("prijave_do");
    const [smjer, setSmjer] = useState("asc");

    // pretraga se šalje tek kad korisnik prestane tipkati, a ne nakon svakog slova
    const [odgodenaPretraga] = useDebouncedValue(pretraga, 400);

    // id-evi prilika na koje se umjetnik već prijavio, da im gumb bude onemogućen
    const [prijavljenePrilike, setPrijavljenePrilike] = useState<string[]>([]);

    useEffect(() => {
        if (uloga !== "umjetnik") {
            return;
        }

        async function ucitajMojePrijave() {
            try {
                const prijave = await getMojePrijave();
                const idevi: string[] = [];
                for (const prijava of prijave) {
                    idevi.push(prijava.prilika_id);
                }
                setPrijavljenePrilike(idevi);
            } catch {
                // bez popisa gumb ostaje dostupan, a backend svejedno odbija ponovnu prijavu
            }
        }

        ucitajMojePrijave();
    }, [uloga]);

    // vrste i područja za izbornike i nazive na karticama, dohvaćaju se samo jednom
    useEffect(() => {
        async function ucitajIzbornike() {
            try {
                setVrste(await getOpportunityTypes());
                setPodrucja(await getArtAreas());
            } catch {
                setGreska(true);
            }
        }

        ucitajIzbornike();
    }, []);

    // prilike se ponovno dohvaćaju svaki put kad se promijeni neki filter ili poredak
    useEffect(() => {
        async function ucitajPrilike() {
            try {
                setPrilike(await getOpenOpportunities(odgodenaPretraga.trim(), vrsta, podrucje, poredaj, smjer));
                setGreska(false);
            } catch {
                setGreska(true);
            } finally {
                setUcitavanje(false);
            }
        }

        ucitajPrilike();
    }, [odgodenaPretraga, vrsta, podrucje, poredaj, smjer]);

    function promijeniSmjer() {
        if (smjer === "asc") {
            setSmjer("desc");
        } else {
            setSmjer("asc");
        }
    }

    function nazivVrste(sifra: string) {
        const pronadena = vrste.find((v) => v.sifra_vrste === sifra);
        return pronadena ? pronadena.naziv_vrste : "Ostalo";
    }

    function nazivPodrucja(sifra: string) {
        const pronadeno = podrucja.find((p) => p.sifra_podrucja === sifra);
        return pronadeno ? pronadeno.naziv_podrucja : "Ostalo";
    }

    const filtriranje = pretraga !== "" || vrsta !== null || podrucje !== null;

    let sadrzaj;
    if (ucitavanje) {
        sadrzaj = (
            <Center py="xl">
                <Loader />
            </Center>
        );
    } else if (greska) {
        sadrzaj = (
            <Alert color="red" variant="light" title="Prilike nije moguće učitati">
                Provjeri vezu s internetom i osvježi stranicu.
            </Alert>
        );
    } else if (prilike.length === 0) {
        sadrzaj = (
            <Card withBorder padding="xl" radius="md">
                <Stack align="center" gap="xs">
                    <Title order={3}>
                        {filtriranje ? "Nema prilika za odabrane filtre" : "Trenutno nema otvorenih prilika"}
                    </Title>
                    <Text c="dimmed" ta="center">
                        {filtriranje
                            ? "Pokušaj s drugim pojmom ili makni neki od filtera."
                            : "Nove prilike prikazat ćemo ovdje čim ih organizatori objave."}
                    </Text>
                </Stack>
            </Card>
        );
    } else {
        sadrzaj = (
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
                {prilike.map((prilika) => (
                    <KarticaPrilike
                        key={prilika.id}
                        prilika={prilika}
                        nazivVrste={nazivVrste(prilika.sifra_vrste)}
                        nazivPodrucja={nazivPodrucja(prilika.sifra_podrucja)}
                        uloga={uloga}
                        vecPrijavljen={prijavljenePrilike.includes(prilika.id)}
                    />
                ))}
            </SimpleGrid>
        );
    }

    return (
        <>
        {/* prijavljeni korisnik dobiva svoje zaglavlje s tabovima, a ostali samo logo koji vodi na početnu */}
        {korisnik ? (
            <HeaderTabs />
        ) : (
            <Box bg="gray.0" py="sm" style={{ borderBottom: "1px solid var(--mantine-color-gray-2)" }}>
                <Container size="xl">
                    <Link to="/">
                        <img src="/images/logo.svg" alt="ArtConnect" style={{ height: 32, display: "block" }} />
                    </Link>
                </Container>
            </Box>
        )}

        <Container size="xl" py="xl">
            <Stack gap="lg">
                <div>
                    <Title order={1}>Otvorene prilike</Title>
                    <Text c="dimmed" mt="xs">
                        Natječaji, izložbe, rezidencije i druge umjetničke prilike otvorene za prijave.{" "}
                        <Anchor component={Link} to="/zavrsene-prilike">
                            Pogledaj završene prilike i pobjednike
                        </Anchor>
                    </Text>
                </div>

                {/* poziv na prijavu i registraciju samo za neprijavljene */}
                {!korisnik && (
                    <Alert variant="light" icon={<IconInfoCircle />}>
                        <Group justify="space-between" gap="sm">
                            <Text size="sm">
                                Pregledavanje je slobodno. Za prijavu na priliku potreban je račun umjetnika.
                            </Text>
                            <Group gap="xs">
                                <Button component={Link} to="/prijava" size="xs">
                                    Prijava
                                </Button>
                                <Button component={Link} to="/registracija" size="xs" variant="default">
                                    Registracija
                                </Button>
                            </Group>
                        </Group>
                    </Alert>
                )}

                <Card withBorder padding="md" radius="md">
                    <Grid align="flex-end">
                        <Grid.Col span={{ base: 12, md: 5 }}>
                            <TextInput
                                label="Pretraga"
                                placeholder="Pretraži po nazivu ili organizatoru"
                                leftSection={<IconSearch size={16} stroke={1.5} />}
                                value={pretraga}
                                onChange={(event) => setPretraga(event.currentTarget.value)}
                            />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4, md: 2 }}>
                            <Select
                                label="Vrsta"
                                placeholder="Sve vrste"
                                data={vrste.map((v) => ({ value: v.sifra_vrste, label: v.naziv_vrste }))}
                                value={vrsta}
                                onChange={setVrsta}
                                clearable
                            />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4, md: 2 }}>
                            <Select
                                label="Područje"
                                placeholder="Sva područja"
                                data={podrucja.map((p) => ({ value: p.sifra_podrucja, label: p.naziv_podrucja }))}
                                value={podrucje}
                                onChange={setPodrucje}
                                clearable
                            />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4, md: 3 }}>
                            <Group gap="xs" align="flex-end" wrap="nowrap">
                                <Select
                                    label="Poredaj po"
                                    data={POREDAK}
                                    value={poredaj}
                                    onChange={(value) => setPoredaj(value ?? "prijave_do")}
                                    allowDeselect={false}
                                    style={{ flex: 1 }}
                                />
                                {/* strelica mijenja smjer: gore je uzlazno, dolje silazno */}
                                <ActionIcon
                                    variant="default"
                                    size="input-sm"
                                    onClick={promijeniSmjer}
                                    title={smjer === "asc" ? "Uzlazno" : "Silazno"}
                                >
                                    {smjer === "asc" ? <IconArrowUp size={18} /> : <IconArrowDown size={18} />}
                                </ActionIcon>
                            </Group>
                        </Grid.Col>
                    </Grid>
                </Card>

                {sadrzaj}
            </Stack>
        </Container>
        </>
    );
}