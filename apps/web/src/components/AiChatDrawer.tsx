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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md h-full bg-white border-l border-slate-200 flex flex-col shadow-2xl animate-in slide-in-from-right duration-250">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">Clintry AI Assistant</h3>
              <p className="text-[11px] text-blue-600 font-bold">Tool-Use Scheduling Engine</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all">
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
                <div className="h-7 w-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div className={`max-w-[82%] space-y-2`}>
                <div
                  className={`p-3.5 rounded-2xl ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white rounded-tr-none shadow-2xs font-medium'
                      : m.toolCalls?.includes('clinical_refusal_guardrail')
                      ? 'bg-rose-50 border border-rose-200 text-rose-800 rounded-tl-none font-medium'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 rounded-tl-none font-medium'
                  }`}
                >
                  {m.toolCalls?.includes('clinical_refusal_guardrail') && (
                    <div className="flex items-center gap-1.5 text-rose-700 font-bold mb-1">
                      <ShieldAlert className="h-4 w-4" />
                      <span>Clinical Refusal Guardrail</span>
                    </div>
                  )}
                  <p className="whitespace-pre-line">{m.content}</p>
                </div>

                {/* Proposal Action Card */}
                {m.proposal && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-2">
                    <div className="flex items-center gap-2 text-blue-700 font-bold text-xs">
                      <Calendar className="h-4 w-4" />
                      <span>Proposed Slot Confirmation</span>
                    </div>
                    <div className="text-slate-700 space-y-0.5 text-xs font-medium">
                      <p><strong className="text-slate-900">Doctor:</strong> Dr. {m.proposal.doctorName}</p>
                      <p><strong className="text-slate-900">Department:</strong> {m.proposal.departmentName}</p>
                      <p><strong className="text-slate-900">Date/Time:</strong> {new Date(m.proposal.startsAt).toLocaleString()}</p>
                    </div>

                    <button
                      onClick={() => handleConfirmProposal(m.proposal)}
                      disabled={bookingLoading}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 mt-2 shadow-2xs"
                    >
                      {bookingLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          <span>Confirm & Book (Source: AI)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {m.role === 'user' && (
                <div className="h-7 w-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 font-bold">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-blue-600 font-bold">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI is thinking & searching API tools...</span>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSend} className="p-3 border-t border-slate-100 bg-white flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI to find doctors, slots, or book..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 text-xs font-medium"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition disabled:opacity-50 shadow-2xs"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
