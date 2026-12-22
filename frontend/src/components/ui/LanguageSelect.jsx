import { Globe } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../../utils/languages.js";

export default function LanguageSelect({
  id = "language-select",
  label = "Target language",
  value,
  onChange,
  disabled = false,
  className = "",
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600"
        >
          <Globe className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-xs transition-colors hover:border-slate-300 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.label}
            {lang.nativeLabel !== lang.label ? ` (${lang.nativeLabel})` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}
