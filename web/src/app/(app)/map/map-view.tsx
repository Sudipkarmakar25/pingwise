"use client";

import "@xyflow/react/dist/style.css";
import { Background, BackgroundVariant, ConnectionMode, Controls, MarkerType, MiniMap, ReactFlow, useNodesState } from "@xyflow/react";
import type { Connection, ReactFlowInstance } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { affectedBy, arrange, connectionProblem, facingSides, MAP_COLORS, placeBelow } from "@/lib/service-map";
import type { MapColor, Service, ServiceDependency, ServiceMap } from "@/lib/types";
import { AddServiceDialog } from "./add-service-dialog";
import { DependencyEdge } from "./dependency-edge";
import type { DependencyEdgeType } from "./dependency-edge";
import { mapStatus } from "./map-status";
import { ServiceNode } from "./service-node";
import type { ServiceNodeData, ServiceNodeType } from "./service-node";
import { ServicePanel } from "./service-panel";

type Data = { services: Service[]; map: ServiceMap; loadedAt: number };
type Place = { id: string; position: { x: number; y: number } };

const REFRESH_MS = 15_000;
const nodeTypes = { service: ServiceNode };
const edgeTypes = { dependency: DependencyEdge };
const fitViewOptions = { padding: 0.2, maxZoom: 1 };
const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Try again.");

// The map is view-only on phones, where dragging connections is too fiddly
const smallScreen = "(max-width: 639px)";
function useSmallScreen() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(smallScreen);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(smallScreen).matches,
    () => false,
  );
}

