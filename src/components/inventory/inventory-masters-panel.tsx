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
  const [conversions, setConversions] = useState<Array<Record<string, unknown>>>([]);

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [description, setDescription] = useState("");
  const [parentGroupId, setParentGroupId] = useState("");
  const [classificationType, setClassificationType] = useState("general");
  const [measurementType, setMeasurementType] = useState("count");
  const [decimalPlaces, setDecimalPlaces] = useState("2");

  const [convFrom, setConvFrom] = useState("bag");
  const [convTo, setConvTo] = useState("kg");
  const [convFactor, setConvFactor] = useState("50");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setName("");
    setShortName("");
    setDescription("");
    setParentGroupId("");
    fetch("/api/inventory/masters", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setUnits(d.units || []);
        setGroups(d.groups || []);
        setCategories(d.categories || []);
        setConversions(d.conversions || []);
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
      const payload =
        mode === "units"
          ? {
              kind: "unit",
              name: name.trim(),
              shortName: shortName.trim() || name.trim(),
              measurementType,
              decimalPlaces: Number(decimalPlaces || 0),
            }
          : mode === "groups"
            ? {
                kind: "group",
                name: name.trim(),
                description: description.trim(),
                parentGroupId: parentGroupId || null,
              }
            : {
                kind: "category",
                name: name.trim(),
                description: description.trim(),
                classificationType,
              };

      const res = await fetch("/api/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to save", "error");
        return;
      }
      setUnits(d.units || []);
      setGroups(d.groups || []);
      setCategories(d.categories || []);
      setConversions(d.conversions || []);
      setName("");
      setShortName("");
      setDescription("");
      setParentGroupId("");
      showToast(`${label} added successfully!`, "success");
    } catch {
      showToast("Network error while saving.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveConversion(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/inventory/templates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromUnit: convFrom,
          toUnit: convTo,
          factor: Number(convFactor),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to save conversion", "error");
        return;
      }
      setConversions(d.conversions || []);
      showToast("Unit conversion rule saved.", "success");
    } catch {
      showToast("Network error saving conversion.", "error");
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
      setConversions(d.conversions || []);
      showToast(`${label} removed.`, "success");
    } catch {
      showToast("Network error while deleting.", "error");
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-[#EAECF0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4 dark:border-slate-800">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033] dark:text-slate-100">
            {mode === "units"
              ? "Units of Measure & Conversions"
              : mode === "categories"
                ? "Stock Categories (Independent Classification)"
                : "Stock Groups & Subgroups"}
          </h3>
          <p className="text-[12px] text-[#667085] dark:text-slate-400">
            {mode === "units"
              ? "Manage item units, measurement types, decimal precision, and unit conversion factors."
              : mode === "categories"
                ? "Classify products independently by Material Type, Brand, Grade, Size, or Application."
                : "Organize products into hierarchical Stock Groups and Subgroups."}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            mode === "units"
              ? "Unit Name (e.g. Cement Bag)"
              : mode === "categories"
                ? "Category Name (e.g. Grade Fe-550D)"
                : "Stock Group Name (e.g. TMT Rebars)"
          }
          className="h-9 min-w-[180px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] dark:border-slate-700 dark:bg-slate-800"
        />

        {mode === "units" ? (
          <>
            <input
              type="text"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="Symbol (bag)"
              className="h-9 w-28 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={measurementType}
              onChange={(e) => setMeasurementType(e.target.value)}
              className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="count">Count</option>
              <option value="weight">Weight</option>
              <option value="volume">Volume</option>
              <option value="length">Length</option>
              <option value="area">Area</option>
              <option value="pack">Pack</option>
            </select>
            <input
              type="number"
              min={0}
              max={4}
              value={decimalPlaces}
              onChange={(e) => setDecimalPlaces(e.target.value)}
              title="Decimal Places"
              className="h-9 w-20 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            />
          </>
        ) : mode === "groups" ? (
          <>
            <select
              value={parentGroupId}
              onChange={(e) => setParentGroupId(e.target.value)}
              className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Top-Level Group</option>
              {groups
                .filter((g) => !g.parent_group_id)
                .map((g) => (
                  <option key={String(g.id)} value={String(g.id)}>
                    Subgroup of: {String(g.name)}
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="h-9 min-w-[160px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            />
          </>
        ) : (
          <>
            <select
              value={classificationType}
              onChange={(e) => setClassificationType(e.target.value)}
              className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="general">General</option>
              <option value="material_type">Material Type</option>
              <option value="brand">Brand</option>
              <option value="grade_quality">Grade / Quality</option>
              <option value="size_dimension">Size / Dimension</option>
              <option value="application">Application</option>
              <option value="condition">Product Condition</option>
            </select>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="h-9 min-w-[160px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] dark:border-slate-700 dark:bg-slate-800"
            />
          </>
        )}

        <CustomButton type="submit" size="sm" disabled={submitting}>
          <Plus className="h-3.5 w-3.5" />
          {submitting ? "Adding..." : `Add ${label}`}
        </CustomButton>
      </form>

      {mode === "units" ? (
        <div className="space-y-5">
          <CustomTable
            headers={["Unit Name", "Symbol", "Type", "Decimals", "Products", "Action"]}
          >
            {units.map((u) => (
              <tr key={String(u.id)}>
                <td className="px-4 py-2.5 font-medium text-[#172033] dark:text-slate-100">
                  {String(u.name)}
                </td>
                <td className="px-4 py-2.5 font-mono text-[12px]">{String(u.short_name)}</td>
                <td className="px-4 py-2.5 capitalize text-[12px]">
                  {String(u.measurement_type || "count")}
                </td>
                <td className="px-4 py-2.5 text-[12px]">{Number(u.decimal_places || 0)}</td>
                <td className="px-4 py-2.5">
                  <CustomBadge tone="blue">{Number(u.product_count || 0)} items</CustomBadge>
                </td>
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

          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-xs font-bold text-[#172033] dark:text-slate-100">
              Configurable Unit Conversion Rules (e.g., 1 Bag = 50 Kg, 1 Brass = 100 CFT)
            </p>
            <form onSubmit={handleSaveConversion} className="flex flex-wrap items-center gap-2 text-xs">
              <span>1</span>
              <input
                value={convFrom}
                onChange={(e) => setConvFrom(e.target.value)}
                placeholder="From (bag)"
                className="h-8 w-24 rounded-lg border border-[#D0D5DD] bg-white px-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <span>=</span>
              <input
                type="number"
                step="any"
                value={convFactor}
                onChange={(e) => setConvFactor(e.target.value)}
                className="h-8 w-28 rounded-lg border border-[#D0D5DD] bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                value={convTo}
                onChange={(e) => setConvTo(e.target.value)}
                placeholder="Base (kg)"
                className="h-8 w-24 rounded-lg border border-[#D0D5DD] bg-white px-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <CustomButton type="submit" size="sm" variant="secondary" disabled={submitting}>
                Save Rule
              </CustomButton>
            </form>
            {conversions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {conversions.map((c) => (
                  <span
                    key={String(c.id)}
                    className="rounded-lg border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-mono dark:border-slate-700 dark:bg-slate-900"
                  >
                    1 {String(c.from_unit)} = {Number(c.factor)} {String(c.to_unit)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <CustomTable
          headers={[
            label,
            mode === "groups" ? "Parent Group" : "Classification",
            "Description",
            "Products",
            "Action",
          ]}
        >
          {(mode === "categories" ? categories : groups).map((g) => (
            <tr key={String(g.id)}>
              <td className="px-4 py-2.5 font-medium text-[#172033] dark:text-slate-100">
                {g.parent_name ? `↳ ${String(g.name)}` : String(g.name)}
              </td>
              <td className="px-4 py-2.5 text-[12px] text-[#667085] capitalize">
                {mode === "groups"
                  ? String(g.parent_name || "Top-level")
                  : String(g.classification_type || "general").replace(/_/g, " ")}
              </td>
              <td className="px-4 py-2.5 text-[12px] text-[#667085]">
                {String(g.description || "—")}
              </td>
              <td className="px-4 py-2.5">
                <CustomBadge tone="blue">{Number(g.product_count || 0)} items</CustomBadge>
              </td>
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
