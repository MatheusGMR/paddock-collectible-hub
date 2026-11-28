import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AppHeaderProps {
  title: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export const AppHeader = ({ title, actions, children, className }: AppHeaderProps) => (
  <header className={cn("sticky top-0 z-40 border-b border-border bg-background pt-safe", className)}>
    <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
      <div className="min-w-0 flex-1 text-xl font-semibold [&_h1]:truncate">{title}</div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </div>
    {children}
  </header>
);