import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Button,
  Code,
  FileInput,
  Group,
  Input,
  Loader,
  Paper,
  Select,
  Stack,
  Tabs,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import { DateTimePicker } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { modals } from "@mantine/modals";
import { IconX } from "@tabler/icons-react";

import {
  createOpportunity,
  publishOpportunity,
  updateOpportunity,
  getOpportunityTypes,
  getArtAreas,
} from "../../api/opportunities";

import type {
  Opportunity,
  OpportunityInput,
  OpportunityType,
  ArtArea,
} from "../../api/types";

import { usePostavkeMedia } from "../../context/KorisnikContext";
import {
  geocodeAddress,
  type GeokodiranaAdresa,
  type Koordinate,
} from "../../maps/geocode";
import MarkdownView from "./MarkdownView";
import LocationMap from "./LocationMap";
import GumbSObjasnjenjem from "../GumbSObjasnjenjem";

import {
  showError,
  showSuccess,
} from "../../KorisnickeNotifikacije/KorisnickeNotifikacije";

type OpportunityFormProps = {
  mode: "create" | "edit";
  opportunity?: Opportunity;
  onCancel: () => void;
};

// Polja forme nose nazive stupaca tablice prilike; datumi su ISO stringovi
// ("" = nije odabrano).
type FormValues = {
  naziv: string;
  sifra_vrste: string;
  sifra_podrucja: string;
  markdown_opis: string;
  prijave_do: string;
  pocetak_dogadanja: string;
  zavrsetak_dogadanja: string;
  mjesto: string;
  adresa: string;
};

// Stanje provjere adrese:
// - "ok": adresa je prazna, provjerena ili nepromijenjena (spremljena adresa se ne geokodira ponovno)
// - "nepotvrdeno": tekst je promijenjen nakon zadnje provjere
// - "provjera": geokodiranje je u tijeku
// - "greska": geokoder nije prepoznao adresu ili nije dostupan
type StanjeAdrese = "ok" | "nepotvrdeno" | "provjera" | "greska";

const PORUKA_NEPREPOZNATA_ADRESA = "Adresa nije prepoznata. Ispravi je ili ukloni.";
const PORUKA_GEOKODER_NEDOSTUPAN =
  "Provjera adrese trenutno nije moguća. Pokušaj ponovno ili ukloni adresu.";

// Adresa i koordinate koje se spremaju u prilike (adresa, geo_sirina, geo_duzina).
type ProvjerenaAdresa = {
  adresa: string; // "" = bez adrese
  koordinate: Koordinate | null;
};

function datumUISO(vrijednost: Date | string | null): string {
  if (!vrijednost) return "";

  const datum = vrijednost instanceof Date ? vrijednost : new Date(vrijednost);

  return Number.isNaN(datum.getTime()) ? "" : datum.toISOString();
}

function datumUFormu(vrijednost: string | null): Date | null {
  if (!vrijednost) return null;

  const datum = new Date(vrijednost);

  return Number.isNaN(datum.getTime()) ? null : datum;
}

