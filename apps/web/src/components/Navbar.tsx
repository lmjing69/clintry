import React, { useState, useEffect } from 'react';
import { useAuth } from '../lib/auth-context.js';
import { apiFetch } from '../lib/api-client.js';
import {
  Activity,
  Bell,
  LogOut,
  Sparkles,
  Calendar,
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
        return <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">Dr. Practitioner</span>;
      case 'RECEPTIONIST':
        return <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">Front Desk</span>;
      case 'ADMIN':
        return <span className="bg-slate-100 text-slate-800 border border-slate-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">System Admin</span>;
      default:
        return <span className="bg-teal-50 text-teal-700 border border-teal-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">Patient Profile</span>;
    }
  };

  return (
    <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 py-3.5 flex items-center justify-between shadow-xs">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-sm">
          <Activity className="h-5 w-5 text-blue-400" />
        </div>
        <div>
          <span className="font-display font-extrabold text-xl tracking-tight text-slate-900">CLINTRY</span>
          <span className="text-[10px] text-slate-500 block -mt-1 font-semibold uppercase tracking-wider">Clinical OS</span>
        </div>
      </div>

      {/* Center AI Assistant Launch Button */}
      {user && (
        <button
          onClick={onToggleAiDrawer}
          className="hidden sm:flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 border border-slate-300/80 text-slate-700 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shadow-2xs"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-600" />
          <span>AI Assistant</span>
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
                className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all"
              >
                <Bell className="h-5 w-5" />
                {notifications.some((n) => !n.sentAt) && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl p-4 shadow-xl z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="font-display font-bold text-sm text-slate-900">Notifications</span>
                    <button onClick={() => setShowNotifications(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">No new notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markRead(n.id)}
                          className={`p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                            !n.sentAt ? 'bg-blue-50/50 border-blue-200' : 'bg-slate-50 border-slate-100 opacity-70'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-slate-900">
                            <Calendar className="h-3.5 w-3.5 text-blue-600" />
                            <span>{n.template}</span>
                          </div>
                          <p className="text-slate-500 mt-1 line-clamp-2">{JSON.stringify(n.payload)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Badge & Profile */}
            <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
              <div className="text-right hidden md:block">
                <span className="font-bold text-sm text-slate-900 block leading-tight">{user.name}</span>
                {getRoleBadge(user.role)}
              </div>

              <button
                onClick={logout}
                title="Sign Out"
                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">Guest Session</span>
          </div>
        )}
      </div>
    </nav>
  );
};
