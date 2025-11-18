import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import MainPage from "@/pages/main-page";
import AuthPage from "@/pages/auth-page";
import AdminPage from "@/pages/admin-page";
import NotFound from "@/pages/not-found";

import { useAuth } from "@/lib/auth-context";
function Router() {
  const { currentUser } = useAuth();
  return (
    <Switch>
      <Route path="/" component={MainPage} />
      <Route path="/auth" component={AuthPage} />
      <Route path="/admin" component={() => currentUser?.isAdmin ? <AdminPage /> : <AuthPage />} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <Router />
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
