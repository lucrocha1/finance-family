import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute, PublicAuthRoute } from "@/components/auth/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { FinancasEmSegundoPlano } from "@/modules/financas/FinancasEmSegundoPlano";
import LoginPage from "./pages/Login.tsx";
import DashboardPage from "@/modules/financas/pages/Dashboard.tsx";
import TransactionsPage from "@/modules/financas/pages/Transactions.tsx";
import CardsPage from "@/modules/financas/pages/Cards.tsx";
import CardInvoiceDetailPage from "@/modules/financas/pages/CardInvoiceDetail.tsx";
import InvestmentsPage from "@/modules/financas/pages/Investments.tsx";
import InvestmentDetailPage from "@/modules/financas/pages/InvestmentDetail.tsx";
import DebtsPage from "@/modules/financas/pages/Debts.tsx";
import DebtDetailPage from "@/modules/financas/pages/DebtDetail.tsx";
import SchedulePage from "@/modules/financas/pages/Schedule.tsx";
import ReportsPage from "@/modules/financas/pages/Reports.tsx";
import BudgetPage from "@/modules/financas/pages/Budget.tsx";
import GoalsPage from "@/modules/metas/pages/Goals.tsx";
import ToolsPage from "@/modules/financas/pages/Tools.tsx";
import TarefasPage from "@/modules/tarefas/pages/Tarefas.tsx";
import ProjetosPage from "@/modules/tarefas/pages/Projetos.tsx";
import ProjetoPage from "@/modules/tarefas/pages/Projeto.tsx";
import { CronometroProvider } from "@/modules/habitos/hooks/useCronometro.tsx";
import { SeloDoCronometro } from "@/modules/habitos/components/SeloDoCronometro.tsx";
import { CofreProvider } from "@/modules/vida/hooks/useCofre.tsx";
import HabitosPage from "@/modules/habitos/pages/Habitos.tsx";
import MetricasPage from "@/modules/habitos/pages/Metricas.tsx";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import SettingsPage from "./pages/Settings.tsx";
import EmBrevePage from "./pages/EmBreve.tsx";
import { emBreveItems } from "@/components/layout/navigation";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";

// Carregam só quando entra: o editor (TipTap) e o grafo (d3-force) do Conhecimento são pesados, e os Logins
// trazem a lista de palavras.
const GrafoPage = lazy(() => import("@/modules/conhecimento/pages/Grafo.tsx"));
const NotasPage = lazy(() => import("@/modules/conhecimento/pages/Notas.tsx"));
const AprendizadoPage = lazy(() => import("@/modules/conhecimento/pages/Aprendizado.tsx"));
const LivrosPage = lazy(() => import("@/modules/conhecimento/pages/Livros.tsx"));
const FrasesPage = lazy(() => import("@/modules/conhecimento/pages/Frases.tsx"));
const PaginaPage = lazy(() => import("@/modules/conhecimento/pages/Pagina.tsx"));
const LoginsPage = lazy(() => import("@/modules/vida/pages/Logins.tsx"));
const SemestrePage = lazy(() => import("@/modules/faculdade/pages/Semestre.tsx"));
const MontarPage = lazy(() => import("@/modules/faculdade/pages/Montar.tsx"));
const MateriaPage = lazy(() => import("@/modules/faculdade/pages/Materia.tsx"));
const carregando = (tela: ReactNode) => <Suspense fallback={<PageSkeleton />}>{tela}</Suspense>;

const App = () => (
      <AuthProvider>
        <TooltipProvider>
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route
              path="/login"
              element={
                <PublicAuthRoute>
                  <LoginPage />
                </PublicAuthRoute>
              }
            />
            <Route
              element={
                <ProtectedRoute>
                  <FinancasEmSegundoPlano />
                  <CronometroProvider>
                    <CofreProvider>
                      <AppLayout menuExtra={(o) => <SeloDoCronometro {...o} />} />
                    </CofreProvider>
                  </CronometroProvider>
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/cards" element={<CardsPage />} />
              <Route path="/cards/:id" element={<CardInvoiceDetailPage />} />
              <Route path="/investments" element={<InvestmentsPage />} />
              <Route path="/investments/:id" element={<InvestmentDetailPage />} />
              <Route path="/debts" element={<DebtsPage />} />
              <Route path="/debts/:id" element={<DebtDetailPage />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/goals" element={<BudgetPage />} />
              <Route path="/metas" element={<GoalsPage />} />
              <Route path="/tools" element={<ToolsPage />} />
              <Route path="/tarefas" element={<TarefasPage />} />
              <Route path="/tarefas/projetos" element={<ProjetosPage />} />
              <Route path="/tarefas/projetos/:id" element={<ProjetoPage />} />
              <Route path="/habitos" element={<HabitosPage />} />
              <Route path="/metricas" element={<MetricasPage />} />
              <Route path="/conhecimento/grafo" element={carregando(<GrafoPage />)} />
              <Route path="/conhecimento/notas" element={carregando(<NotasPage />)} />
              <Route path="/conhecimento/notas/:id" element={carregando(<PaginaPage />)} />
              <Route path="/conhecimento/aprendizado" element={carregando(<AprendizadoPage />)} />
              <Route path="/conhecimento/aprendizado/:id" element={carregando(<PaginaPage />)} />
              <Route path="/conhecimento/livros" element={carregando(<LivrosPage />)} />
              <Route path="/conhecimento/livros/:id" element={carregando(<PaginaPage />)} />
              <Route path="/conhecimento/frases" element={carregando(<FrasesPage />)} />
              <Route path="/conhecimento/frases/:id" element={carregando(<PaginaPage />)} />
              <Route path="/fea" element={carregando(<SemestrePage />)} />
              <Route path="/fea/montar" element={carregando(<MontarPage />)} />
              <Route path="/fea/materias/:id" element={carregando(<MateriaPage />)} />
              <Route path="/vida/logins" element={carregando(<LoginsPage />)} />
              <Route path="/settings" element={<SettingsPage />} />
              {emBreveItems().map((item) => (
                <Route key={item.path} path={item.path} element={<EmBrevePage />} />
              ))}
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
);

export default App;
