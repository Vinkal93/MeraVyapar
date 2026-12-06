import crypto from "node:crypto";
import {
  INDUSTRY_TEMPLATES,
  type BusinessNatureCode,
  type IndustryTemplate,
} from "@/config/industry-templates";
import { recordAuditEvent } from "./audit-service";
import { getDb } from "./db";
import { normalizeUnitCode } from "./unit-conversion-service";

export type ConflictPolicy = "skip" | "merge" | "rename";

export interface AppliedTemplateRecord {
  code: BusinessNatureCode;
  version: string;
  appliedAt: string;
  isPrimary: boolean;
}

export function getTemplateByCode(code: string): IndustryTemplate {
  return (
    INDUSTRY_TEMPLATES[code as BusinessNatureCode] || INDUSTRY_TEMPLATES.custom
  );
}

export function getBusinessSetupStatus(businessId: string) {
  const db = getDb();
  const biz = db
    .prepare(
      `SELECT id, name, business_type, primary_business_nature,
              COALESCE(secondary_business_natures_json, '[]') as secondary_json,
              COALESCE(trade_mode, 'retail') as trade_mode,
              COALESCE(setup_completed, 0) as setup_completed,
              COALESCE(applied_templates_json, '[]') as applied_json
       FROM businesses WHERE id = ?`
    )
    .get(businessId) as
    | {
        id: string;
        name: string;
        business_type: string;
        primary_business_nature: string | null;
        secondary_json: string;
        trade_mode: string;
        setup_completed: number;
        applied_json: string;
      }
    | undefined;

  if (!biz) throw new Error("Business not found.");

  let secondaryNatures: BusinessNatureCode[] = [];
  let appliedTemplates: AppliedTemplateRecord[] = [];
  try {
    secondaryNatures = JSON.parse(biz.secondary_json || "[]");
  } catch {
    secondaryNatures = [];
  }
  try {
    appliedTemplates = JSON.parse(biz.applied_json || "[]");
  } catch {
    appliedTemplates = [];
  }

  const counts = {
    groups: (
      db
        .prepare("SELECT COUNT(*) as c FROM stock_groups WHERE business_id = ? AND is_active = 1")
        .get(businessId) as { c: number }
    ).c,
    categories: (
      db
        .prepare("SELECT COUNT(*) as c FROM stock_categories WHERE business_id = ? AND is_active = 1")
        .get(businessId) as { c: number }
    ).c,
    units: (
      db
        .prepare("SELECT COUNT(*) as c FROM inventory_units WHERE business_id = ? AND is_active = 1")
        .get(businessId) as { c: number }
    ).c,
    conversions: (
      db
        .prepare("SELECT COUNT(*) as c FROM unit_conversions WHERE business_id = ? AND is_active = 1")
        .get(businessId) as { c: number }
    ).c,
    products: (
      db
        .prepare("SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1")
        .get(businessId) as { c: number }
    ).c,
  };

  return {
    businessId: biz.id,
    primaryNature: (biz.primary_business_nature || null) as BusinessNatureCode | null,
    secondaryNatures,
    tradeMode: biz.trade_mode as "retail" | "wholesale" | "both",
    setupCompleted: Boolean(biz.setup_completed),
    appliedTemplates,
    counts,
  };
}

