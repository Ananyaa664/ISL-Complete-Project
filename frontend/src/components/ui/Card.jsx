export default function Card({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
  className = "",
  bodyClassName = "",
  noPadding = false,
}) {
  const hasHeader = title || subtitle || Icon || action;

  return (
    <section
      className={`flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${className}`}
    >
      {hasHeader && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {Icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </header>
      )}
      <div className={`${noPadding ? "" : "p-5"} ${bodyClassName}`}>
        {children}
      </div>
    </section>
  );
}
