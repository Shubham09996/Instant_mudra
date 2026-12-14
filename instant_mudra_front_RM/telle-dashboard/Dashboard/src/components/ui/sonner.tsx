"use client";

import React from "react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group font-sans"
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "group toast font-sans rounded-2xl shadow-[0_10px_30px_-5px_rgba(0,0,0,0.12)] border border-stone-200/90 bg-white/95 backdrop-blur-md text-stone-800 text-xs font-semibold p-4 transition-all duration-300",
          description: "text-stone-500 text-[11px] font-normal mt-0.5",
          actionButton:
            "bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 text-white font-bold rounded-xl px-3.5 py-1.5 text-xs shadow-md shadow-teal-900/20 active:scale-95 transition-all",
          cancelButton:
            "bg-stone-100 text-stone-600 font-semibold rounded-xl px-3 py-1.5 text-xs hover:bg-stone-200 transition-colors",
          success:
            "!border-emerald-300/80 !bg-gradient-to-r !from-emerald-50/95 !to-teal-50/90 !text-emerald-950 shadow-emerald-900/10",
          error:
            "!border-rose-300/80 !bg-gradient-to-r !from-rose-50/95 !to-pink-50/90 !text-rose-950 shadow-teal-900/10",
          warning:
            "!border-amber-300/80 !bg-gradient-to-r !from-amber-50/95 !to-orange-50/90 !text-amber-950 shadow-amber-900/10",
          info:
            "!border-rose-300/80 !bg-gradient-to-r !from-rose-50/95 !via-pink-50/90 !to-white !text-rose-950 shadow-teal-900/10",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
