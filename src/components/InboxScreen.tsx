import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  MessageSquare,
  Send,
  UserCheck,
  Mic,
  MicOff,
  Volume2,
  PhoneOff,
  Bot,
  User,
  Headphones,
  AlertTriangle,
  Search,
  RotateCcw,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  Appointment,
  Business,
  Conversation,
  ConversationMessage,
  KnowledgeItem,
  StaffMember,
} from '../types/raynix.ts';

interface InboxScreenProps {
  business: Business;
  conversations: Conversation[];
  knowledge: KnowledgeItem[];
  appointments: Appointment[];
  staff: StaffMember[];
  initialTestModalOpen?: boolean;
  onCloseTestModal?: () => void;
}

type ChannelFilter = 'all' | 'voice' | 'whatsapp' | 'human_handoff';

export const InboxScreen: React.FC<InboxScreenProps> = ({
  business,
  conversations,
  knowledge,
  appointments,
  staff,
  initialTestModalOpen = false,
  onCloseTestModal,
}) => {
  const [filter, setFilter] = useState<ChannelFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    conversations[0]?.id || null
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [showTestConsole, setShowTestConsole] = useState(initialTestModalOpen);

  useEffect(() => {
    if (initialTestModalOpen) {
      setShowTestConsole(true);
    }
  }, [initialTestModalOpen]);

  useEffect(() => {
    if (!selectedConvId && conversations.length > 0) {
      setSelectedConvId(conversations[0].id);
    }
  }, [conversations, selectedConvId]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId) || null;

  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }
    const path = `businesses/${business.id}/conversations/${selectedConvId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [business.id, selectedConvId]);

  const filteredConversations = conversations.filter((c) => {
    if (filter === 'voice' && c.channel !== 'voice') return false;
    if (filter === 'whatsapp' && c.channel !== 'whatsapp') return false;
    if (filter === 'human_handoff' && c.status !== 'human_handoff' && c.status !== 'callback_requested') {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleTakeOver = async (conv: Conversation) => {
    const path = `businesses/${business.id}/conversations/${conv.id}`;
    try {
      await updateDoc(doc(db, path), {
        status: 'human_handoff',
        assignedStaffName: staff[0]?.name || 'Business Owner',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleResolve = async (conv: Conversation) => {
    const path = `businesses/${business.id}/conversations/${conv.id}`;
    try {
      await updateDoc(doc(db, path), {
        status: 'resolved',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSendHumanReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setReplyError(null);

    const trimmed = replyText.trim();
    try {
      // If WhatsApp is connected on live number, attempt real WhatsApp Cloud API dispatch
      if (selectedConv.channel === 'whatsapp' && business.integrations?.whatsappConnected) {
        const waRes = await fetch('/api/whatsapp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: selectedConv.customerPhone, text: trimmed }),
        });
        if (!waRes.ok) {
          const data = await waRes.json();
          setReplyError(data.error || 'WhatsApp dispatch could not complete.');
        }
      }

      const msgPath = `businesses/${business.id}/conversations/${selectedConv.id}/messages`;
      await addDoc(collection(db, msgPath), {
        conversationId: selectedConv.id,
        sender: 'human',
        senderName: selectedConv.assignedStaffName || 'Owner / Staff',
        text: trimmed,
        createdAt: serverTimestamp(),
      });

      const convPath = `businesses/${business.id}/conversations/${selectedConv.id}`;
      await updateDoc(doc(db, convPath), {
        status: 'human_handoff',
        updatedAt: serverTimestamp(),
      });

      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${business.id}/conversations`);
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Calls & WhatsApp Inbox
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Review AI transcripts, take over WhatsApp chats, or test your live voice receptionist
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTestConsole(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Headphones className="w-4 h-4" />
          Live AI Receptionist Test
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'voice', label: 'Voice Calls' },
              { id: 'whatsapp', label: 'WhatsApp' },
              { id: 'human_handoff', label: 'Needs Human' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or phone..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
        </div>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Conversation List */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No conversations match this filter.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === selectedConvId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`w-full p-4 text-left flex items-start gap-3 transition-colors ${
                    active
                      ? 'bg-violet-50/70 dark:bg-violet-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {conv.channel === 'voice' ? (
                      <PhoneCall className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                    ) : (
                      <MessageSquare className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {conv.customerName}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {conv.status === 'human_handoff' ? 'Human Handoff' : conv.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {conv.summary}
                    </p>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-500 tabular-nums">
                      {conv.channel === 'voice' ? 'Phone Call' : 'WhatsApp'} · {conv.customerPhone}
                      {conv.durationSec ? ` · ${conv.durationSec}s` : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Thread Detail */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] flex flex-col min-h-[460px] max-h-[540px]">
          {!selectedConv ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
              Select a call or WhatsApp thread to inspect the transcript.
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedConv.customerName} · {selectedConv.customerPhone}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedConv.channel === 'voice' ? 'AI Voice Call' : 'WhatsApp Business'}
                    {selectedConv.assignedStaffName ? ` · Assigned: ${selectedConv.assignedStaffName}` : ''}
                    {selectedConv.escalationReason ? ` · ${selectedConv.escalationReason}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedConv.status !== 'human_handoff' && (
                    <button
                      type="button"
                      onClick={() => handleTakeOver(selectedConv)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Take Over
                    </button>
                  )}
                  {selectedConv.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => handleResolve(selectedConv)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg) => {
                  const isCustomer = msg.sender === 'customer';
                  const isHuman = msg.sender === 'human';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        {isCustomer ? (
                          <User className="w-3 h-3" />
                        ) : isHuman ? (
                          <UserCheck className="w-3 h-3 text-amber-600" />
                        ) : (
                          <Bot className="w-3 h-3 text-violet-600" />
                        )}
                        <span>
                          {msg.senderName} ·{' '}
                          {isCustomer ? 'Customer' : isHuman ? 'Human Reply' : 'AI Receptionist'}
                        </span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          isCustomer
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                            : isHuman
                            ? 'bg-amber-600 text-white'
                            : 'bg-violet-600 text-white'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              {replyError && (
                <div className="mx-4 mb-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{replyError}</span>
                </div>
              )}

              <form
                onSubmit={handleSendHumanReply}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    selectedConv.channel === 'whatsapp'
                      ? 'Reply manually as human staff (WhatsApp)...'
                      : 'Add staff follow-up note / message...'
                  }
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Interactive Live AI Receptionist Voice & Chat Testing Console */}
      {showTestConsole && (
        <LiveReceptionistTester
          business={business}
          knowledge={knowledge}
          appointments={appointments}
          onClose={() => {
            setShowTestConsole(false);
            onCloseTestModal?.();
          }}
        />
      )}
    </div>
  );
};

