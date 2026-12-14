import React from "react";
import { Edit3, Loader2, Save, X } from "lucide-react";

export interface InlineFieldConfig {
  key: string;
  label: string;
  type?: "text" | "number" | "date" | "select" | "textarea" | "email" | "tel";
  options?: string[];
  placeholder?: string;
  maxLength?: number;
  uppercase?: boolean;
  mono?: boolean;
  colSpan2?: boolean;
  transform?: (val: string) => string;
  disabled?: boolean;
}

export function InlineEditTrigger({
  isEditing,
  onClick,
  label = "Edit",
  cancelLabel = "Cancel",
}: {
  isEditing: boolean;
  onClick: () => void;
  label?: string;
  cancelLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition active:scale-95 ${
        isEditing
          ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
          : "border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700"
      }`}
    >
      {isEditing ? <X size={11} /> : <Edit3 size={11} />}
      <span>{isEditing ? cancelLabel : label}</span>
    </button>
  );
}

export function InlineEditGrid({
  fields,
  values,
  onChange,
  onSubmit,
  onCancel,
  isSaving,
  saveLabel = "Save Changes",
  extraActions,
}: {
  fields: InlineFieldConfig[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  isSaving: boolean;
  saveLabel?: string;
  extraActions?: React.ReactNode;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50/90 p-3.5 rounded-xl border border-slate-200"
    >
      {fields.map((field) => {
        const val = values[field.key] ?? "";
        const baseInputClass = `w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500 ${
          field.mono ? "font-mono font-bold" : ""
        } ${field.uppercase ? "uppercase" : ""} ${field.disabled ? "bg-slate-100 text-slate-500 cursor-not-allowed" : ""}`;

        const handleValue = (raw: string) => {
          let next = field.transform ? field.transform(raw) : raw;
          if (field.uppercase) next = next.toUpperCase();
          onChange(field.key, next);
        };

        return (
          <div key={field.key} className={field.colSpan2 ? "md:col-span-2" : ""}>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              {field.label}
            </label>
            {field.type === "select" ? (
              <select
                value={val}
                disabled={field.disabled || isSaving}
                onChange={(e) => handleValue(e.target.value)}
                className={baseInputClass}
              >
                <option value="">Select {field.label}</option>
                {val && !(field.options || []).some((o) => o.toLowerCase() === val.toLowerCase()) && (
                  <option value={val}>{val}</option>
                )}
                {(field.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                rows={2}
                value={val}
                disabled={field.disabled || isSaving}
                maxLength={field.maxLength}
                placeholder={field.placeholder}
                onChange={(e) => handleValue(e.target.value)}
                className={baseInputClass}
              />
            ) : (
              <input
                type={field.type || "text"}
                value={val}
                disabled={field.disabled || isSaving}
                maxLength={field.maxLength}
                placeholder={field.placeholder}
                onChange={(e) => handleValue(e.target.value)}
                className={baseInputClass}
              />
            )}
          </div>
        );
      })}

      <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 flex-wrap">{extraActions}</div>
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            <span>{isSaving ? "Saving..." : saveLabel}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
