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

export const AppHeader = ({ title, actions, leading, centered, children, className }: AppHeaderProps) => {
  const isScrolling = useScrollIdle();

  return (
    <header
      className={cn("app-header sticky top-0 z-40 border-b border-border bg-background pt-safe", className)}
      data-scrolling={isScrolling ? "true" : "false"}
    >
      {centered ? (
        <div className="mx-auto grid h-14 max-w-2xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-2">
          <div className="flex items-center justify-start gap-0.5">{leading}</div>
          <div className="flex items-center justify-center">{title}</div>
          <div className="flex items-center justify-end gap-0.5">{actions}</div>
        </div>
      ) : (
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <div className="min-w-0 flex-1 text-xl font-semibold [&_h1]:truncate">{title}</div>
          {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
        </div>
      )}
      {children}
    </header>
  );
};
