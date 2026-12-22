import type { Metadata } from "next";
import { MapView } from "./map-view";

export const metadata: Metadata = { title: "Service map" };

export default function MapPage() {
  return <MapView />;
}