export function previewIndustryTemplate(
  businessId: string,
  templateCodes: BusinessNatureCode[]
) {
  const db = getDb();
  const uniqueCodes = Array.from(new Set(templateCodes)).filter(
    (c) => Boolean(INDUSTRY_TEMPLATES[c])
  );

  const existingGroupNames = new Set(
    (
      db
        .prepare("SELECT LOWER(name) as n FROM stock_groups WHERE business_id = ?")
        .all(businessId) as Array<{ n: string }>
    ).map((r) => r.n)
  );
  const existingCatNames = new Set(
    (
      db
        .prepare("SELECT LOWER(name) as n FROM stock_categories WHERE business_id = ?")
        .all(businessId) as Array<{ n: string }>
    ).map((r) => r.n)
  );
  const existingUnitCodes = new Set(
    (
      db
        .prepare("SELECT LOWER(short_name) as s FROM inventory_units WHERE business_id = ?")
        .all(businessId) as Array<{ s: string }>
    ).map((r) => r.s)
  );

  const groups: Array<{ name: string; parent?: string; exists: boolean }> = [];
  const categories: Array<{
    name: string;
    classificationType: string;
    exists: boolean;
  }> = [];
  const units: Array<{
    name: string;
    shortName: string;
    measurementType: string;
    exists: boolean;
  }> = [];
  const conversions: Array<{
    fromUnit: string;
    toUnit: string;
    factor: number;
    isConfigurable: boolean;
  }> = [];

  const seenG = new Set<string>();
  const seenC = new Set<string>();
  const seenU = new Set<string>();
  const seenConv = new Set<string>();

  for (const code of uniqueCodes) {
    const tpl = getTemplateByCode(code);
    for (const g of tpl.stockGroups) {
      const k = g.name.toLowerCase();
      if (!seenG.has(k)) {
        seenG.add(k);
        groups.push({ name: g.name, exists: existingGroupNames.has(k) });
      }
      for (const sub of g.subgroups || []) {
        const sk = sub.toLowerCase();
        if (!seenG.has(sk)) {
          seenG.add(sk);
          groups.push({
            name: sub,
            parent: g.name,
            exists: existingGroupNames.has(sk),
          });
        }
      }
    }
    for (const c of tpl.stockCategories) {
      const k = c.name.toLowerCase();
      if (!seenC.has(k)) {
        seenC.add(k);
        categories.push({
          name: c.name,
          classificationType: c.classificationType,
          exists: existingCatNames.has(k),
        });
      }
    }
    for (const u of tpl.units) {
      const k = normalizeUnitCode(u.shortName);
      if (!seenU.has(k)) {
        seenU.add(k);
        units.push({
          name: u.name,
          shortName: u.shortName,
          measurementType: u.measurementType,
          exists: existingUnitCodes.has(k),
        });
      }
    }
    for (const conv of tpl.unitConversions) {
      const k = `${normalizeUnitCode(conv.fromUnit)}->${normalizeUnitCode(conv.toUnit)}`;
      if (!seenConv.has(k)) {
        seenConv.add(k);
        conversions.push({
          fromUnit: conv.fromUnit,
          toUnit: conv.toUnit,
          factor: conv.factor,
          isConfigurable: conv.isConfigurable,
        });
      }
    }
  }

  return {
    templates: uniqueCodes.map((c) => ({
      code: c,
      label: INDUSTRY_TEMPLATES[c].label,
      version: INDUSTRY_TEMPLATES[c].version,
    })),
    groups,
    categories,
    units,
    conversions,
    conflicts: {
      groups: groups.filter((g) => g.exists).map((g) => g.name),
      categories: categories.filter((c) => c.exists).map((c) => c.name),
      units: units.filter((u) => u.exists).map((u) => u.shortName),
    },
  };
}

