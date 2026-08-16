import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth-context.js';
import { Navbar } from './components/Navbar.js';
import { AiChatDrawer } from './components/AiChatDrawer.js';
import { AuthPage } from './routes/AuthPage.js';
import { PatientPortal } from './features/patient/PatientPortal.js';
import { DoctorDashboard } from './features/doctor/DoctorDashboard.js';
import { ReceptionConsole } from './features/reception/ReceptionConsole.js';
import { AdminDashboard } from './features/admin/AdminDashboard.js';
import { Loader2 } from 'lucide-react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const MainShell: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [isAiOpen, setIsAiOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-teal-400 gap-3">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="font-display font-semibold text-sm tracking-wide">Initializing Clintry Client Engine...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onToggleAiDrawer={() => setIsAiOpen(true)} />

      <main className="flex-1">
        {user.role === 'PATIENT' && <PatientPortal />}
        {user.role === 'DOCTOR' && <DoctorDashboard />}
        {user.role === 'RECEPTIONIST' && <ReceptionConsole />}
        {user.role === 'ADMIN' && <AdminDashboard />}
      </main>

      {/* Floating AI Assistant Chat Drawer */}
      <AiChatDrawer
        isOpen={isAiOpen}
        onClose={() => setIsAiOpen(false)}
        onBookingConfirmed={() => setIsAiOpen(false)}
      />
    </div>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MainShell />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
