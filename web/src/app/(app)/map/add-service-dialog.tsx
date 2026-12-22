"use client";

import { useEffect, useRef } from "react";
import { ServiceForm } from "../services/_components/service-form";

// AddServiceDialog opens the add service form over the map. Render it only while it is open, so
// the form, token included, is gone once it closes.
export function AddServiceDialog({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="add-service-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-xl border border-line bg-canvas p-6 text-ink shadow-xl backdrop:bg-hero/50"
    >
      <h2 id="add-service-title" className="text-xl font-semibold tracking-tight">
        Add service
      </h2>
      <p className="mt-1 mb-6 text-sm text-muted">It appears on the map as soon as you save it.</p>
      <ServiceForm onSaved={onSaved} onCancel={onClose} />
    </dialog>
  );
}
