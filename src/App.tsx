import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Landing from "./pages/Landing.tsx";
import LandingEn from "./pages/LandingEn.tsx";
import Roadmap from "./pages/Roadmap.tsx";
import NotFound from "./pages/NotFound.tsx";
import Auth from "./pages/Auth.tsx";
import Index from "./pages/Index.tsx";
import ForgotPassword from "./pages/ForgotPassword.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Upcoming from "./pages/Upcoming.tsx";
import Today from "./pages/Today.tsx";
import Inbox from "./pages/Inbox.tsx";
import ClientCockpit from "./pages/ClientCockpit.tsx";

import Archives from "./pages/Archives.tsx";
import Notes from "./pages/Notes.tsx";
import Templates from "./pages/Templates.tsx";
import TemplateEditor from "./pages/TemplateEditor.tsx";
import Statistics from "./pages/Statistics.tsx";
import Connections from "./pages/Connections.tsx";
import Profile from "./pages/Profile.tsx";
import Settings from "./pages/Settings.tsx";

import Project from "./pages/Project.tsx";
import Teams from "./pages/Teams.tsx";
import AssignedToMe from "./pages/AssignedToMe.tsx";
import JoinTeam from "./pages/JoinTeam.tsx";
import Redeem from "./pages/Redeem.tsx";
import AdminDashboard from "./pages/admin/Dashboard.tsx";
import AdminUsers from "./pages/admin/Users.tsx";
import AdminUserDetail from "./pages/admin/UserDetail.tsx";
import { ImpersonationBanner } from "./components/admin/ImpersonationBanner.tsx";
import AdminProKeys from "./pages/admin/ProKeys.tsx";
import AdminFeedback from "./pages/admin/Feedback.tsx";
import AdminSubscriptions from "./pages/admin/Subscriptions.tsx";
import AdminAnalytics from "./pages/admin/Analytics.tsx";
import AdminLogs from "./pages/admin/Logs.tsx";
import AdminSettings from "./pages/admin/Settings.tsx";
import { ProtectedAdmin } from "./components/admin/ProtectedAdmin.tsx";

import { ProtectedRoute } from "./components/app/ProtectedRoute.tsx";
import { ProRoute } from "./components/app/ProGate.tsx";
import { SettingsProvider } from "./hooks/useSettings.tsx";
import { usePlayfulTitle } from "./hooks/usePlayfulTitle.ts";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24, // 24h — required for persistence
    },
  },
});

const persister = createSyncStoragePersister({
  storage: typeof window !== "undefined" ? window.localStorage : undefined,
  key: "sotas-query-cache",
  throttleTime: 1000,
});

const App = () => {
  usePlayfulTitle();
  return (
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister,
      maxAge: 1000 * 60 * 60 * 24, // 24h
      buster: "v1",
    }}
  >
    <SettingsProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ImpersonationBanner />
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/landing-preview" element={<Landing />} />
          <Route path="/landing" element={<Landing />} />
          <Route path="/en" element={<LandingEn />} />
          <Route path="/en/landing" element={<LandingEn />} />
          <Route path="/roadmap" element={<Roadmap />} />
          <Route path="/app" element={<LandingRedirect />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/inbox" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
          <Route path="/today" element={<ProtectedRoute><Today /></ProtectedRoute>} />
          <Route path="/upcoming" element={<ProtectedRoute><Upcoming /></ProtectedRoute>} />
          <Route path="/assigned" element={<ProtectedRoute><AssignedToMe /></ProtectedRoute>} />
          <Route path="/all" element={<Navigate to="/inbox" replace />} />
          
          <Route path="/archives" element={<ProtectedRoute><Archives /></ProtectedRoute>} />
          <Route path="/notes" element={<ProtectedRoute><Notes /></ProtectedRoute>} />
          <Route path="/templates" element={<ProtectedRoute><Templates /></ProtectedRoute>} />
          <Route path="/templates/new" element={<ProtectedRoute><TemplateEditor /></ProtectedRoute>} />
          <Route path="/templates/:id/edit" element={<ProtectedRoute><TemplateEditor /></ProtectedRoute>} />
          <Route path="/project/:id" element={<ProtectedRoute><Project /></ProtectedRoute>} />
          <Route path="/clients/:clientId" element={<ProtectedRoute><ClientCockpit /></ProtectedRoute>} />
          <Route path="/statistics" element={<ProtectedRoute><ProRoute feature="Statistics & reports" description="Track your productivity, export PDF reports, and analyse trends with Pro."><Statistics /></ProRoute></ProtectedRoute>} />
          <Route path="/connections" element={<ProtectedRoute><ProRoute feature="External calendars" description="Sync Google Calendar and Microsoft Outlook events into your Today view with Pro."><Connections /></ProRoute></ProtectedRoute>} />
          
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

          <Route path="/teams" element={<ProtectedRoute><ProRoute feature="Teams & collaboration" description="Share workspaces, assign tasks and collaborate with your team on Pro."><Teams /></ProRoute></ProtectedRoute>} />
          <Route path="/join/:token" element={<JoinTeam />} />
          <Route path="/redeem" element={<Redeem />} />

          {/* Admin panel — hidden behind ProtectedAdmin (404 for non-admins) */}
          <Route path="/admin" element={<ProtectedAdmin><AdminDashboard /></ProtectedAdmin>} />
          <Route path="/admin/users" element={<ProtectedAdmin><AdminUsers /></ProtectedAdmin>} />
          <Route path="/admin/users/:id" element={<ProtectedAdmin><AdminUserDetail /></ProtectedAdmin>} />
          <Route path="/admin/pro-keys" element={<ProtectedAdmin><AdminProKeys /></ProtectedAdmin>} />
          <Route path="/admin/feedback" element={<ProtectedAdmin><AdminFeedback /></ProtectedAdmin>} />
          <Route path="/admin/subscriptions" element={<ProtectedAdmin><AdminSubscriptions /></ProtectedAdmin>} />
          <Route path="/admin/analytics" element={<ProtectedAdmin><AdminAnalytics /></ProtectedAdmin>} />
          <Route path="/admin/logs" element={<ProtectedAdmin><AdminLogs /></ProtectedAdmin>} />
          <Route path="/admin/settings" element={<ProtectedAdmin><AdminSettings /></ProtectedAdmin>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
    </SettingsProvider>
  </PersistQueryClientProvider>
  );
};

export default App;

function LandingRedirect() {
  const v = (() => {
    try {
      const raw = localStorage.getItem("sotas_landing_view");
      const parsed = raw ? JSON.parse(raw) : "inbox";
      return ["inbox", "today", "upcoming"].includes(parsed) ? parsed : "inbox";
    } catch {
      return "inbox";
    }
  })();
  return <Navigate to={`/${v}`} replace />;
}

