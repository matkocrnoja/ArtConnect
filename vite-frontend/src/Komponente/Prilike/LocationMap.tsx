import { useEffect, useState } from "react";
import { Card, Text } from "@mantine/core";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
// Bundler (Vite) ne pronalazi Leafletove zadane ikone oznake, pa se uvoze izravno.
import ikonaOznake from "leaflet/dist/images/marker-icon.png";
import ikonaOznake2x from "leaflet/dist/images/marker-icon-2x.png";
import sjenaOznake from "leaflet/dist/images/marker-shadow.png";

import { geocodeAddress, type Koordinate } from "../../maps/geocode";

const oznaka = L.icon({
  iconUrl: ikonaOznake,
  iconRetinaUrl: ikonaOznake2x,
  shadowUrl: sjenaOznake,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// Poslužitelj slika karte. Zadano je javni OSM poslužitelj, koji je namijenjen samo
// manjem prometu (https://operations.osmfoundation.org/policies/tiles/); za veći promet
// postavi VITE_MAP_TILE_URL na drugog pružatelja OSM karata (MapTiler, Stadia...).
const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ??
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const ATRIBUCIJA =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const ZOOM = 16;

interface LocationMapProps {
  adresa: string; // prilike.adresa
  // Koordinate iz prilike (geo_sirina / geo_duzina) ili upravo geokodirane u formularu.
  // Samo ako nisu poznate, karta geokodira adresu.
  koordinate?: Koordinate;
}

// MapContainer zadaje središte samo pri prvom prikazu; ovo ga pomiče kad se
// koordinate promijene (npr. nova adresa u formularu).
function Centriraj({ tocka }: { tocka: Koordinate }) {
  const karta = useMap();

  useEffect(() => {
    karta.setView([tocka.lat, tocka.lng], karta.getZoom());
  }, [karta, tocka.lat, tocka.lng]);

  return null;
}

// Karta se prikazuje samo ako su koordinate poznate ili se adresa uspije geokodirati.
export default function LocationMap({ adresa, koordinate }: LocationMapProps) {
  const [dohvacene, setDohvacene] = useState<Koordinate | null>(null);

  useEffect(() => {
    if (koordinate) return;

    let aktivno = true;

    geocodeAddress(adresa)
      .then((rezultat) => {
        if (aktivno) setDohvacene(rezultat);
      })
      .catch(() => {
        // geokoder nije dostupan: karta se jednostavno ne prikazuje
      });

    return () => {
      aktivno = false;
    };
  }, [adresa, koordinate]);

  const tocka = koordinate ?? dohvacene;

  if (!tocka) return null;

  return (
    <Card withBorder p="sm">
      <Text fw={500} mb="sm">
        {adresa}
      </Text>

      {/* isolation: Leafletovi slojevi imaju z-index 400+, pa bi bez zasebnog
          stacking contexta prekrili Mantine modale i izbornike. */}
      <div style={{ isolation: "isolate", borderRadius: 8, overflow: "hidden" }}>
        <MapContainer
          center={[tocka.lat, tocka.lng]}
          zoom={ZOOM}
          scrollWheelZoom={false}
          style={{ height: 300, width: "100%" }}
          aria-label={`Karta lokacije: ${adresa}`}
        >
          <TileLayer url={TILE_URL} attribution={ATRIBUCIJA} />
          <Marker position={[tocka.lat, tocka.lng]} icon={oznaka}>
            <Popup>{adresa}</Popup>
          </Marker>
          <Centriraj tocka={tocka} />
        </MapContainer>
      </div>
    </Card>
  );
}
