"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { CustomBadge, CustomButton, CustomTable } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/custom-modal";

export function InventoryMastersPanel({
  mode,
}: {
  mode: "groups" | "units";
}) {
  const { showToast } = useToast();
  const [units, setUnits] = useState<Array<Record<string, unknown>>>([]);
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    fetch("/api/inventory/masters")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setUnits(d.units || []);
        setGroups(d.groups || []);
      })
      .catch(() => {});
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch("/api/inventory/masters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        mode === "units"
          ? { kind: "unit", name, shortName: shortName || name }
          : { kind: "group", name, description }
      ),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to save", "error");
      return;
    }
    setUnits(d.units || []);
    setGroups(d.groups || []);
    setName("");
    setShortName("");
    setDescription("");
    showToast(`${mode === "units" ? "Unit" : "Stock Group"} added.`, "success");
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033]">
            {mode === "units" ? "Units of Measure (Tally Master)" : "Stock Groups (Tally Master)"}
          </h3>
          <p className="text-[12px] text-[#667085]">
            {mode === "units"
              ? "Manage item units (pcs, kg, ltr, box) used across Inventory, Sales, and Purchase."
              : "Organize products into Stock Groups for category & GST reporting."}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={mode === "units" ? "Unit Name (e.g. Carton)" : "Stock Group Name (e.g. Beverages)"}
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
        <CustomButton type="submit" size="sm">
          <Plus className="h-3.5 w-3.5" />
          Add {mode === "units" ? "Unit" : "Stock Group"}
        </CustomButton>
      </form>

      {mode === "units" ? (
        <CustomTable headers={["Unit Name", "Symbol", "Status"]}>
          {units.map((u) => (
            <tr key={String(u.id)}>
              <td className="px-4 py-2.5 font-medium text-[#172033]">{String(u.name)}</td>
              <td className="px-4 py-2.5 font-mono text-[12px]">{String(u.short_name)}</td>
              <td className="px-4 py-2.5"><CustomBadge tone="green">Active</CustomBadge></td>
            </tr>
          ))}
        </CustomTable>
      ) : (
        <CustomTable headers={["Stock Group", "Description", "Status"]}>
          {groups.map((g) => (
            <tr key={String(g.id)}>
              <td className="px-4 py-2.5 font-medium text-[#172033]">{String(g.name)}</td>
              <td className="px-4 py-2.5 text-[12px] text-[#667085]">{String(g.description || "—")}</td>
              <td className="px-4 py-2.5"><CustomBadge tone="green">Active</CustomBadge></td>
            </tr>
          ))}
        </CustomTable>
      )}
    </div>
  );
}
