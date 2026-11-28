import { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { useLocation } from "react-router-dom";

interface AppLayoutProps {
  children: ReactNode;
}

export const AppLayout = ({ children }: AppLayoutProps) => {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen bg-background">
      <main key={pathname} className="social-page-enter mx-auto max-w-2xl pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
        {children}
      </main>
      <BottomNav />
    </div>
  );
};
