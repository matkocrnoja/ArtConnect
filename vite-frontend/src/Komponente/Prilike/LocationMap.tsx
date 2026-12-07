import { useEffect, useState } from "react";
import { Card, Text } from "@mantine/core";
import { geocodeAddress, type Koordinate } from "../../maps/geocode";

interface LocationMapProps {
  adresa: string; // prilike.adresa
}

// Karta se prikazuje samo ako se adresa uspije geokodirati.
export default function LocationMap({ adresa }: LocationMapProps) {
  const [koordinate, setKoordinate] = useState<Koordinate | null>(null);

  useEffect(() => {
    let aktivno = true;

    geocodeAddress(adresa).then((rezultat) => {
      if (aktivno) setKoordinate(rezultat);
    });

    return () => {
      aktivno = false;
    };
  }, [adresa]);

  if (!koordinate) return null;

  const delta = 0.005;

  const bbox = [
    koordinate.lng - delta,
    koordinate.lat - delta,
    koordinate.lng + delta,
    koordinate.lat + delta,
  ].join(",");

  const mapUrl =
    `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}` +
    `&layer=mapnik&marker=${koordinate.lat}%2C${koordinate.lng}`;

  return (
    <Card withBorder p="sm">
      <Text fw={500} mb="sm">
        {adresa}
      </Text>

      <iframe
        title={`Karta lokacije: ${adresa}`}
        src={mapUrl}
        width="100%"
        height="300"
        style={{ border: 0, borderRadius: 8 }}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    </Card>
  );
}
