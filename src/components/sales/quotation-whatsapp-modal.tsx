"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Info, MessageCircle } from "lucide-react";
import {
  buildDefaultQuotationWhatsAppMessage,
  buildWhatsAppClickToChatUrl,
  formatWhatsAppNumber,
} from "@/lib/whatsapp-util";
import { CustomModal } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

export function QuotationWhatsAppModal({
  open,
  onClose,
  businessName,
  quotation,
}: {
  open: boolean;
  onClose: () => void;
  businessName: string;
  quotation: Record<string, unknown> | null;
}) {
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !quotation) return;
    const rawPhone = String(quotation.customer_phone || "");
    const formatted = formatWhatsAppNumber(rawPhone);
    setPhone(formatted.valid ? formatted.display : rawPhone);
    setError(null);
    setMessage(
      buildDefaultQuotationWhatsAppMessage({
        businessName: businessName || "Mera Vyapar",
        customerName: String(quotation.customer_name || "Customer"),
        quotationNo: String(quotation.quotation_no || ""),
        quotationDate: String(quotation.quotation_date || ""),
        validUntil: quotation.valid_until ? String(quotation.valid_until) : null,
        totalAmount: Number(quotation.total_amount || 0),
      })
    );
  }, [open, quotation, businessName]);

  if (!open || !quotation) return null;

  const handleOpenWhatsApp = () => {
    const check = formatWhatsAppNumber(phone);
    if (!check.valid) {
      setError(check.error || "Invalid WhatsApp number.");
      return;
    }
    if (!message.trim()) {
      setError("Message cannot be empty.");
      return;
    }
    setError(null);
    const url = buildWhatsAppClickToChatUrl(check.e164Digits, message);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={`Send Quotation ${String(quotation.quotation_no)} via WhatsApp`}
      subtitle={`Customer: ${String(quotation.customer_name)} • Total: ₹${Number(
        quotation.total_amount || 0
      ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 flex items-start gap-2.5 text-emerald-900">
          <Info className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <strong>Click-to-Chat Mode:</strong> Clicking &ldquo;Open WhatsApp&rdquo; launches WhatsApp Web or Mobile with this pre-filled message. <strong>Please press Send inside WhatsApp</strong> to deliver it to the customer.
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#172033] mb-1">
            Recipient WhatsApp / Mobile Number (with Country Code) *
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            placeholder="+91 98765 43210"
            className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 font-mono"
          />
        </div>

        <div>
          <label className="block font-semibold text-[#172033] mb-1">
            Editable WhatsApp Message
          </label>
          <textarea
            rows={8}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl border border-[#EAECF0] p-3 text-xs leading-relaxed"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-medium">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-[#667085]">
            Download PDF first if you also want to attach the file in WhatsApp.
          </span>
          <div className="flex gap-2">
            <CustomButton type="button" variant="secondary" onClick={onClose}>
              Cancel
            </CustomButton>
            <CustomButton
              type="button"
              onClick={handleOpenWhatsApp}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp <ExternalLink className="h-3 w-3" />
            </CustomButton>
          </div>
        </div>
      </div>
    </CustomModal>
  );
}
