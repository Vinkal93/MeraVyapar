"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import type { SuActionCaller } from "./su-sections-core";
import type { SuControlSnapshot } from "./su-types";

type SeoTab = "overview" | "pages" | "blog" | "keywords" | "redirects";

export function SeoSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const { seo } = snapshot;
  const [tab, setTab] = useState<SeoTab>("overview");
  const [editingPage, setEditingPage] = useState<
    SuControlSnapshot["seo"]["pages"][number] | null
  >(null);
  const [editingBlog, setEditingBlog] = useState<{
    id?: string;
    slug: string;
    title: string;
    excerpt: string;
    content_md: string;
    category: string;
    status: string;
  } | null>(null);
  const [redirectForm, setRedirectForm] = useState({
    source_path: "",
    target_path: "",
    status_code: "301",
  });
  const [kwForm, setKwForm] = useState({
    cluster_name: "",
    intent: "commercial",
    primary_keyword: "",
    secondary_keywords: "",
    target_url: "",
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["overview", "SEO Overview & Audit"],
            ["pages", `Page Metadata (${seo.pages.length})`],
            ["blog", `Blog CMS (${seo.blogPosts.length})`],
            ["keywords", `Keyword Map (${seo.keywords.length})`],
            ["redirects", `Redirects (${seo.redirects.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === id
                ? "bg-[#3478F6] text-white"
                : "bg-white dark:bg-slate-900 border border-[#EAECF0] dark:border-slate-800 text-[#475467] dark:text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Indexable Public Pages"
              value={`${seo.audit.indexablePages} / ${seo.audit.totalPages}`}
              subtext={seo.isProductionIndexable ? "Production Indexable" : "Staging Noindex"}
              tone="blue"
              icon={<Globe className="h-4 w-4" />}
            />
            <StatCard
              title="Critical / High Issues"
              value={`${seo.audit.criticalCount} / ${seo.audit.highCount}`}
              subtext={`${seo.audit.mediumCount} medium • ${seo.audit.lowCount} low`}
              tone={seo.audit.criticalCount + seo.audit.highCount > 0 ? "red" : "green"}
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <StatCard
              title="Published Blog Posts"
              value={String(seo.blogPosts.filter((b) => b.status === "published").length)}
              subtext={`${seo.keywords.length} keyword clusters`}
              tone="purple"
              icon={<FileText className="h-4 w-4" />}
            />
            <StatCard
              title="GSC Verification"
              value="CONFIGURED"
              subtext={`${seo.verificationToken.slice(0, 14)}...`}
              tone="green"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
          </div>

          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Sitemap, Robots & Verification</h3>
              <div className="flex items-center gap-3">
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#3478F6] hover:underline"
                >
                  /sitemap.xml <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#3478F6] hover:underline"
                >
                  /robots.txt <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            <p className="text-[#667085]">
              Site URL: <span className="font-mono">{seo.siteUrl}</span> • Google Tag:{" "}
              <span className="font-mono">{seo.verificationToken}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <div className="px-4 py-3 border-b border-[#EAECF0] dark:border-slate-800 text-sm font-semibold">
              Automated SEO Audit ({seo.audit.issues.length} findings)
            </div>
            {seo.audit.issues.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#10B981] font-semibold">
                Zero SEO audit issues detected across all {seo.audit.totalPages} public pages.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Severity</th>
                    <th className="py-2.5 px-4">Page</th>
                    <th className="py-2.5 px-4">Issue</th>
                    <th className="py-2.5 px-4">Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
                  {seo.audit.issues.map((iss, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-4">
                        <CustomBadge
                          tone={
                            iss.severity === "critical" || iss.severity === "high"
                              ? "red"
                              : "orange"
                          }
                        >
                          {iss.severity}
                        </CustomBadge>
                      </td>
                      <td className="py-2.5 px-4 font-mono">{iss.slug}</td>
                      <td className="py-2.5 px-4 font-medium">{iss.issue}</td>
                      <td className="py-2.5 px-4 text-[#667085]">{iss.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === "pages" && (
        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">URL Slug</th>
                <th className="py-3 px-4">SEO Title &amp; Description</th>
                <th className="py-3 px-4">Focus Keyword</th>
                <th className="py-3 px-4">Robots</th>
                <th className="py-3 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
              {seo.pages.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-[#3478F6]">
                    {p.slug}
                  </td>
                  <td className="py-3 px-4 max-w-md">
                    <p className="font-semibold truncate">{p.title}</p>
                    <p className="text-[11px] text-[#667085] line-clamp-1">{p.description}</p>
                  </td>
                  <td className="py-3 px-4">{p.focus_keyword || "—"}</td>
                  <td className="py-3 px-4">
                    <CustomBadge tone={p.robots_index ? "green" : "red"}>
                      {p.robots_index ? "index" : "noindex"}
                    </CustomBadge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditingPage({ ...p })}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </span>
                    </CustomButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "blog" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <CustomButton
              onClick={() =>
                setEditingBlog({
                  slug: "",
                  title: "",
                  excerpt: "",
                  content_md: "",
                  category: "Billing Software Guides",
                  status: "published",
                })
              }
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" />
                New Blog Article
              </span>
            </CustomButton>
          </div>
          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
                {seo.blogPosts.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold">{b.title}</p>
                      <p className="text-[11px] font-mono text-[#667085]">/blog/{b.slug}</p>
                    </td>
                    <td className="py-3 px-4">{b.category}</td>
                    <td className="py-3 px-4">
                      <CustomBadge tone={b.status === "published" ? "green" : "orange"}>
                        {b.status}
                      </CustomBadge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <CustomButton
                        size="sm"
                        variant="secondary"
                        onClick={() => setEditingBlog({ ...b })}
                      >
                        Edit
                      </CustomButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "keywords" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input
              placeholder="Cluster Name"
              value={kwForm.cluster_name}
              onChange={(e) => setKwForm({ ...kwForm, cluster_name: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Primary Keyword"
              value={kwForm.primary_keyword}
              onChange={(e) => setKwForm({ ...kwForm, primary_keyword: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Secondary Keywords"
              value={kwForm.secondary_keywords}
              onChange={(e) => setKwForm({ ...kwForm, secondary_keywords: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Target URL (/gst-billing-software)"
              value={kwForm.target_url}
              onChange={(e) => setKwForm({ ...kwForm, target_url: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <CustomButton
              size="sm"
              disabled={busy || !kwForm.primary_keyword || !kwForm.target_url}
              onClick={async () => {
                const ok = await callAction("seo_save_keyword", kwForm, "Keyword mapped");
                if (ok) {
                  setKwForm({
                    cluster_name: "",
                    intent: "commercial",
                    primary_keyword: "",
                    secondary_keywords: "",
                    target_url: "",
                  });
                }
              }}
            >
              Add Mapping
            </CustomButton>
          </div>
          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Cluster</th>
                  <th className="py-3 px-4">Primary Keyword</th>
                  <th className="py-3 px-4">Secondary Keywords</th>
                  <th className="py-3 px-4">Target URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
                {seo.keywords.map((k) => (
                  <tr key={k.id}>
                    <td className="py-3 px-4 font-semibold">{k.cluster_name}</td>
                    <td className="py-3 px-4 text-[#3478F6] font-medium">
                      {k.primary_keyword}
                    </td>
                    <td className="py-3 px-4 text-[#667085]">{k.secondary_keywords}</td>
                    <td className="py-3 px-4 font-mono">{k.target_url}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "redirects" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input
              placeholder="Source (/old-path)"
              value={redirectForm.source_path}
              onChange={(e) =>
                setRedirectForm({ ...redirectForm, source_path: e.target.value })
              }
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Target (/new-path)"
              value={redirectForm.target_path}
              onChange={(e) =>
                setRedirectForm({ ...redirectForm, target_path: e.target.value })
              }
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <select
              value={redirectForm.status_code}
              onChange={(e) =>
                setRedirectForm({ ...redirectForm, status_code: e.target.value })
              }
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="301">301 Permanent</option>
              <option value="302">302 Temporary</option>
            </select>
            <CustomButton
              size="sm"
              disabled={busy || !redirectForm.source_path || !redirectForm.target_path}
              onClick={async () => {
                const ok = await callAction(
                  "seo_save_redirect",
                  { ...redirectForm, status_code: Number(redirectForm.status_code) },
                  "Redirect saved"
                );
                if (ok) setRedirectForm({ source_path: "", target_path: "", status_code: "301" });
              }}
            >
              Add Redirect
            </CustomButton>
          </div>
          <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
                {seo.redirects.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#667085]">
                      No custom redirects configured.
                    </td>
                  </tr>
                ) : (
                  seo.redirects.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono">{r.source_path}</td>
                      <td className="py-3 px-4 font-mono text-[#3478F6]">{r.target_path}</td>
                      <td className="py-3 px-4">{r.status_code}</td>
                      <td className="py-3 px-4 text-right">
                        <CustomButton
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            callAction("seo_delete_redirect", { id: r.id }, "Redirect deleted")
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </CustomButton>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Metadata Editor + SERP Snippet Preview */}
      <CustomModal
        open={Boolean(editingPage)}
        onClose={() => setEditingPage(null)}
        title={`Edit SEO: ${editingPage?.slug}`}
        subtitle="Changes immediately update live public HTML metadata & sitemap."
        maxWidthClass="max-w-xl"
      >
        {editingPage && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-[#EAECF0] dark:border-slate-800 bg-[#F9FAFB] dark:bg-slate-800/60 p-3.5 space-y-1">
              <p className="text-[11px] text-[#667085] flex items-center gap-1">
                <Search className="h-3 w-3" /> Google SERP Snippet Preview
              </p>
              <p className="text-xs text-[#006621] font-mono">
                {seo.siteUrl}
                {editingPage.slug === "/" ? "" : editingPage.slug}
              </p>
              <p className="text-sm font-semibold text-[#1A0DAB] dark:text-blue-400">
                {editingPage.title || "Untitled Page"}
              </p>
              <p className="text-xs text-[#545454] dark:text-slate-300">
                {editingPage.description || "No meta description set."}
              </p>
            </div>

            <div>
              <label className="font-medium block mb-1">
                SEO Title ({editingPage.title.length} chars)
              </label>
              <input
                value={editingPage.title}
                onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">
                Meta Description ({editingPage.description.length} chars)
              </label>
              <textarea
                rows={3}
                value={editingPage.description}
                onChange={(e) =>
                  setEditingPage({ ...editingPage, description: e.target.value })
                }
                className="w-full p-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Canonical Path</label>
                <input
                  value={editingPage.canonical_url || editingPage.slug}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, canonical_url: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Focus Keyword</label>
                <input
                  value={editingPage.focus_keyword || ""}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, focus_keyword: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={Boolean(editingPage.robots_index)}
                onChange={(e) =>
                  setEditingPage({ ...editingPage, robots_index: e.target.checked ? 1 : 0 })
                }
              />
              Allow Search Indexing (index, follow)
            </label>
            <div className="flex justify-end gap-2 pt-3">
              <CustomButton variant="secondary" onClick={() => setEditingPage(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                disabled={busy}
                onClick={async () => {
                  const ok = await callAction(
                    "seo_save_page",
                    {
                      ...editingPage,
                      robots_index: Boolean(editingPage.robots_index),
                      robots_follow: Boolean(editingPage.robots_follow),
                    },
                    `Updated SEO metadata for ${editingPage.slug}`
                  );
                  if (ok) setEditingPage(null);
                }}
              >
                Save &amp; Publish Live
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>

      {/* Blog Editor Modal */}
      <CustomModal
        open={Boolean(editingBlog)}
        onClose={() => setEditingBlog(null)}
        title={editingBlog?.id ? "Edit Blog Article" : "New Blog Article"}
        maxWidthClass="max-w-xl"
      >
        {editingBlog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Title</label>
                <input
                  value={editingBlog.title}
                  onChange={(e) => setEditingBlog({ ...editingBlog, title: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">URL Slug</label>
                <input
                  value={editingBlog.slug}
                  onChange={(e) => setEditingBlog({ ...editingBlog, slug: e.target.value })}
                  placeholder="gst-billing-tips"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Category</label>
                <input
                  value={editingBlog.category}
                  onChange={(e) =>
                    setEditingBlog({ ...editingBlog, category: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Status</label>
                <select
                  value={editingBlog.status}
                  onChange={(e) =>
                    setEditingBlog({ ...editingBlog, status: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="review">In Review</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div>
              <label className="font-medium block mb-1">Excerpt</label>
              <input
                value={editingBlog.excerpt}
                onChange={(e) => setEditingBlog({ ...editingBlog, excerpt: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">Content (Markdown)</label>
              <textarea
                rows={6}
                value={editingBlog.content_md}
                onChange={(e) =>
                  setEditingBlog({ ...editingBlog, content_md: e.target.value })
                }
                className="w-full p-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <CustomButton variant="secondary" onClick={() => setEditingBlog(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                disabled={busy}
                onClick={async () => {
                  const ok = await callAction("seo_save_blog", editingBlog, "Blog article saved");
                  if (ok) setEditingBlog(null);
                }}
              >
                Save Article
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </div>
  );
}
