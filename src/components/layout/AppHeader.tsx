import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useScrollIdle } from "@/hooks/useScrollIdle";

interface AppHeaderProps {
  title: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
  centered?: boolean;
  children?: ReactNode;
  className?: string;
}

// Floating "island" bar: it shrinks while the screen is being scrolled and
// grows back once the scroll settles (see useScrollIdle + .header-island).
export const AppHeader = ({ title, actions, leading, centered, children, className }: AppHeaderProps) => {
  const isScrolling = useScrollIdle();

  return (
    <header className={cn("sticky top-0 z-40 pt-safe", className)}>
      <div className="mx-auto max-w-2xl px-3 pt-2">
        <div
          className={cn("header-island", children && "header-island-stacked")}
          data-scrolling={isScrolling ? "true" : "false"}
        >
          {centered ? (
            <div className="grid h-[3.25rem] grid-cols-[1fr_auto_1fr] items-center gap-2 px-2">
              <div className="flex items-center justify-start gap-0.5">{leading}</div>
              <div className="flex items-center justify-center">{title}</div>
              <div className="flex items-center justify-end gap-0.5">{actions}</div>
            </div>
          ) : (
            <div className="flex h-[3.25rem] items-center justify-between gap-3 px-4">
              <div className="min-w-0 flex-1 text-xl font-semibold [&_h1]:truncate">{title}</div>
              {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
            </div>
          )}
          {children && <div className="px-3 pb-3">{children}</div>}
        </div>
      </div>
    </header>
  );
};
