import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import { useAuth } from "@/contexts/AuthContext";

type RouteGuardProps = {
  children: ReactNode;
};

const SessionLoading = () => (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Carregando sessão" />
  </div>
);

// Telas do app: só com usuário logado.
export const ProtectedRoute = ({ children }: RouteGuardProps) => {
  const { loading, user } = useAuth();

  if (loading) return <SessionLoading />;
  if (!user) return <Navigate to="/login" replace />;

  return <>{children}</>;
};

// Telas de entrada (login, esqueci a senha): quem já está logado vai ao Dashboard.
export const PublicAuthRoute = ({ children }: RouteGuardProps) => {
  const { loading, user } = useAuth();

  if (loading) return <SessionLoading />;
  if (user) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
};