interface LiveReceptionistTesterProps {
  business: Business;
  knowledge: KnowledgeItem[];
  appointments: Appointment[];
  onClose: () => void;
}

const LiveReceptionistTester: React.FC<LiveReceptionistTesterProps> = ({
  business,
  knowledge,
  appointments,
  onClose,
}) => {
  const [mode, setMode] = useState<'voice_live' | 'text_tts'>('text_tts');
  const [channel, setChannel] = useState<'voice' | 'whatsapp'>('voice');
  const [turns, setTurns] = useState<Array<{ role: 'user' | 'model'; text: string; actionNote?: string }>>([
    {
      role: 'model',
      text:
        business.aiConfig?.greeting ||
        `Hello! Thank you for calling ${business.name}. I am your virtual receptionist. How can I help you today?`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedPayload, setFailedPayload] = useState<{
    userMessage: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
  } | null>(null);

  // Live WebSocket state
  const [liveConnected, setLiveConnected] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const buildContextPayload = () => ({
    businessName: business.name,
    industry: business.industry,
    phone: business.phone,
    address: business.address,
    description: business.description,
    hours: business.hours,
    aiConfig: business.aiConfig,
    knowledgeItems: knowledge.map((k) => ({
      type: k.type,
      title: k.title,
      content: k.content,
      price: k.price,
      durationMin: k.durationMin,
    })),
    existingAppointments: appointments.map((a) => ({
      date: a.date,
      time: a.time,
      durationMin: a.durationMin,
      status: a.status,
    })),
    bookingRules: {
      slotIntervalMin: business.bookingRules?.slotIntervalMin || 30,
      bufferMin: business.bookingRules?.bufferMin || 10,
    },
  });

  const playWavBase64 = (base64: string) => {
    const audio = new Audio(`data:audio/wav;base64,${base64}`);
    audio.playbackRate = business.aiConfig?.speed || 1.0;
    audio.play().catch(() => {});
  };

  const executeModelActions = async (actions: Array<{ name: string; args: Record<string, unknown> }>) => {
    const notes: string[] = [];
    for (const act of actions) {
      if (act.name === 'captureLead') {
        const name = String(act.args.name || 'Prospect');
        const phone = String(act.args.phone || '+10000000000');
        await addDoc(collection(db, `businesses/${business.id}/customers`), {
          businessId: business.id,
          name,
          phone,
          email: act.args.email ? String(act.args.email) : '',
          leadStatus: 'new_lead',
          notes: String(act.args.notes || 'Captured during AI receptionist test'),
          source: channel === 'voice' ? 'phone' : 'whatsapp',
          consentRecorded: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notes.push(`Captured lead: ${name}`);
      } else if (act.name === 'bookAppointment') {
        const customerName = String(act.args.customerName || 'Guest');
        const serviceName = String(act.args.serviceName || 'Appointment');
        const date = String(act.args.date || new Date().toISOString().slice(0, 10));
        const time = String(act.args.time || '10:00');
        const durationMin = Number(act.args.durationMin || 30);
        await addDoc(collection(db, `businesses/${business.id}/appointments`), {
          businessId: business.id,
          customerName,
          customerPhone: String(act.args.customerPhone || ''),
          serviceName,
          servicePrice: typeof act.args.servicePrice === 'number' ? act.args.servicePrice : business.bookingRules?.defaultBookingValue || 0,
          durationMin,
          date,
          time,
          status: 'confirmed',
          source: channel === 'voice' ? 'phone' : 'whatsapp',
          notes: String(act.args.notes || 'Booked by Raynix AI test session'),
          reminderSent: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notes.push(`Booked ${serviceName} on ${date} at ${time}`);
      } else if (act.name === 'escalateToHuman') {
        await addDoc(collection(db, `businesses/${business.id}/notifications`), {
          businessId: business.id,
          type: 'escalation',
          title: `Human Handoff · ${String(act.args.department || 'Front Desk')}`,
          body: String(act.args.reason || 'Customer requested human assistance.'),
          read: false,
          createdAt: serverTimestamp(),
        });
        notes.push(`Escalated to ${String(act.args.department || 'Staff')}`);
      }
    }
    return notes.join(' · ');
  };

  const formatErrorText = (raw: string) => {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        const inner = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
        if (inner?.code === 503 || inner?.status === 'UNAVAILABLE') {
          return 'The AI receptionist is experiencing temporary high demand. Tap Retry to try again.';
        }
        if (typeof inner?.message === 'string' && inner.message.trim()) {
          return inner.message.trim();
        }
      } catch {
        // ignore JSON parse failure
      }
    }
    return raw;
  };

  const sendReceptionistMessage = async (
    userMsg: string,
    historyBeforeUser: Array<{ role: 'user' | 'model'; text: string }>,
    appendUserTurn: boolean
  ) => {
    setErrorMsg(null);
    setFailedPayload(null);

    if (appendUserTurn) {
      setTurns((prev) => [...prev, { role: 'user' as const, text: userMsg }]);
    }
    setLoading(true);

    try {
      const res = await fetch('/api/ai/receptionist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: buildContextPayload(),
          channel,
          history: historyBeforeUser,
          userMessage: userMsg,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `AI receptionist request failed (${res.status})`);
      }

      let actionNote = '';
      if (Array.isArray(data.actions) && data.actions.length > 0) {
        actionNote = await executeModelActions(data.actions);
      }

      setTurns((prev) => [
        ...prev,
        { role: 'model', text: data.reply, actionNote: actionNote || undefined },
      ]);

      if (speakReplies && channel === 'voice' && data.reply) {
        try {
          const ttsRes = await fetch('/api/ai/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: data.reply,
              voiceName: business.aiConfig?.voiceName || 'Kore',
              style: business.aiConfig?.tone,
            }),
          });
          if (ttsRes.ok) {
            const ttsData = await ttsRes.json();
            if (ttsData.audioBase64) playWavBase64(ttsData.audioBase64);
          }
        } catch {
          // Optional TTS audio playback shouldn't fail a successful text turn
        }
      }
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Unable to reach AI server.';
      setErrorMsg(formatErrorText(rawMsg));
      setFailedPayload({ userMessage: userMsg, history: historyBeforeUser });
    } finally {
      setLoading(false);
    }
  };

  const handleSendTextTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput('');
    const historySnapshot = turns.map((t) => ({ role: t.role, text: t.text }));
    await sendReceptionistMessage(userMsg, historySnapshot, true);
  };

  const stopLiveCall = () => {
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
    inputCtxRef.current?.close().catch(() => {});
    outputCtxRef.current?.close().catch(() => {});
    setMicActive(false);
    setLiveConnected(false);
  };

  useEffect(() => {
    return () => {
      stopLiveCall();
    };
  }, []);

  const startLiveCall = async () => {
    setErrorMsg(null);
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-receptionist`);
      wsRef.current = ws;

      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'init', context: buildContextPayload() }));
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          setLiveConnected(true);
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message);
        } else if (msg.type === 'input_transcript' && msg.text) {
          setTurns((prev) => [...prev, { role: 'user', text: msg.text }]);
        } else if (msg.type === 'output_transcript' && msg.text) {
          setTurns((prev) => [...prev, { role: 'model', text: msg.text }]);
        } else if (msg.type === 'audio' && msg.data && outputCtxRef.current) {
          const binary = atob(msg.data);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const int16 = new Int16Array(bytes.buffer);
          const float32 = new Float32Array(int16.length);
          for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

          const buffer = outputCtxRef.current.createBuffer(1, float32.length, 24000);
          buffer.getChannelData(0).set(float32);
          const source = outputCtxRef.current.createBufferSource();
          source.buffer = buffer;
          source.connect(outputCtxRef.current.destination);
          const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
          source.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;
        }
      };

      ws.onclose = () => {
        setLiveConnected(false);
        setMicActive(false);
      };

      // Capture microphone 16kHz PCM
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const src = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      src.connect(processor);
      processor.connect(inputCtx.destination);
      setMicActive(true);

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        const f32 = e.inputBuffer.getChannelData(0);
        const i16 = new Int16Array(f32.length);
        for (let i = 0; i < f32.length; i++) {
          const s = Math.max(-1, Math.min(1, f32[i]));
          i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const bytes = new Uint8Array(i16.buffer);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        wsRef.current.send(JSON.stringify({ type: 'audio', data: btoa(bin) }));
      };
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone permission or live audio session failed.'
      );
      stopLiveCall();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Test AI Receptionist · {business.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Voice: {business.aiConfig?.voiceName || 'Kore'} · Grounded on {knowledge.length} KB items
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopLiveCall();
              onClose();
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>

        <div className="px-4 sm:px-5 pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                stopLiveCall();
                setMode('text_tts');
              }}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                mode === 'text_tts'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Chat & Voice Reply
            </button>
            <button
              type="button"
              onClick={() => setMode('voice_live')}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                mode === 'voice_live'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Live Mic Call (Real-Time)
            </button>
          </div>

          {mode === 'text_tts' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChannel(channel === 'voice' ? 'whatsapp' : 'voice')}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Channel: {channel === 'voice' ? 'Phone' : 'WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => setSpeakReplies(!speakReplies)}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${
                  speakReplies
                    ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {speakReplies ? 'Audio On' : 'Muted'}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {turns.map((t, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${t.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                  t.role === 'user'
                    ? 'bg-slate-900 dark:bg-slate-700 text-white'
                    : 'bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/60 text-slate-900 dark:text-slate-100'
                }`}
              >
                {t.text}
              </div>
              {t.actionNote && (
                <span className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {t.actionNote}
                </span>
              )}
            </div>
          ))}
        </div>

        {errorMsg && (
          <div className="mx-4 mb-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            {failedPayload && mode === 'text_tts' && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  sendReceptionistMessage(failedPayload.userMessage, failedPayload.history, false)
                }
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 text-white px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        )}

        {mode === 'voice_live' ? (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-3">
            {!liveConnected && !micActive ? (
              <button
                type="button"
                onClick={startLiveCall}
                className="min-h-[48px] px-6 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 inline-flex items-center gap-2"
              >
                <Mic className="w-4 h-4" />
                Start Live Voice Call
              </button>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <Mic className="w-4 h-4" />
                  Live Call Connected — Speak into your microphone
                </span>
                <button
                  type="button"
                  onClick={stopLiveCall}
                  className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 inline-flex items-center gap-2"
                >
                  <PhoneOff className="w-4 h-4" />
                  End Call
                </button>
              </>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleSendTextTurn}
            className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about prices, hours, or book an appointment..."
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {loading ? 'Thinking...' : 'Send'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
