import { graphlib, layout } from "@dagrejs/dagre";
import type { MapColor, Service, ServiceDependency } from "./types";

export const NODE_WIDTH = 232;
export const NODE_HEIGHT = 104;

// Node colours. Red, green and amber are left out because they show status.
export const MAP_COLORS: Record<MapColor, { label: string; hex: string }> = {
  blue: { label: "Blue", hex: "#2563eb" },
  pink: { label: "Pink", hex: "#be185d" },
  cyan: { label: "Cyan", hex: "#0e7490" },
  violet: { label: "Violet", hex: "#7c3aed" },
  brown: { label: "Brown", hex: "#7c4a2d" },
  indigo: { label: "Indigo", hex: "#3730a3" },
  fuchsia: { label: "Fuchsia", hex: "#a21caf" },
  slate: { label: "Slate", hex: "#475569" },
};

type Link = Pick<ServiceDependency, "service_id" | "depends_on_id">;
type Position = { x: number; y: number };

// dependsOn tells whether a service depends on another one, directly or through others
export function dependsOn(links: Link[], serviceId: string, otherId: string) {
  const seen = new Set<string>();
  const queue = [serviceId];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const link of links) {
      if (link.service_id !== id || seen.has(link.depends_on_id)) continue;
      if (link.depends_on_id === otherId) return true;
      seen.add(link.depends_on_id);
      queue.push(link.depends_on_id);
    }
  }
  return false;
}

// connectionProblem says why two services can't be connected, or null when they can
export function connectionProblem(links: Link[], serviceId: string, dependsOnId: string) {
  if (serviceId === dependsOnId) return "A service can't depend on itself.";
  if (links.some((l) => l.service_id === serviceId && l.depends_on_id === dependsOnId)) {
    return "These services are already connected.";
  }
  if (dependsOn(links, dependsOnId, serviceId)) return "This connection would create a loop.";
  return null;
}

// affectedBy lists, for every service that depends on one that is down, the ids of the services
// that are down. A paused service isn't checked, so its last status doesn't count.
export function affectedBy(services: Service[], links: Link[]) {
  const dependents = new Map<string, string[]>();
  for (const link of links) {
    dependents.set(link.depends_on_id, [...(dependents.get(link.depends_on_id) ?? []), link.service_id]);
  }
  const affected = new Map<string, string[]>();
  for (const service of services) {
    if (!service.is_active || service.current_status !== "down") continue;
    const seen = new Set<string>();
    const queue = [service.id];
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const dependent of dependents.get(id) ?? []) {
        if (seen.has(dependent)) continue;
        seen.add(dependent);
        queue.push(dependent);
        affected.set(dependent, [...(affected.get(dependent) ?? []), service.id]);
      }
    }
  }
  return affected;
}

// arrange places services left to right, each one to the left of the services it depends on.
// Services without connections go in rows underneath.
export function arrange(ids: string[], links: Link[]) {
  const positions = new Map<string, Position>();
  const connected = new Set(links.flatMap((l) => [l.service_id, l.depends_on_id]));

  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 48, ranksep: 120 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const id of ids) if (connected.has(id)) graph.setNode(id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  for (const l of links) if (graph.hasNode(l.service_id) && graph.hasNode(l.depends_on_id)) graph.setEdge(l.service_id, l.depends_on_id);
  layout(graph);
  for (const id of graph.nodes()) {
    const { x, y } = graph.node(id) as Position;
    positions.set(id, { x: Math.round(x - NODE_WIDTH / 2), y: Math.round(y - NODE_HEIGHT / 2) });
  }
  placeBelow(ids.filter((id) => !connected.has(id)), positions);
  return positions;
}

// facingSides picks the side an arrow leaves from and the side it arrives at, so that it takes
// the short way between two services wherever they are
export function facingSides(from: Position, to: Position) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) - NODE_WIDTH >= Math.abs(dy) - NODE_HEIGHT) {
    return dx >= 0 ? { sourceHandle: "right", targetHandle: "left" } : { sourceHandle: "left", targetHandle: "right" };
  }
  return dy >= 0 ? { sourceHandle: "bottom", targetHandle: "top" } : { sourceHandle: "top", targetHandle: "bottom" };
}

// placeBelow adds services to positions in rows of four, below everything already placed
export function placeBelow(ids: string[], positions: Map<string, Position>) {
  const placed = [...positions.values()];
  const left = placed.length ? Math.min(...placed.map((p) => p.x)) : 0;
  const top = placed.length ? Math.max(...placed.map((p) => p.y)) + NODE_HEIGHT + 72 : 0;
  ids.forEach((id, i) =>
    positions.set(id, {
      x: left + (i % 4) * (NODE_WIDTH + 48),
      y: top + Math.floor(i / 4) * (NODE_HEIGHT + 48),
    }),
  );
}
