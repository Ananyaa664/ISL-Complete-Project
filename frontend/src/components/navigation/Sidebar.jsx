import { NavLink } from "react-router-dom";
import {
  BookOpen,
  GraduationCap,
  Hand,
  MessageSquareText,
  RefreshCw,
  ScanLine,
  X,
} from "lucide-react";
import { useApiStatus } from "../../context/ApiStatusContext.jsx";

export const NAV_ITEMS = [
  {
    to: "/recognition",
    label: "ISL Recognition",
    description: "Live sign to text & speech",
    icon: ScanLine,
  },
  {
    to: "/communicate",
    label: "ISL Communicate",
    description: "Text & speech to ISL",
    icon: MessageSquareText,
  },
  {
    to: "/learning",
    label: "ISL Learning",
    description: "Lessons & webcam practice",
    icon: GraduationCap,
  },
  {
    to: "/dictionary",
    label: "ISL Dictionary",
    description: "Browse signs & meanings",
    icon: BookOpen,
  },
];

function ApiStatusCard() {
  const { status, error, recheck } = useApiStatus();

  const meta = {
    connected: {
      dot: "bg-emerald-500",
      text: "text-emerald-700",
      bg: "bg-emerald-50/70 border-emerald-200/80",
      label: "Backend connected",
      detail: "Flask API /api/health OK",
    },
    checking: {
      dot: "bg-amber-500 animate-pulse",
      text: "text-amber-800",
      bg: "bg-amber-50/70 border-amber-200/80",
      label: "Checking backend...",
      detail: "Contacting /api/health",
    },
    disconnected: {
      dot: "bg-rose-500",
      text: "text-rose-700",
      bg: "bg-rose-50/70 border-rose-200/80",
      label: "Backend offline",
      detail: error || "Start Flask on port 5000",
    },
  }[status];

  return (
    <div className={`rounded-xl border p-3 ${meta.bg}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`}
            aria-hidden="true"
          />
          <span className={`truncate text-xs font-semibold ${meta.text}`}>
            {meta.label}
          </span>
        </div>
        <button
          type="button"
          onClick={recheck}
          disabled={status === "checking"}
          title="Recheck Flask API connection"
          aria-label="Recheck Flask API connection"
          className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-white/70 hover:text-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${status === "checking" ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>
      <p className="mt-1 truncate text-[11px] text-slate-600" title={meta.detail}>
        {meta.detail}
      </p>
    </div>
  );
}

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 ease-out lg:translate-x-0 ${
          isOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
        }`}
      >
        {/* Brand header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25">
              <Hand className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                ISL Studio
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500">
                Indian Sign Language
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ to, label, description, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-150 ${
                      isActive
                        ? "bg-gradient-to-r from-indigo-50 to-violet-50/70 text-indigo-700 ring-1 ring-inset ring-indigo-100"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          isActive
                            ? "bg-white text-indigo-600 shadow-xs ring-1 ring-indigo-100"
                            : "bg-slate-100/80 text-slate-500 group-hover:bg-white group-hover:text-slate-700"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {label}
                        </span>
                        <span
                          className={`block truncate text-[11px] ${
                            isActive ? "text-indigo-600/80" : "text-slate-400"
                          }`}
                        >
                          {description}
                        </span>
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Bottom API connectivity card */}
        <div className="border-t border-slate-100 p-4">
          <ApiStatusCard />
        </div>
      </aside>
    </>
  );
}
