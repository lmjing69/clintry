import React, { useState } from 'react';
import { apiFetch } from '../lib/api-client.js';
import { Sparkles, X, Send, Bot, User, Calendar, CheckCircle2, ShieldAlert, Loader2 } from 'lucide-react';

interface AiChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onBookingConfirmed?: () => void;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  proposal?: any;
  toolCalls?: string[];
}

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({ isOpen, onClose, onBookingConfirmed }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Hello! I am Clintry AI Assistant. How can I help you today? I can search doctors, check availability, or propose a booking.',
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  if (!isOpen) return null;

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    setInput('');
    const newMessages: Message[] = [...messages, { role: 'user', content: userText }];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      const payload = {
        messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
      };
      const res = await apiFetch('/ai/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.message,
          proposal: res.proposal,
          toolCalls: res.toolCalls,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err.message || 'Sorry, I encountered an issue processing your request.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmProposal = async (proposal: any) => {
    setBookingLoading(true);
    try {
      await apiFetch('/ai/confirm-proposal', {
        method: 'POST',
        body: JSON.stringify({
          patientProfileId: proposal.patientProfileId,
          doctorProfileId: proposal.doctorProfileId,
          departmentId: proposal.departmentId,
          startsAt: proposal.startsAt,
          endsAt: proposal.endsAt,
          notes: 'Confirmed from AI Assistant Chat',
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `🎉 Success! Your appointment with Dr. ${proposal.doctorName} has been booked! (Source: AI)`,
        },
      ]);

      if (onBookingConfirmed) onBookingConfirmed();
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Failed to book appointment: ${err.message}`,
        },
      ]);
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md h-full glass-panel border-l border-white/10 flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/20 border border-teal-500/30 text-teal-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-slate-100">Clintry AI Assistant</h3>
              <p className="text-xs text-teal-400 font-medium">Tool-Use Scheduling Engine</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex gap-3 text-xs leading-relaxed ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && (
                <div className="h-7 w-7 rounded-lg bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-300 shrink-0">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div className={`max-w-[80%] space-y-2`}>
                <div
                  className={`p-3 rounded-2xl ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-teal-600 to-indigo-600 text-white rounded-tr-none'
                      : m.toolCalls?.includes('clinical_refusal_guardrail')
                      ? 'bg-rose-950/40 border border-rose-500/30 text-rose-200 rounded-tl-none'
                      : 'bg-slate-900/80 border border-white/10 text-slate-200 rounded-tl-none'
                  }`}
                >
                  {m.toolCalls?.includes('clinical_refusal_guardrail') && (
                    <div className="flex items-center gap-1.5 text-rose-400 font-semibold mb-1">
                      <ShieldAlert className="h-4 w-4" />
                      <span>Clinical Refusal Guardrail</span>
                    </div>
                  )}
                  <p className="whitespace-pre-line">{m.content}</p>
                </div>

                {/* Proposal Action Card */}
                {m.proposal && (
                  <div className="p-3.5 rounded-2xl glass-card border border-teal-500/40 bg-teal-950/20 space-y-2">
                    <div className="flex items-center gap-2 text-teal-300 font-semibold text-xs">
                      <Calendar className="h-4 w-4" />
                      <span>Proposed Slot Confirmation</span>
                    </div>
                    <div className="text-slate-300 space-y-0.5 text-xs">
                      <p><strong className="text-slate-100">Doctor:</strong> Dr. {m.proposal.doctorName}</p>
                      <p><strong className="text-slate-100">Department:</strong> {m.proposal.departmentName}</p>
                      <p><strong className="text-slate-100">Date/Time:</strong> {new Date(m.proposal.startsAt).toLocaleString()}</p>
                    </div>

                    <button
                      onClick={() => handleConfirmProposal(m.proposal)}
                      disabled={bookingLoading}
                      className="w-full py-2 px-3 rounded-xl btn-primary text-xs flex items-center justify-center gap-2 mt-2"
                    >
                      {bookingLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Confirm & Book (Source: AI)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {m.role === 'user' && (
                <div className="h-7 w-7 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-teal-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI is thinking & searching API tools...</span>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSend} className="p-3 border-t border-white/10 bg-slate-900/80 flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI to find doctors, slots, or book..."
            className="flex-1 px-3.5 py-2.5 rounded-xl glass-input text-xs"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="p-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold transition disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
