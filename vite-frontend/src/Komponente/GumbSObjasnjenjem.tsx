import type { ReactNode } from "react";
import { Button, Tooltip, type ButtonProps } from "@mantine/core";

type GumbSObjasnjenjemProps = ButtonProps & {
  // null = gumb je dostupan; inače je onemogućen, a Tooltip prikazuje ovaj razlog.
  razlogOnemogucenja: string | null;
  onClick: () => void;
  children: ReactNode;
};

// Gumb koji je uvijek vidljiv. Kad radnja nije dostupna, onemogućen je, a Tooltip objašnjava
// zašto. Pravi `disabled` gumb ne okida mouse evente pa ne bi prikazao Tooltip, zato se
// koristi data-disabled (isti izgled) uz blokiran onClick.
export default function GumbSObjasnjenjem({
  razlogOnemogucenja,
  onClick,
  children,
  ...props
}: GumbSObjasnjenjemProps) {
  const onemogucen = razlogOnemogucenja !== null;

  return (
    <Tooltip
      label={razlogOnemogucenja ?? ""}
      disabled={!onemogucen}
      multiline
      w={240}
    >
      <Button
        {...props}
        type="button"
        data-disabled={onemogucen || undefined}
        aria-disabled={onemogucen}
        onClick={(event) => {
          if (onemogucen) {
            event.preventDefault();
            return;
          }
          onClick();
        }}
      >
        {children}
      </Button>
    </Tooltip>
  );
}
