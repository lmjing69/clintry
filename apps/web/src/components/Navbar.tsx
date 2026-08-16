import React, { useState, useEffect } from 'react';
import { useAuth } from '../lib/auth-context.js';
import { apiFetch } from '../lib/api-client.js';
import {
  Activity,
  Bell,
  LogOut,
  User as UserIcon,
  Sparkles,
  ShieldAlert,
  Calendar,
  CheckCircle,
  X,
} from 'lucide-react';

interface NavbarProps {
  onToggleAiDrawer?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleAiDrawer }) => {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    if (user) {
      apiFetch('/notifications?limit=5')
        .then((res) => setNotifications(res.items || []))
        .catch(() => {});
    }
  }, [user]);

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, sentAt: new Date() } : n)));
    } catch {}
  };

  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'DOCTOR':
        return <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs px-2.5 py-0.5 rounded-full font-semibold">Dr. Practitioner</span>;
      case 'RECEPTIONIST':
        return <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs px-2.5 py-0.5 rounded-full font-semibold">Front Desk</span>;
      case 'ADMIN':
        return <span className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs px-2.5 py-0.5 rounded-full font-semibold">System Admin</span>;
      default:
        return <span className="bg-teal-500/20 text-teal-300 border border-teal-500/30 text-xs px-2.5 py-0.5 rounded-full font-semibold">Patient Profile</span>;
    }
  };

  return (
    <nav className="sticky top-0 z-40 glass-panel border-b border-white/10 px-4 lg:px-8 py-3.5 flex items-center justify-between">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-teal-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
          <Activity className="h-6 w-6 text-white" />
        </div>
        <div>
          <span className="font-display font-bold text-xl tracking-tight gradient-text">CLINTRY</span>
          <span className="text-xs text-slate-400 block -mt-1 font-medium">Healthcare Systems</span>
        </div>
      </div>

      {/* Center AI Assistant Launch Button */}
      {user && (
        <button
          onClick={onToggleAiDrawer}
          className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-teal-500/20 to-indigo-500/20 hover:from-teal-500/30 hover:to-indigo-500/30 border border-teal-500/40 text-teal-200 px-3.5 py-1.5 rounded-full text-xs font-semibold transition shadow-sm hover:shadow-teal-500/20"
        >
          <Sparkles className="h-4 w-4 text-teal-400 animate-pulse" />
          <span>Launch AI Assistant</span>
        </button>
      )}

      {/* Right User Actions */}
      <div className="flex items-center gap-3">
        {user ? (
          <>
            {/* Notifications Menu */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 transition"
              >
                <Bell className="h-5 w-5" />
                {notifications.some((n) => !n.sentAt) && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-teal-400 ring-4 ring-slate-900 animate-ping" />
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 glass-panel rounded-2xl p-4 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <span className="font-display font-semibold text-sm text-slate-200">Notifications</span>
                    <button onClick={() => setShowNotifications(false)} className="text-slate-400 hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">No notifications yet</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markRead(n.id)}
                          className={`p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                            !n.sentAt ? 'bg-teal-500/10 border-teal-500/30' : 'bg-slate-900/50 border-white/5 opacity-70'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-medium text-slate-200">
                            <Calendar className="h-3.5 w-3.5 text-teal-400" />
                            <span>{n.template}</span>
                          </div>
                          <p className="text-slate-400 mt-1 line-clamp-2">{JSON.stringify(n.payload)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Badge & Profile */}
            <div className="flex items-center gap-3 pl-3 border-l border-white/10">
              <div className="text-right hidden md:block">
                <span className="font-medium text-sm text-slate-100 block">{user.name}</span>
                {getRoleBadge(user.role)}
              </div>

              <button
                onClick={logout}
                title="Sign Out"
                className="p-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">Guest Session</span>
          </div>
        )}
      </div>
    </nav>
  );
};
