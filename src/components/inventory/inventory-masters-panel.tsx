"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { CustomBadge, CustomButton, CustomTable } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/custom-modal";

export function InventoryMastersPanel({
  mode,
}: {
  mode: "groups" | "categories" | "units";
}) {
  const { showToast } = useToast();
  const [units, setUnits] = useState<Array<Record<string, unknown>>>([]);
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setName("");
    setShortName("");
    setDescription("");
    fetch("/api/inventory/masters", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setUnits(d.units || []);
        setGroups(d.groups || []);
        setCategories(d.categories || []);
      })
      .catch(() => {});
  }, [mode]);

  const kind =
    mode === "units" ? "unit" : mode === "categories" ? "category" : "group";
  const label =
    mode === "units"
      ? "Unit"
      : mode === "categories"
        ? "Stock Category"
        : "Stock Group";

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      showToast(`Please enter a ${label} name first.`, "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "units"
            ? { kind: "unit", name: name.trim(), shortName: shortName.trim() || name.trim() }
            : { kind, name: name.trim(), description: description.trim() }
        ),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to save", "error");
        return;
      }
      setUnits(d.units || []);
      setGroups(d.groups || []);
      setCategories(d.categories || []);
      setName("");
      setShortName("");
      setDescription("");
      showToast(`${label} added successfully!`, "success");
    } catch {
      showToast("Network error while saving.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(
        `/api/inventory/masters?id=${encodeURIComponent(id)}&kind=${encodeURIComponent(kind)}`,
        { method: "DELETE" }
      );
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to delete", "error");
        return;
      }
      setUnits(d.units || []);
      setGroups(d.groups || []);
      setCategories(d.categories || []);
      showToast(`${label} removed.`, "success");
    } catch {
      showToast("Network error while deleting.", "error");
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033]">
            {mode === "units"
              ? "Units of Measure (Tally Master)"
              : mode === "categories"
                ? "Stock Categories (Tally Master)"
                : "Stock Groups (Tally Master)"}
          </h3>
          <p className="text-[12px] text-[#667085]">
            {mode === "units"
              ? "Manage item units (pcs, kg, ltr, box) used across Inventory, Sales, and Purchase."
              : mode === "categories"
                ? "Parallel Tally-style Stock Categories (e.g., Fast Moving, Premium, Raw Material, Finished Goods)."
                : "Organize products into Stock Groups for category & GST reporting."}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            mode === "units"
              ? "Unit Name (e.g. Carton)"
              : mode === "categories"
                ? "Category Name (e.g. Raw Material)"
                : "Stock Group Name (e.g. Beverages)"
          }
          className="h-9 min-w-[200px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
        />
        {mode === "units" ? (
          <input
            type="text"
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            placeholder="Symbol (e.g. ctn)"
            className="h-9 w-36 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
          />
        ) : (
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="h-9 min-w-[200px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
          />
        )}
        <CustomButton type="submit" size="sm" disabled={submitting}>
          <Plus className="h-3.5 w-3.5" />
          {submitting ? "Adding..." : `Add ${label}`}
        </CustomButton>
      </form>

      {mode === "units" ? (
        <CustomTable headers={["Unit Name", "Symbol", "Status", "Action"]}>
          {units.map((u) => (
            <tr key={String(u.id)}>
              <td className="px-4 py-2.5 font-medium text-[#172033]">{String(u.name)}</td>
              <td className="px-4 py-2.5 font-mono text-[12px]">{String(u.short_name)}</td>
              <td className="px-4 py-2.5"><CustomBadge tone="green">Active</CustomBadge></td>
              <td className="px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => void handleDelete(String(u.id))}
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#FEF2F2] hover:text-[#EF4444] cursor-pointer"
                  title="Remove Unit"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </td>
            </tr>
          ))}
        </CustomTable>
      ) : (
        <CustomTable headers={[label, "Description", "Status", "Action"]}>
          {(mode === "categories" ? categories : groups).map((g) => (
            <tr key={String(g.id)}>
              <td className="px-4 py-2.5 font-medium text-[#172033]">{String(g.name)}</td>
              <td className="px-4 py-2.5 text-[12px] text-[#667085]">{String(g.description || "—")}</td>
              <td className="px-4 py-2.5"><CustomBadge tone="green">Active</CustomBadge></td>
              <td className="px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => void handleDelete(String(g.id))}
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#FEF2F2] hover:text-[#EF4444] cursor-pointer"
                  title={`Remove ${label}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </div>
  );
}
