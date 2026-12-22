import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import Sidebar, { NAV_ITEMS } from "../components/navigation/Sidebar.jsx";
import Badge from "../components/ui/Badge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const { status } = useApiStatus();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  const currentNav =
    NAV_ITEMS.find((item) => pathname.startsWith(item.to)) || NAV_ITEMS[0];

  const apiBadgeVariant =
    status === "connected"
      ? "success"
      : status === "checking"
        ? "warning"
        : "danger";

  const apiBadgeText =
    status === "connected"
      ? "API Ready"
      : status === "checking"
        ? "Checking API"
        : "API Offline";

  return (
    <div className="min-h-screen bg-[#f4f6fb]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {currentNav.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Badge variant="violet" className="hidden sm:inline-flex">
              UI Preview · Awaiting ML Backend
            </Badge>
            <Badge variant={apiBadgeVariant} dot>
              {apiBadgeText}
            </Badge>
          </div>
        </header>

        {/* Main workspace content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
