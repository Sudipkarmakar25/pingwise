import { displayStatus, StatusBadge } from "@/components/status-badge";
import type { DisplayStatus } from "@/components/status-badge";
import type { Service } from "@/lib/types";

// at_risk: the service's own checks don't say it is down, but something it depends on is
export type MapStatus = DisplayStatus | "at_risk";

export function mapStatus(service: Service, affected: boolean): MapStatus {
  const status = displayStatus(service.current_status, service.is_active);
  return affected && (status === "up" || status === "unknown") ? "at_risk" : status;
}

export const mapStatusStyles: Record<MapStatus, { ring: string }> = {
  up: { ring: "ring-up" },
  down: { ring: "ring-down" },
  at_risk: { ring: "ring-partial" },
  unknown: { ring: "ring-nodata" },
  paused: { ring: "ring-nodata" },
};

export function MapStatusBadge({ status }: { status: MapStatus }) {
  if (status !== "at_risk") return <StatusBadge status={status} />;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-partial-soft px-2.5 py-0.5 text-xs font-medium text-partial-ink">
      <span className="h-1.5 w-1.5 rounded-full bg-partial" aria-hidden="true" />
      At risk
    </span>
  );
}