export function MapView() {
  const { me } = useMe();
  const isSmallScreen = useSmallScreen();
  const canEdit = (me?.user.role === "owner" || me?.user.role === "editor") && !isSmallScreen;

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [places, setPlaces, onPlacesChange] = useNodesState<ServiceNodeType>([]);
  const flow = useRef<ReactFlowInstance<ServiceNodeType, DependencyEdgeType> | null>(null);
  // a refresh that overlaps a save may hold the old values, so its result is dropped
  const saving = useRef(0);
  const finishedSaves = useRef(0);
  const dragging = useRef(false);

  const load = useCallback(async () => {
    const before = finishedSaves.current;
    try {
      const [services, map] = await Promise.all([api<Service[]>("/services"), api<ServiceMap>("/map")]);
      if (before !== finishedSaves.current || saving.current > 0 || dragging.current) return;
      setData({ services, map, loadedAt: Date.now() });
      setPlaces((current) => placeServices(services, map, current));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [setPlaces]);

  useEffect(() => {
    // the request starts here; state is set only when it resolves
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  // change runs a save. If it fails, the map goes back to what the server has.
  const change = useCallback(
    async (save: () => Promise<void>) => {
      let failed = false;
      saving.current++;
      try {
        await save();
      } catch (err) {
        failed = true;
        setMessage(errorMessage(err));
      }
      saving.current--;
      finishedSaves.current++;
      if (failed) load();
    },
    [load],
  );

  const setDependencies = useCallback((update: (current: ServiceDependency[]) => ServiceDependency[]) => {
    setData((d) => d && { ...d, map: { ...d.map, dependencies: update(d.map.dependencies) } });
  }, []);

  const connect = (serviceId: string, dependsOnId: string) =>
    api<ServiceDependency>("/map/dependencies", {
      method: "POST",
      body: { service_id: serviceId, depends_on_id: dependsOnId },
    });

  const removeDependency = useCallback(
    (id: string) =>
      change(async () => {
        setDependencies((current) => current.filter((d) => d.id !== id));
        await api(`/map/dependencies/${id}`, { method: "DELETE" });
      }),
    [change, setDependencies],
  );

  const savePlaces = (moved: Place[]) =>
    change(async () => {
      // services that never had a saved place are saved too, so they stay where they are shown
      const saved = new Set(data?.map.nodes.filter((n) => n.x !== null).map((n) => n.service_id));
      const all = new Map(places.filter((p) => !saved.has(p.id)).map((p) => [p.id, p.position]));
      for (const p of moved) all.set(p.id, p.position);
      const nodes = [...all].map(([service_id, { x, y }]) => ({ service_id, x, y }));
      setData((d) => {
        if (!d) return d;
        const updated = d.map.nodes.map((n) => ({ ...n, ...all.get(n.service_id) }));
        return { ...d, map: { ...d.map, nodes: updated } };
      });
      await api("/map/nodes", { method: "PATCH", body: { nodes } });
    });

  const setColor = (serviceId: string, color: MapColor) =>
    change(async () => {
      setData((d) => {
        if (!d) return d;
        const updated = d.map.nodes.map((n) => (n.service_id === serviceId ? { ...n, color } : n));
        return { ...d, map: { ...d.map, nodes: updated } };
      });
      await api("/map/nodes", { method: "PATCH", body: { nodes: [{ service_id: serviceId, color }] } });
    });

  const autoArrange = () => {
    if (!data) return;
    const positions = arrange(places.map((p) => p.id), data.map.dependencies);
    const moved = places.map((p) => ({ ...p, position: positions.get(p.id) ?? p.position }));
    setPlaces(moved);
    savePlaces(moved);
    showAll();
  };

  // showAll zooms to fit every service, once the nodes have been drawn in their new places
  const showAll = () => requestAnimationFrame(() => flow.current?.fitView({ ...fitViewOptions, duration: 400 }));

  const services = useMemo(() => new Map(data?.services.map((s) => [s.id, s])), [data?.services]);
  const affected = useMemo(() => (data ? affectedBy(data.services, data.map.dependencies) : new Map<string, string[]>()), [data]);

  const nodeData = useMemo(() => {
    const colors = new Map(data?.map.nodes.map((n) => [n.service_id, n.color]));
    const connected = new Set(data?.map.dependencies.flatMap((d) => [d.service_id, d.depends_on_id]));
    return new Map<string, ServiceNodeData>(
      data?.services.map((service) => [
        service.id,
        {
          service,
          color: colors.get(service.id) ?? "slate",
          status: mapStatus(service, affected.has(service.id)),
          connected: connected.has(service.id),
        },
      ]),
    );
  }, [data, affected]);

  const nodes = useMemo(
    () =>
      places.flatMap((place) => {
        const current = nodeData.get(place.id);
        return current ? [{ ...place, data: current }] : [];
      }),
    [places, nodeData],
  );

  const edges = useMemo<DependencyEdgeType[]>(() => {
    const positions = new Map(places.map((p) => [p.id, p.position]));
    return (data?.map.dependencies ?? []).map((d) => {
      // the outage travels against the arrow, from the service that is down to its dependents
      const target = services.get(d.depends_on_id);
      const isOutage = (target?.is_active && target.current_status === "down") || affected.has(d.depends_on_id);
      const selected = d.id === selectedEdgeId;
      const from = positions.get(d.service_id);
      const to = positions.get(d.depends_on_id);
      const color = isOutage ? "#ef4444" : selected ? "#0f2236" : "#8a9bb0";
      return {
        id: d.id,
        type: "dependency",
        source: d.service_id,
        target: d.depends_on_id,
        ...(from && to ? facingSides(from, to) : {}),
        selected,
        animated: isOutage,
        data: { canRemove: canEdit },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
        style: { stroke: color, strokeWidth: isOutage || selected ? 2.5 : 2 },
      };
    });
  }, [data?.map.dependencies, places, services, affected, selectedEdgeId, canEdit]);

  const selected = selectedId ? nodeData.get(selectedId) : undefined;
  const find = (ids: string[]) => ids.flatMap((id) => services.get(id) ?? []);

  function select(id: string | null) {
    setSelectedId(id);
    setSelectedEdgeId(null);
    setPlaces((current) => current.map((p) => ({ ...p, selected: p.id === id })));
  }

  return (
    // the map uses the full width of the window and the height below the top bar
    <div className="relative mx-[calc(50%-50vw)] -mt-6 -mb-10 h-[calc(100dvh-3.5rem)] overflow-hidden">
      <h1 className="sr-only">Service map</h1>
      {!data && !error && <Skeleton className="absolute inset-6 rounded-xl" />}
      {data && (
        <ReactFlow<ServiceNodeType, DependencyEdgeType>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          className="light" // the app has no dark theme
          onInit={(instance) => {
            flow.current = instance;
          }}
          fitView
          fitViewOptions={fitViewOptions}
          minZoom={0.1}
          nodesDraggable={canEdit}
          nodesConnectable={canEdit}
          edgesReconnectable={canEdit}
          onNodesChange={onPlacesChange}
          onNodeClick={(_, node) => select(node.id)}
          onKeyDown={(event) => {
            const node = (event.target as HTMLElement).closest<HTMLElement>(".react-flow__node");
            if (event.key === "Enter" && node?.dataset.id) select(node.dataset.id);
          }}
          onEdgeClick={(_, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedId(null);
          }}
          onPaneClick={() => {
            setSelectedId(null);
            setSelectedEdgeId(null);
          }}
          onNodeDragStart={() => {
            dragging.current = true;
          }}
          onNodeDragStop={(_, __, moved) => {
            dragging.current = false;
            savePlaces(moved);
          }}
          onSelectionDragStart={() => {
            dragging.current = true;
          }}
          onSelectionDragStop={(_, moved) => {
            dragging.current = false;
            savePlaces(moved);
          }}
          // an arrow always goes from the service where the drag starts to the one where it ends
          connectionMode={ConnectionMode.Loose}
          connectionRadius={40}
          isValidConnection={({ source, target }) => connectionProblem(data.map.dependencies, source, target) === null}
          onConnect={({ source, target }: Connection) =>
            change(async () => {
              const created = await connect(source, target);
              setDependencies((current) => [...current, created]);
            })
          }
          onConnectEnd={(_, state) => {
            if (state.isValid !== false || !state.fromNode || !state.toNode) return;
            const ids = [state.fromNode.id, state.toNode.id];
            if (state.fromHandle?.type === "target") ids.reverse();
            setMessage(connectionProblem(data.map.dependencies, ids[0], ids[1]));
          }}
          onReconnect={(edge, { source, target }) => {
            if (edge.source === source && edge.target === target) return;
            change(async () => {
              const created = await connect(source, target);
              await api(`/map/dependencies/${edge.id}`, { method: "DELETE" });
              setDependencies((current) => [...current.filter((d) => d.id !== edge.id), created]);
            });
          }}
          // services are deleted from their edit page, never with a key press here
          onBeforeDelete={async ({ edges: removed }) => {
            if (canEdit) removed.forEach((edge) => removeDependency(edge.id));
            return false;
          }}
          deleteKeyCode={["Delete", "Backspace"]}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="#c3cfdc" />
          <Controls showInteractive={false} position="bottom-left" />
          {!isSmallScreen && (
            <MiniMap<ServiceNodeType>
              pannable
              zoomable
              position="bottom-left"
              style={{ left: 48, width: 140, height: 96 }}
              nodeColor={(node) => MAP_COLORS[node.data.color].hex}
              nodeBorderRadius={12}
            />
          )}
        </ReactFlow>
      )}

      {data && (
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2 *:pointer-events-auto">
          {canEdit && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              Add service
            </Button>
          )}
          {canEdit && data.services.length > 1 && <Button onClick={autoArrange}>Auto arrange</Button>}
          {canEdit && data.services.length > 1 && data.map.dependencies.length === 0 && (
            <p className="rounded-md border border-line bg-surface px-3 py-2 text-sm text-muted">
              Drag from any dot of a service to one it depends on.
            </p>
          )}
        </div>
      )}

      {data && data.services.length === 0 && (
        <div className="absolute inset-0 m-auto h-fit w-fit max-w-md px-6 text-center">
          <h2 className="font-semibold">No services on the map yet</h2>
          <p className="mt-2 text-sm text-muted">
            {canEdit
              ? "Add your services, then connect them to see what an outage affects."
              : "Services appear here once an owner or editor adds them."}
          </p>
        </div>
      )}

      {selected && (
        <ServicePanel
          service={selected.service}
          color={selected.color}
          status={selected.status}
          now={data?.loadedAt ?? 0}
          causes={find(affected.get(selected.service.id) ?? [])}
          dependencies={find(
            (data?.map.dependencies ?? []).filter((d) => d.service_id === selected.service.id).map((d) => d.depends_on_id),
          )}
          dependents={find(
            (data?.map.dependencies ?? []).filter((d) => d.depends_on_id === selected.service.id).map((d) => d.service_id),
          )}
          canEdit={canEdit}
          onColor={(color) => setColor(selected.service.id, color)}
          onSelect={select}
          onClose={() => select(null)}
        />
      )}

      {(message || error) && (
        <div
          role="alert"
          className="absolute inset-x-0 bottom-6 z-20 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-4 rounded-lg border border-down/30 bg-down-soft px-4 py-3 text-sm text-down-ink shadow-md"
        >
          <span>{message ?? `Couldn't load the latest results. ${error}`}</span>
          {!message && (
            <Button size="sm" onClick={load}>
              Try again
            </Button>
          )}
        </div>
      )}

      {adding && (
        <AddServiceDialog
          onSaved={() => {
            setAdding(false);
            load().then(showAll);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

// placeServices puts every service at its saved place. One without a saved place stays where it is
// shown now, or gets a free spot; if nothing has been placed yet, the whole map is arranged.
function placeServices(services: Service[], map: ServiceMap, current: ServiceNodeType[]): ServiceNodeType[] {
  const shown = new Map(current.map((p) => [p.id, p]));
  const saved = new Map(map.nodes.map((n) => [n.service_id, n]));
  let positions = new Map<string, { x: number; y: number }>();
  const unplaced: string[] = [];
  for (const { id } of services) {
    const node = saved.get(id);
    const position = node && node.x !== null && node.y !== null ? { x: node.x, y: node.y } : shown.get(id)?.position;
    if (position) positions.set(id, position);
    else unplaced.push(id);
  }
  if (positions.size === 0) positions = arrange(unplaced, map.dependencies);
  else placeBelow(unplaced, positions);

  return services.map((service) => ({
    ...shown.get(service.id),
    id: service.id,
    type: "service",
    deletable: false,
    position: positions.get(service.id) ?? { x: 0, y: 0 },
    // the real data is added when the map is drawn
    data: { service, color: "slate", status: "unknown", connected: false },
  }));
}