export function applyIndustryTemplate(
  businessId: string,
  userId: string,
  userName: string,
  input: {
    primaryNature: BusinessNatureCode;
    secondaryNatures?: BusinessNatureCode[];
    tradeMode?: "retail" | "wholesale" | "both";
    conflictPolicy?: ConflictPolicy;
    markSetupCompleted?: boolean;
  }
) {
  const db = getDb();
  const primary = input.primaryNature;
  if (!INDUSTRY_TEMPLATES[primary]) {
    throw new Error(`Unsupported business nature template: ${primary}`);
  }

  const currentStatus = getBusinessSetupStatus(businessId);
  const secondary = Array.from(
    new Set(
      (input.secondaryNatures !== undefined
        ? input.secondaryNatures
        : currentStatus.secondaryNatures
      ).filter((c) => c !== primary && Boolean(INDUSTRY_TEMPLATES[c]))
    )
  );
  const conflictPolicy: ConflictPolicy = input.conflictPolicy || "skip";
  const allCodes: BusinessNatureCode[] = [primary, ...secondary];

  const existingAppliedMap = new Map<string, AppliedTemplateRecord>(
    currentStatus.appliedTemplates.map((r) => [r.code, r])
  );

  const summary = {
    groupsAdded: 0,
    groupsSkipped: 0,
    categoriesAdded: 0,
    categoriesSkipped: 0,
    unitsAdded: 0,
    unitsSkipped: 0,
    conversionsAdded: 0,
  };

  db.exec("BEGIN");
  try {
    for (const code of allCodes) {
      const tpl = getTemplateByCode(code);

      // 1. Units (idempotent)
      for (const u of tpl.units) {
        const short = normalizeUnitCode(u.shortName);
        const existingUnit = db
          .prepare(
            "SELECT id FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = ? LIMIT 1"
          )
          .get(businessId, short) as { id: string } | undefined;

        if (!existingUnit) {
          db.prepare(
            `INSERT INTO inventory_units (
               id, business_id, name, short_name, decimal_places, measurement_type,
               base_unit_code, conversion_factor, is_configurable, template_code, is_active
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
          ).run(
            `unit_${crypto.randomUUID()}`,
            businessId,
            u.name,
            u.shortName,
            u.decimalPlaces,
            u.measurementType,
            u.baseUnitCode || null,
            u.conversionFactor ?? 1,
            u.isConfigurable ? 1 : 0,
            code
          );
          summary.unitsAdded++;
        } else if (conflictPolicy === "merge") {
          db.prepare(
            `UPDATE inventory_units
             SET measurement_type = COALESCE(measurement_type, ?),
                 base_unit_code = COALESCE(base_unit_code, ?),
                 template_code = COALESCE(template_code, ?)
             WHERE id = ?`
          ).run(u.measurementType, u.baseUnitCode || null, code, existingUnit.id);
          summary.unitsSkipped++;
        } else {
          summary.unitsSkipped++;
        }
      }

      // 2. Unit conversions (idempotent)
      for (const conv of tpl.unitConversions) {
        const from = normalizeUnitCode(conv.fromUnit);
        const to = normalizeUnitCode(conv.toUnit);
        const existingConv = db
          .prepare(
            `SELECT id FROM unit_conversions
             WHERE business_id = ? AND product_id IS NULL AND LOWER(from_unit) = ? AND LOWER(to_unit) = ? LIMIT 1`
          )
          .get(businessId, from, to) as { id: string } | undefined;

        if (!existingConv) {
          db.prepare(
            `INSERT INTO unit_conversions (
               id, business_id, product_id, from_unit, to_unit, factor, measurement_type, is_configurable, is_active
             ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 1)`
          ).run(
            `uconv_${crypto.randomUUID()}`,
            businessId,
            from,
            to,
            conv.factor,
            conv.measurementType,
            conv.isConfigurable ? 1 : 0
          );
          summary.conversionsAdded++;
        }
      }

      // 3. Stock Groups + Nested Subgroups (idempotent, never overwrite existing)
      for (const g of tpl.stockGroups) {
        let parentId: string | null = null;
        const existingParent = db
          .prepare(
            "SELECT id FROM stock_groups WHERE business_id = ? AND LOWER(name) = LOWER(?) LIMIT 1"
          )
          .get(businessId, g.name) as { id: string } | undefined;

        if (!existingParent) {
          parentId = `sgrp_${crypto.randomUUID()}`;
          db.prepare(
            `INSERT INTO stock_groups (
               id, business_id, name, description, parent_group_id, template_code, source_template_version, is_active
             ) VALUES (?, ?, ?, ?, NULL, ?, ?, 1)`
          ).run(parentId, businessId, g.name, g.description, code, tpl.version);
          summary.groupsAdded++;
        } else {
          parentId = existingParent.id;
          if (conflictPolicy === "rename") {
            const renamed = `${g.name} (${tpl.label})`;
            const renamedExists = db
              .prepare(
                "SELECT id FROM stock_groups WHERE business_id = ? AND LOWER(name) = LOWER(?) LIMIT 1"
              )
              .get(businessId, renamed) as { id: string } | undefined;
            if (!renamedExists) {
              parentId = `sgrp_${crypto.randomUUID()}`;
              db.prepare(
                `INSERT INTO stock_groups (
                   id, business_id, name, description, parent_group_id, template_code, source_template_version, is_active
                 ) VALUES (?, ?, ?, ?, NULL, ?, ?, 1)`
              ).run(parentId, businessId, renamed, g.description, code, tpl.version);
              summary.groupsAdded++;
            } else {
              summary.groupsSkipped++;
            }
          } else {
            summary.groupsSkipped++;
          }
        }

        for (const sub of g.subgroups || []) {
          const existingSub = db
            .prepare(
              "SELECT id FROM stock_groups WHERE business_id = ? AND LOWER(name) = LOWER(?) LIMIT 1"
            )
            .get(businessId, sub) as { id: string } | undefined;
          if (!existingSub) {
            db.prepare(
              `INSERT INTO stock_groups (
                 id, business_id, name, description, parent_group_id, template_code, source_template_version, is_active
               ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
            ).run(
              `sgrp_${crypto.randomUUID()}`,
              businessId,
              sub,
              `${g.name} subgroup`,
              parentId,
              code,
              tpl.version
            );
            summary.groupsAdded++;
          } else {
            summary.groupsSkipped++;
          }
        }
      }

      // 4. Stock Categories (independent classification, never GST rates)
      for (const c of tpl.stockCategories) {
        const existingCat = db
          .prepare(
            "SELECT id FROM stock_categories WHERE business_id = ? AND LOWER(name) = LOWER(?) LIMIT 1"
          )
          .get(businessId, c.name) as { id: string } | undefined;

        if (!existingCat) {
          db.prepare(
            `INSERT INTO stock_categories (
               id, business_id, name, description, classification_type, template_code, is_active
             ) VALUES (?, ?, ?, ?, ?, ?, 1)`
          ).run(
            `scat_${crypto.randomUUID()}`,
            businessId,
            c.name,
            c.description,
            c.classificationType,
            code
          );
          summary.categoriesAdded++;
        } else if (conflictPolicy === "rename") {
          const renamed = `${c.name} (${tpl.label})`;
          const renamedExists = db
            .prepare(
              "SELECT id FROM stock_categories WHERE business_id = ? AND LOWER(name) = LOWER(?) LIMIT 1"
            )
            .get(businessId, renamed) as { id: string } | undefined;
          if (!renamedExists) {
            db.prepare(
              `INSERT INTO stock_categories (
                 id, business_id, name, description, classification_type, template_code, is_active
               ) VALUES (?, ?, ?, ?, ?, ?, 1)`
            ).run(
              `scat_${crypto.randomUUID()}`,
              businessId,
              renamed,
              c.description,
              c.classificationType,
              code
            );
            summary.categoriesAdded++;
          } else {
            summary.categoriesSkipped++;
          }
        } else {
          summary.categoriesSkipped++;
        }
      }

      const nowIso = new Date().toISOString();
      existingAppliedMap.set(code, {
        code,
        version: tpl.version,
        appliedAt: nowIso,
        isPrimary: code === primary,
      });

      db.prepare(
        `INSERT INTO business_template_applications (
           id, business_id, template_code, template_version, is_primary, conflict_policy, summary_json, applied_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `bta_${crypto.randomUUID()}`,
        businessId,
        code,
        tpl.version,
        code === primary ? 1 : 0,
        conflictPolicy,
        JSON.stringify(summary),
        userId
      );
    }

    const appliedList = Array.from(existingAppliedMap.values()).map((r) => ({
      ...r,
      isPrimary: r.code === primary,
    }));

    db.prepare(
      `UPDATE businesses
       SET primary_business_nature = ?,
           secondary_business_natures_json = ?,
           trade_mode = ?,
           setup_completed = CASE WHEN ? = 1 THEN 1 ELSE setup_completed END,
           applied_templates_json = ?,
           business_type = COALESCE(business_type, ?),
           updated_by = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      primary,
      JSON.stringify(secondary),
      input.tradeMode || currentStatus.tradeMode || "retail",
      input.markSetupCompleted === false ? 0 : 1,
      JSON.stringify(appliedList),
      primary,
      userName,
      businessId
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "settings",
      actionType: "Industry Template Applied",
      entityType: "business",
      entityId: businessId,
      description: `Applied ${primary}${secondary.length ? ` + ${secondary.join(", ")}` : ""} (added ${summary.groupsAdded} groups, ${summary.categoriesAdded} categories, ${summary.unitsAdded} units)`,
      afterState: { primary, secondary, conflictPolicy, summary },
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    status: getBusinessSetupStatus(businessId),
    summary,
  };
}
