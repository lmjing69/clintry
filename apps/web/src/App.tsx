import React, { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/query-client.js';
import { AuthProvider, useAuth } from './lib/auth-context.js';
import { Navbar } from './components/Navbar.js';
import { AiChatDrawer } from './components/AiChatDrawer.js';
import { AuthPage } from './routes/auth/AuthPage.js';
import { PatientPortal } from './routes/patient/PatientPortal.js';
import { DoctorDashboard } from './routes/doctor/DoctorDashboard.js';
import { ReceptionConsole } from './routes/reception/ReceptionConsole.js';
import { AdminDashboard } from './routes/admin/AdminDashboard.js';
import { Loader2 } from 'lucide-react';

const MainShell: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [isAiOpen, setIsAiOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-blue-600 gap-3">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="font-display font-bold text-sm tracking-wide text-slate-800">Initializing Clintry Clinical Engine...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar onToggleAiDrawer={() => setIsAiOpen(true)} />

      <main className="flex-1 bg-slate-50">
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
