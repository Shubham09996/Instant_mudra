import React, { useState } from "react";
import { API_BASE_URL } from "../../utils/api";
import { toast } from "sonner";
import { Phone, MessageSquare, Mail, Copy } from "lucide-react";

export default function ContactActions({ loanId, mobile = "", email = "", onAction, disabled = false }: { loanId: string; mobile?: string; email?: string; onAction?: () => void; disabled?: boolean }) {
  const templates = {
    sms: ["Please share documents.", "Your OTP is 1234"],
    email: ["Welcome to Friendly Salary", "Documents required for loan processing"]
  };

  const addLog = async (action: string, details: string) => {
    if (disabled) {
      toast.error("Lead is rejected. Contact actions and logging are locked.");
      return;
    }
    try {
      const userId = String(loanId || '').replace('FL-LEAD-', '').replace('GP-LEAD-', '').replace('USR-', '');
      await fetch(`${API_BASE_URL}/telecaller/leads/${userId}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, details }),
        credentials: 'include'
      });
      if (onAction) onAction();
    } catch (err) {
      console.error('Failed to save log', err);
    }
  };

  const sendSms = async (text: string) => {
    if (disabled) {
      toast.error("Lead is rejected. SMS action is locked.");
      return;
    }
    await addLog('SMS SENT', text);
    toast.success(`SMS dispatched to ${mobile || 'customer'}: "${text}"`);
  };

  const sendEmail = async (subj: string) => {
    if (disabled) {
      toast.error("Lead is rejected. Email action is locked.");
      return;
    }
    await addLog('EMAIL SENT', subj);
    toast.success(`Email queued to ${email || 'customer'}: "${subj}"`);
  };

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-2xs">
      <div className="px-4 py-2.5 text-white text-xs font-bold bg-[#0f172a] flex items-center justify-between">
        <span>QUICK CONTACT ACTIONS</span>
        <span className="text-[10px] text-stone-400 font-medium">Logged in Audit Trail</span>
      </div>
      <div className="p-4">
        <div className="flex gap-2.5 flex-wrap">
          {!disabled && (
            <>
              <a
                href={`tel:${mobile}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
              >
                <Phone size={13} />
                <span>Call</span>
              </a>
              <button
                onClick={() => sendSms(templates.sms[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
              >
                <MessageSquare size={13} />
                <span>Send SMS</span>
              </button>
              <button
                onClick={() => sendEmail(templates.email[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
              >
                <Mail size={13} />
                <span>Send Email</span>
              </button>
            </>
          )}
          <button
            onClick={() => {
              if (!mobile) return;
              navigator.clipboard?.writeText(mobile);
              toast.success("Mobile number copied to clipboard!");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold border border-stone-200 shadow-2xs hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
          >
            <Copy size={13} />
            <span>Copy Mobile</span>
          </button>
        </div>

        <div className="mt-3">
          <p className="text-[11px] text-stone-500">Actions are logged in the Application Log History automatically.</p>
        </div>
      </div>
    </div>
  );
}
