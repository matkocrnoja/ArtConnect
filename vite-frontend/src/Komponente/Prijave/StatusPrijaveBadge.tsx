import { Badge } from "@mantine/core";
import type { StatusPrijave } from "../../api/types";

export default function StatusPrijaveBadge({ status }: { status: StatusPrijave }) {
  let naziv = "Predana";
  let boja = "blue";

  if (status === "u_pregledu") {
    naziv = "U pregledu";
    boja = "cyan";
  } else if (status === "potrebna_dopuna") {
    naziv = "Potrebna dopuna";
    boja = "orange";
  } else if (status === "prihvacena") {
    naziv = "Prihvaćena";
    boja = "green";
  } else if (status === "odbijena") {
    naziv = "Odbijena";
    boja = "red";
  }

  return <Badge color={boja}>{naziv}</Badge>;
}
