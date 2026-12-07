"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquare } from "lucide-react";

export function SupportFormClient() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      const data = (await res.json()) as { error?: string; queryNo?: string };
      if (!res.ok) {
        setError(data.error || "Unable to send your query.");
        return;
      }
      setSubmittedRef(data.queryNo || "Submitted");
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (submittedRef) {
    return (
      <div className="mt-7 rounded-2xl border border-[#DCFCE7] bg-[#ECFDF5] p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#10B981]" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold text-[#171C31]">
          Query Received ({submittedRef})
        </h2>
        <p className="mt-1.5 text-sm text-[#475467]">
          Our support team has received your message in real time and will respond to your email shortly.
        </p>
        <button
          type="button"
          onClick={() => setSubmittedRef(null)}
          className="mt-4 rounded-full bg-[#171C31] px-5 py-2 text-xs font-semibold text-white hover:bg-[#252C49] cursor-pointer"
        >
          Send Another Query
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-7 space-y-4">
      {error && (
        <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="support-name" className="block text-xs font-semibold text-[#171C31] mb-1.5">
            Full Name *
          </label>
          <input
            id="support-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="support-email" className="block text-xs font-semibold text-[#171C31] mb-1.5">
            Email Address *
          </label>
          <input
            id="support-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@business.in"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="support-phone" className="block text-xs font-semibold text-[#171C31] mb-1.5">
            Phone / WhatsApp (Optional)
          </label>
          <input
            id="support-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="support-subject" className="block text-xs font-semibold text-[#171C31] mb-1.5">
            Subject (Optional)
          </label>
          <input
            id="support-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Plan, GST Setup, or Demo"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="support-message" className="block text-xs font-semibold text-[#171C31] mb-1.5">
          Message *
        </label>
        <textarea
          id="support-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your business or question..."
          className="w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] p-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#171C31] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#252C49] disabled:opacity-60 cursor-pointer"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span>{loading ? "Sending..." : "Send Message"}</span>
      </button>
    </form>
  );
}
