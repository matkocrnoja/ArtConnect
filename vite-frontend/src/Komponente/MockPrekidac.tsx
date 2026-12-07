import { Switch } from "@mantine/core";
import { koristiMock, postaviKoristiMock } from "../mocks/mockPostavka";

// Prikazuje se samo u razvojnom načinu, jer u produkciji mock ne postoji.
export default function MockPrekidac() {
  if (!import.meta.env.DEV) return null;

  return (
    <Switch
      label="Koristi mock podatke"
      description="Isključeno: zahtjevi idu na pravi backend"
      checked={koristiMock()}
      onChange={(event) => postaviKoristiMock(event.currentTarget.checked)}
    />
  );
}