export default function OpportunityForm({
  mode,
  opportunity,
  onCancel,
}: OpportunityFormProps) {
  const postavkeMedia = usePostavkeMedia();

  const [vrste, setVrste] = useState<OpportunityType[]>([]);
  const [podrucja, setPodrucja] = useState<ArtArea[]>([]);

  const [ucitavanje, setUcitavanje] = useState(true);
  const [spremanje, setSpremanje] = useState(false);

  const [datoteke, setDatoteke] = useState<File[]>([]);
  const [uklonjeniIdjevi, setUklonjeniIdjevi] = useState<string[]>([]);
  const [greskaDatoteka, setGreskaDatoteka] = useState<string | null>(null);

  const [kartica, setKartica] = useState<string | null>("uredivanje");

  // Početno "ok": nova prilika nema adresu, a spremljena adresa je već provjerena.
  const [stanjeAdrese, postaviStanjeAdrese] = useState<StanjeAdrese>("ok");
  const [porukaAdrese, setPorukaAdrese] = useState(PORUKA_NEPREPOZNATA_ADRESA);
  // Rezultat geokodiranja nove adrese; null dok adresa nije (ponovno) provjerena.
  const [lokacija, setLokacija] = useState<GeokodiranaAdresa | null>(null);

  // Koordinate spremljene uz priliku; vrijede dok se adresa ne promijeni.
  const spremljeneKoordinate: Koordinate | null =
    opportunity?.geo_sirina != null && opportunity.geo_duzina != null
      ? { lat: opportunity.geo_sirina, lng: opportunity.geo_duzina }
      : null;
  // Broj zadnjeg upita geokoderu; odgovor starijeg upita se zanemaruje.
  const zadnjiUpitAdrese = useRef(0);

  const pocetneVrijednosti: FormValues = {
    naziv: "",
    sifra_vrste: "",
    sifra_podrucja: "",
    markdown_opis: "",
    prijave_do: "",
    pocetak_dogadanja: "",
    zavrsetak_dogadanja: "",
    mjesto: "",
    adresa: "",
  };

  const form = useForm<FormValues>({
    initialValues: pocetneVrijednosti,

    validate: {
      naziv: (value) => (!value.trim() ? "Unesi naslov prilike." : null),

      sifra_vrste: (value) => (value ? null : "Odaberi vrstu prilike."),

      sifra_podrucja: (value) => (value ? null : "Odaberi umjetničko područje."),

      markdown_opis: (value) => (!value.trim() ? "Unesi opis prilike." : null),

      prijave_do: (value) => {
        if (!value) {
          return "Odaberi rok prijave.";
        }

        if (mode === "create" && new Date(value) <= new Date()) {
          return "Rok prijave mora biti u budućnosti.";
        }

        if (
          mode === "edit" &&
          opportunity &&
          opportunity.status === "otvoreno_za_prijave" &&
          formIsRokPromijenjen() &&
          new Date(value) <= new Date(opportunity.prijave_do)
        ) {
          return "Rok prijave može se samo produžiti.";
        }

        return null;
      },

      pocetak_dogadanja: (value, values) => {
        if (!value) {
          return "Odaberi početak događanja.";
        }

        if (
          values.prijave_do &&
          new Date(value) < new Date(values.prijave_do)
        ) {
          return "Događanje ne može početi prije roka prijave.";
        }

        return null;
      },

      zavrsetak_dogadanja: (value, values) => {
        if (
          value &&
          values.pocetak_dogadanja &&
          new Date(value) < new Date(values.pocetak_dogadanja)
        ) {
          return "Završetak ne može biti prije početka događanja.";
        }

        return null;
      },
    },
  });

  function formIsRokPromijenjen() {
    return form.isDirty("prijave_do");
  }

  useEffect(() => {
    let aktivno = true;

    async function ucitajPodatke() {
      try {
        const [dohvaceneVrste, dohvacenaPodrucja] = await Promise.all([
          getOpportunityTypes(),
          getArtAreas(),
        ]);

        if (aktivno) {
          setVrste(dohvaceneVrste);
          setPodrucja(dohvacenaPodrucja);
        }
      } catch (error) {
        if (aktivno) {
          showError(
            error instanceof Error
              ? error.message
              : "Nije moguće učitati vrste i područja.",
          );
        }
      } finally {
        if (aktivno) {
          setUcitavanje(false);
        }
      }
    }

    void ucitajPodatke();

    return () => {
      aktivno = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== "edit" || !opportunity) return;

    const vrijednosti: FormValues = {
      naziv: opportunity.naziv,
      sifra_vrste: opportunity.sifra_vrste,
      sifra_podrucja: opportunity.sifra_podrucja,
      markdown_opis: opportunity.markdown_opis,
      prijave_do: opportunity.prijave_do,
      pocetak_dogadanja: opportunity.pocetak_dogadanja,
      zavrsetak_dogadanja: opportunity.zavrsetak_dogadanja ?? "",
      mjesto: opportunity.mjesto ?? "",
      adresa: opportunity.adresa ?? "",
    };

    form.setValues(vrijednosti);
    form.resetDirty(vrijednosti);
    form.clearErrors();
  }, [mode, opportunity]);

  const postojeciPrivitci =
    opportunity?.datoteke.filter(
      (datoteka) => !uklonjeniIdjevi.includes(datoteka.id),
    ) ?? [];

  const ukupanBrojPrivitaka = postojeciPrivitci.length + datoteke.length;

  const maksimalanBroj = postavkeMedia?.max_br_privitaka ?? 0;

  function dodajDatoteke(noveDatoteke: File[] | null) {
    if (!noveDatoteke || !postavkeMedia) return;

    setGreskaDatoteka(null);

    const prihvacene: File[] = [];
    const odbijene: string[] = [];

    const maksimalnaVelicina =
      postavkeMedia.max_velicina_datoteke_mb * 1024 * 1024;

    for (const datoteka of noveDatoteke) {
      if (!postavkeMedia.mime_types.includes(datoteka.type)) {
        odbijene.push(`${datoteka.name}: tip datoteke nije dopušten.`);
        continue;
      }

      if (datoteka.size > maksimalnaVelicina) {
        odbijene.push(`${datoteka.name}: datoteka je prevelika.`);
        continue;
      }

      if (
        postojeciPrivitci.length + datoteke.length + prihvacene.length >=
        maksimalanBroj
      ) {
        odbijene.push(
          `${datoteka.name}: dosegnut je maksimalan broj privitaka.`,
        );
        continue;
      }

      prihvacene.push(datoteka);
    }

    if (prihvacene.length > 0) {
      setDatoteke((trenutne) => [...trenutne, ...prihvacene]);
    }

    if (odbijene.length > 0) {
      setGreskaDatoteka(odbijene.join(" "));
    }
  }

  function ukloniNovuDatoteku(index: number) {
    setDatoteke((trenutne) => trenutne.filter((_, i) => i !== index));
  }

  function ukloniPostojecuDatoteku(id: string) {
    setUklonjeniIdjevi((trenutni) => [...trenutni, id]);
  }

  // Svaka promjena teksta poništava prethodnu provjeru adrese.
  function promijeniAdresu(vrijednost: string) {
    zadnjiUpitAdrese.current += 1;
    form.setFieldValue("adresa", vrijednost);
    form.clearFieldError("adresa");
    setLokacija(null);
    postaviStanjeAdrese("nepotvrdeno");
  }

  function postaviGreskuAdrese(poruka: string) {
    setLokacija(null);
    setPorukaAdrese(poruka);
    postaviStanjeAdrese("greska");
    form.setFieldError("adresa", poruka);
  }

  // Geokodira adresu. Vraća adresu (formatiranu) i koordinate za spremanje, ili null ako
  // adresa nije prepoznata, geokoder nije dostupan ili je adresa u međuvremenu promijenjena.
  async function provjeriAdresu(tekst: string): Promise<ProvjerenaAdresa | null> {
    const upit = ++zadnjiUpitAdrese.current;
    const adresa = tekst.trim();

    if (!adresa) {
      setLokacija(null);
      postaviStanjeAdrese("ok");
      form.clearFieldError("adresa");
      return { adresa: "", koordinate: null };
    }

    postaviStanjeAdrese("provjera");

    let rezultat: GeokodiranaAdresa | null;
    try {
      rezultat = await geocodeAddress(adresa);
    } catch {
      if (upit === zadnjiUpitAdrese.current) {
        postaviGreskuAdrese(PORUKA_GEOKODER_NEDOSTUPAN);
      }
      return null;
    }

    if (upit !== zadnjiUpitAdrese.current) return null;

    if (!rezultat) {
      postaviGreskuAdrese(PORUKA_NEPREPOZNATA_ADRESA);
      return null;
    }

    setLokacija(rezultat);
    postaviStanjeAdrese("ok");
    form.setFieldValue("adresa", rezultat.adresa);
    form.clearFieldError("adresa");
    return {
      adresa: rezultat.adresa,
      koordinate: { lat: rezultat.lat, lng: rezultat.lng },
    };
  }

  // Koordinate trenutne adrese: upravo geokodirane, ili spremljene ako adresa nije mijenjana.
  const koordinateAdrese: Koordinate | null =
    stanjeAdrese === "ok" && form.values.adresa.trim()
      ? lokacija ?? spremljeneKoordinate
      : null;

  // Formular se otvara samo u statusima priprema i otvoreno_za_prijave
  // (vidi razlogZabraneUredivanja); dok su prijave otvorene, rok se može samo produžiti.
  const rokJeZaProduzenje =
    mode === "edit" &&
    opportunity &&
    opportunity.status === "otvoreno_za_prijave";

  const opisRoka = rokJeZaProduzenje ? "Rok se može samo produžiti." : undefined;

  // null = prilika se može objaviti; inače razlog za onemogućen gumb "Objavi".
  const razlogZaObjavu: string | null =
    mode === "create" || !opportunity
      ? "Priliku možeš objaviti nakon što je stvoriš."
      : opportunity.status !== "priprema"
        ? "Prilika je već objavljena."
        : ucitavanje
          ? "Učitavanje..."
          : null;

  // objavi = true: nakon spremanja promjena prilika se objavljuje
  // (priprema -> otvoreno_za_prijave).
  async function spremiPriliku(vrijednosti: FormValues, objavi = false) {
    if (mode === "edit" && opportunity) {
      const promijenjeno = (polje: keyof FormValues) => form.isDirty(polje);

      const greske: Partial<Record<keyof FormValues, string>> = {};

      if (promijenjeno("naziv") && !vrijednosti.naziv.trim()) {
        greske.naziv = "Unesi naslov prilike.";
      }

      if (promijenjeno("sifra_vrste") && !vrijednosti.sifra_vrste) {
        greske.sifra_vrste = "Odaberi vrstu prilike.";
      }

      if (promijenjeno("sifra_podrucja") && !vrijednosti.sifra_podrucja) {
        greske.sifra_podrucja = "Odaberi umjetničko područje.";
      }

      if (promijenjeno("markdown_opis") && !vrijednosti.markdown_opis.trim()) {
        greske.markdown_opis = "Unesi opis prilike.";
      }

      if (promijenjeno("prijave_do")) {
        if (!vrijednosti.prijave_do) {
          greske.prijave_do = "Odaberi rok prijave.";
        } else {
          const noviRok = new Date(vrijednosti.prijave_do);

          if (noviRok <= new Date()) {
            greske.prijave_do = "Rok prijave mora biti u budućnosti.";
          } else if (
            opportunity.status === "otvoreno_za_prijave" &&
            noviRok <= new Date(opportunity.prijave_do)
          ) {
            greske.prijave_do = "Rok prijave može se samo produžiti.";
          }
        }
      }

      if (promijenjeno("prijave_do") || promijenjeno("pocetak_dogadanja")) {
        if (!vrijednosti.pocetak_dogadanja) {
          greske.pocetak_dogadanja = "Odaberi početak događanja.";
        } else if (
          vrijednosti.prijave_do &&
          new Date(vrijednosti.pocetak_dogadanja) <
            new Date(vrijednosti.prijave_do)
        ) {
          greske.pocetak_dogadanja =
            "Događanje ne može početi prije roka prijave.";
        }
      }

      if (
        promijenjeno("pocetak_dogadanja") ||
        promijenjeno("zavrsetak_dogadanja")
      ) {
        if (
          vrijednosti.zavrsetak_dogadanja &&
          vrijednosti.pocetak_dogadanja &&
          new Date(vrijednosti.zavrsetak_dogadanja) <
            new Date(vrijednosti.pocetak_dogadanja)
        ) {
          greske.zavrsetak_dogadanja =
            "Završetak ne može biti prije početka događanja.";
        }
      }

      // Objavljena prilika mora imati rok u budućnosti, inače bi se odmah zatvorila,
      // pa se kod objave rok provjerava i kad nije mijenjan.
      if (
        objavi &&
        !greske.prijave_do &&
        (!vrijednosti.prijave_do ||
          new Date(vrijednosti.prijave_do) <= new Date())
      ) {
        greske.prijave_do =
          "Za objavu rok prijave mora biti u budućnosti. Produži rok pa objavi.";
      }

      form.setErrors(greske);

      if (Object.keys(greske).length > 0) {
        return;
      }
    }

    // Adresa koja nije provjerena (npr. spremanje odmah nakon unosa) provjerava se sada;
    // neprepoznata adresa blokira spremanje.
    let adresa = vrijednosti.adresa.trim();
    let koordinate = adresa ? koordinateAdrese : null;

    if (adresa && stanjeAdrese !== "ok") {
      const provjerena = await provjeriAdresu(adresa);
      if (provjerena === null) return;
      adresa = provjerena.adresa;
      koordinate = provjerena.koordinate;
    }

    setSpremanje(true);

    const podaci: OpportunityInput = {
      naziv: vrijednosti.naziv.trim(),
      sifra_vrste: vrijednosti.sifra_vrste,
      sifra_podrucja: vrijednosti.sifra_podrucja,
      markdown_opis: vrijednosti.markdown_opis,
      prijave_do: vrijednosti.prijave_do,
      pocetak_dogadanja: vrijednosti.pocetak_dogadanja,
      zavrsetak_dogadanja: vrijednosti.zavrsetak_dogadanja || null,
      mjesto: vrijednosti.mjesto.trim() || null,
      adresa: adresa || null,
      geo_sirina: koordinate?.lat ?? null,
      geo_duzina: koordinate?.lng ?? null,
    };

    try {
      if (mode === "create") {
        await createOpportunity(podaci, datoteke);
        showSuccess("Prilika je uspješno stvorena.");
      } else if (opportunity) {
        await updateOpportunity(
          opportunity.id,
          podaci,
          datoteke,
          uklonjeniIdjevi,
        );

        if (objavi) {
          try {
            await publishOpportunity(opportunity.id);
            showSuccess("Prilika je objavljena i otvorena za prijave.");
          } catch (error) {
            // Promjene su već spremljene (i privici preneseni), pa se formular
            // zatvara kako se isti privici ne bi poslali ponovno.
            showError(
              `Promjene su spremljene, ali objava nije uspjela: ${
                error instanceof Error ? error.message : "nepoznata greška"
              }`,
            );
          }
        } else {
          showSuccess("Promjene su uspješno spremljene.");
        }
      }

      onCancel();
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : "Spremanje prilike nije uspjelo.",
      );
    } finally {
      setSpremanje(false);
    }
  }

  // Validira formular i sprema (te po potrebi objavljuje) priliku.
  function posaljiFormu(objavi: boolean) {
    return form.onSubmit(
      (vrijednosti) => spremiPriliku(vrijednosti, objavi),
      (greske) => {
        // Greška teksta vidi se samo na kartici "Uređivanje".
        if (greske.markdown_opis) setKartica("uredivanje");
        // Validacija zamjenjuje sve greške, pa se greška neprepoznate adrese vraća.
        if (stanjeAdrese === "greska") {
          form.setFieldError("adresa", porukaAdrese);
        }
      },
    );
  }

  function potvrdiObjavu() {
    modals.openConfirmModal({
      title: "Objava prilike",
      children: (
        <Text size="sm">
          Promjene će se spremiti, a prilika <b>{form.values.naziv.trim()}</b>{" "}
          postat će vidljiva umjetnicima i otvorena za prijave do isteka roka.
          Objava se ne može poništiti.
        </Text>
      ),
      labels: { confirm: "Objavi", cancel: "Odustani" },
      onConfirm: () => posaljiFormu(true)(),
    });
  }

  return (
    <Stack p="md" pt="xs" maw={800} mx="auto">
      <Title order={1}>
        {mode === "create" ? "Nova prilika" : "Uredi priliku"}
      </Title>

      <Text c="dimmed">
        {mode === "create"
          ? "Ispuni podatke za stvaranje nove prilike."
          : "Uredi podatke prilike. Promjene se spremaju tek klikom na Spremi."}
      </Text>

      <Paper withBorder p="lg" radius="md">
        <form onSubmit={(event) => posaljiFormu(false)(event)}>
          <Stack gap="md">
            <TextInput
              label="Naslov prilike"
              placeholder="Unesi naslov"
              required
              {...form.getInputProps("naziv")}
            />

            <Select
              label="Vrsta prilike"
              placeholder="Odaberi vrstu"
              data={vrste.map((vrsta) => ({
                value: vrsta.sifra_vrste,
                label: vrsta.naziv_vrste,
              }))}
              required
              searchable
              disabled={ucitavanje}
              {...form.getInputProps("sifra_vrste")}
            />

            <Select
              label="Umjetničko područje"
              placeholder="Odaberi područje"
              data={podrucja.map((podrucje) => ({
                value: podrucje.sifra_podrucja,
                label: podrucje.naziv_podrucja,
              }))}
              required
              searchable
              disabled={ucitavanje}
              {...form.getInputProps("sifra_podrucja")}
            />

            <DateTimePicker
              label="Rok prijave"
              placeholder="Odaberi datum i vrijeme"
              valueFormat="DD.MM.YYYY. HH:mm"
              clearable
              required
              description={opisRoka}
              minDate={
                rokJeZaProduzenje && opportunity
                  ? new Date(opportunity.prijave_do)
                  : new Date()
              }
              value={datumUFormu(form.values.prijave_do)}
              onChange={(value) => {
                form.setFieldValue("prijave_do", datumUISO(value));

                form.clearFieldError("prijave_do");
                form.clearFieldError("pocetak_dogadanja");
              }}
              error={form.errors.prijave_do}
            />

            <DateTimePicker
              label="Početak događanja"
              placeholder="Odaberi datum i vrijeme"
              valueFormat="DD.MM.YYYY. HH:mm"
              clearable
              required
              value={datumUFormu(form.values.pocetak_dogadanja)}
              onChange={(value) => {
                form.setFieldValue("pocetak_dogadanja", datumUISO(value));

                form.clearFieldError("pocetak_dogadanja");
                form.clearFieldError("zavrsetak_dogadanja");
              }}
              error={form.errors.pocetak_dogadanja}
            />

            <DateTimePicker
              label="Završetak događanja (neobavezno)"
              placeholder="Odaberi datum i vrijeme"
              valueFormat="DD.MM.YYYY. HH:mm"
              clearable
              value={datumUFormu(form.values.zavrsetak_dogadanja)}
              onChange={(value) => {
                form.setFieldValue("zavrsetak_dogadanja", datumUISO(value));

                form.clearFieldError("zavrsetak_dogadanja");
              }}
              error={form.errors.zavrsetak_dogadanja}
            />

            <TextInput
              label="Mjesto (neobavezno)"
              placeholder="npr. Galerija Klovićevi dvori"
              {...form.getInputProps("mjesto")}
            />

            <Stack gap="xs">
              <TextInput
                label="Adresa (neobavezno)"
                placeholder="npr. Unska 3, Zagreb"
                value={form.values.adresa}
                onChange={(e) => promijeniAdresu(e.currentTarget.value)}
                onBlur={() => {
                  if (stanjeAdrese === "nepotvrdeno") {
                    void provjeriAdresu(form.values.adresa);
                  }
                }}
                rightSection={
                  stanjeAdrese === "provjera" ? <Loader size="xs" /> : null
                }
                error={form.errors.adresa}
              />

              {stanjeAdrese === "ok" && form.values.adresa.trim() && (
                <LocationMap
                  adresa={form.values.adresa}
                  koordinate={koordinateAdrese ?? undefined}
                />
              )}
            </Stack>

            <Input.Wrapper
              label="Opis prilike"
              required
              error={form.errors.markdown_opis}
            >
              <Tabs value={kartica} onChange={setKartica} mt={4}>
                <Tabs.List>
                  <Tabs.Tab value="uredivanje">Uređivanje</Tabs.Tab>
                  <Tabs.Tab value="pregled">Pregled</Tabs.Tab>
                </Tabs.List>

                <Tabs.Panel value="uredivanje" pt="xs">
                  <Textarea
                    placeholder="Opiši priliku..."
                    minRows={10}
                    autosize
                    aria-label="Opis prilike"
                    value={form.values.markdown_opis}
                    onChange={(e) => {
                      form.setFieldValue("markdown_opis", e.currentTarget.value);
                      form.clearFieldError("markdown_opis");
                    }}
                    error={Boolean(form.errors.markdown_opis)}
                  />
                </Tabs.Panel>

                <Tabs.Panel value="pregled" pt="xs">
                  <Paper withBorder p="md" mih={120}>
                    {form.values.markdown_opis.trim() ? (
                      <MarkdownView content={form.values.markdown_opis} />
                    ) : (
                      <Text c="dimmed" size="sm">
                        Nema teksta za pregled.
                      </Text>
                    )}
                  </Paper>
                </Tabs.Panel>
              </Tabs>

              <Text size="xs" c="dimmed" mt={6}>
                Markdown: <Code>## Naslov</Code>, <Code>**podebljano**</Code>,{" "}
                <Code>- stavka</Code>, <Code>[poveznica](https://...)</Code>
              </Text>
            </Input.Wrapper>

            <Stack gap="xs">
              <Text fw={500}>Privitci</Text>

              <FileInput
                multiple
                clearable
                placeholder="Odaberi datoteke"
                value={[]}
                onChange={dodajDatoteke}
                accept={postavkeMedia?.mime_types.join(",")}
                disabled={
                  !postavkeMedia || ukupanBrojPrivitaka >= maksimalanBroj
                }
              />

              <Text size="xs" c="dimmed">
                Najviše {maksimalanBroj} privitaka. Maksimalna veličina pojedine
                datoteke: {postavkeMedia?.max_velicina_datoteke_mb ?? 0} MB.
              </Text>

              {greskaDatoteka && (
                <Text size="sm" c="red">
                  {greskaDatoteka}
                </Text>
              )}

              {postojeciPrivitci.map((datoteka) => (
                <Group key={datoteka.id} justify="space-between">
                  <Text size="sm">{datoteka.naziv_datoteke}</Text>

                  <ActionIcon
                    type="button"
                    color="red"
                    variant="subtle"
                    aria-label={`Ukloni ${datoteka.naziv_datoteke}`}
                    onClick={() => ukloniPostojecuDatoteku(datoteka.id)}
                  >
                    <IconX size={16} />
                  </ActionIcon>
                </Group>
              ))}

              {datoteke.map((datoteka, index) => (
                <Group
                  key={`${datoteka.name}-${index}`}
                  justify="space-between"
                >
                  <Text size="sm">
                    {datoteka.name} ({(datoteka.size / 1024 / 1024).toFixed(2)}{" "}
                    MB)
                  </Text>

                  <ActionIcon
                    type="button"
                    color="red"
                    variant="subtle"
                    aria-label={`Ukloni ${datoteka.name}`}
                    onClick={() => ukloniNovuDatoteku(index)}
                  >
                    <IconX size={16} />
                  </ActionIcon>
                </Group>
              ))}
            </Stack>

            <Group justify="flex-end">
              <Button variant="default" type="button" onClick={onCancel}>
                Odustani
              </Button>

              <Button type="submit" loading={spremanje} disabled={ucitavanje}>
                {mode === "create" ? "Stvori priliku" : "Spremi promjene"}
              </Button>

              <GumbSObjasnjenjem
                color="green"
                loading={spremanje}
                razlogOnemogucenja={razlogZaObjavu}
                onClick={potvrdiObjavu}
              >
                Objavi
              </GumbSObjasnjenjem>
            </Group>
          </Stack>
        </form>
      </Paper>
    </Stack>
  );
}
