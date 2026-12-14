import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { Calculator } from "lucide-react";
import {  } from "../../app/data";
import type { Loan } from "../../app/data";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose, DialogFooter } from "../../components/ui/dialog";

export function CalculatorDialog() {
  const [loanAmount, setLoanAmount] = useState(5000);
  const [tenureDays, setTenureDays] = useState(14);
  const [dailyRate, setDailyRate] = useState(1.0);
  const [loanDate, setLoanDate] = useState(() => new Date().toISOString().slice(0, 10));

  const principal = Number(loanAmount) || 0;
  const rate = Number(dailyRate) || 0;
  const days = Number(tenureDays) || 0;
  const totalInterest = Number(((principal * rate * days) / 100).toFixed(2));
  const totalRepayable = Number((principal + totalInterest).toFixed(2));
  const dueDate = (() => {
    const date = new Date(loanDate);
    if (Number.isNaN(date.getTime())) return new Date();
    date.setDate(date.getDate() + days);
    return date;
  })();

  const clearFields = () => {
    setLoanAmount(5000);
    setTenureDays(14);
    setDailyRate(1.0);
    setLoanDate(new Date().toISOString().slice(0, 10));
  };

  return (
    <Dialog>
      <DialogTrigger className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition cursor-pointer hover:border-slate-300">
        <Calculator size={14} className="text-rose-500" /> PayDay Calculator
      </DialogTrigger>
      <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-200/60 shadow-2xl rounded-[28px] p-6 overflow-hidden font-sans">
        <DialogHeader className="space-y-1 text-left pt-1">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-gradient-to-br from-teal-600 to-emerald-700 rounded-xl text-white shadow-xs">
              <Calculator size={18} />
            </div>
            <div>
              <DialogTitle className="text-xl font-black text-slate-900 tracking-tight">Payday Loan Calculator</DialogTitle>
              <DialogDescription className="text-xs text-slate-500 font-medium">Calculate total payable amount & daily interest instantly.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="mt-4 space-y-3.5">
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Loan Amount (₹)</label>
            <input
              type="number"
              value={loanAmount}
              min={1000}
              max={150000}
              step={500}
              onChange={(event) => setLoanAmount(Number(event.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-600 focus:bg-white focus:ring-1 focus:ring-teal-500 transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Tenure (days)</label>
              <input
                type="number"
                value={tenureDays}
                min={1}
                max={45}
                step={1}
                onChange={(event) => setTenureDays(Number(event.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-600 focus:bg-white focus:ring-1 focus:ring-teal-500 transition"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Daily Rate (%)</label>
              <input
                type="number"
                value={dailyRate}
                min={0}
                step={0.1}
                onChange={(event) => setDailyRate(Number(event.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-600 focus:bg-white focus:ring-1 focus:ring-teal-500 transition"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Loan Start Date</label>
            <input
              type="date"
              value={loanDate}
              onChange={(event) => setLoanDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-600 focus:bg-white focus:ring-1 focus:ring-teal-500 transition"
            />
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-4 shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Principal Amount</span>
              <span className="font-bold text-slate-800">₹{principal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Total Interest ({days} days)</span>
              <span className="font-bold text-rose-600">₹{totalInterest.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Due Date</span>
              <span className="font-bold text-slate-800">{dueDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>
            <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-sm font-black text-slate-900">
              <span>Total Repayable</span>
              <span className="text-base font-black text-emerald-600">₹{totalRepayable.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={clearFields}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer shadow-2xs"
            >
              Reset
            </button>
            <DialogClose className="rounded-xl bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110 px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer shadow-xs">
              Close
            </DialogClose>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
