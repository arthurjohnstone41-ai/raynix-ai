import React, { useEffect, useState } from 'react';
import {
  Volume2,
  Phone,
  MessageSquare,
  Shield,
  Users,
  CreditCard,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Crown,
  Sun,
  Moon,
  HelpCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { DEFAULT_PLANS } from '../lib/demoSeed.ts';
import { WORLD_COUNTRIES, applyDialCodePrefix, getCountryByCode } from '../lib/countries.ts';
import { KnowledgeBasePanel } from './KnowledgeBasePanel.tsx';
import { PhoneInputWithCountry } from './PhoneInputWithCountry.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import type {
  Appointment,
  Business,
  Conversation,
  Customer,
  KnowledgeItem,
  PlanId,
  StaffMember,
  SubscriptionPlan,
} from '../types/raynix.ts';

interface SettingsScreenProps {
  business: Business;
  knowledge: KnowledgeItem[];
  staff: StaffMember[];
  customers: Customer[];
  appointments: Appointment[];
  conversations: Conversation[];
  plans: SubscriptionPlan[];
  isAdmin: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenAdmin: () => void;
  onOpenWizard: () => void;
  onOpenVoiceTest: () => void;
}

type SettingsSection =
  | 'voice'
  | 'knowledge'
  | 'integrations'
  | 'team'
  | 'billing'
  | 'privacy';

const VOICE_OPTIONS = [
  {
    id: 'Kore' as const,
    label: 'Maya (Kore)',
    gender: 'female' as const,
    desc: 'Warm, articulate hospitality & salon voice',
    avatar: '/src/assets/images/avatar_voice_female_1796838548254.jpg',
  },
  {
    id: 'Zephyr' as const,
    label: 'Elena (Zephyr)',
    gender: 'female' as const,
    desc: 'Bright, reassuring medical & clinic concierge',
    avatar: '/src/assets/images/avatar_business_owner_1796838546640.jpg',
  },
  {
    id: 'Puck' as const,
    label: 'David (Puck)',
    gender: 'male' as const,
    desc: 'Friendly, confident service desk specialist',
    avatar: '/src/assets/images/avatar_voice_male_1796838547810.jpg',
  },
  {
    id: 'Charon' as const,
    label: 'Marcus (Charon)',
    gender: 'male' as const,
    desc: 'Calm, executive automotive & property concierge',
    avatar: '/src/assets/images/avatar_voice_male_1796838547810.jpg',
  },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  business,
  knowledge,
  staff,
  customers,
  appointments,
  conversations,
  plans,
  isAdmin,
  darkMode,
  onToggleDarkMode,
  onOpenAdmin,
  onOpenWizard,
  onOpenVoiceTest,
}) => {
  const [section, setSection] = useState<SettingsSection>('voice');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Voice & AI config
  const [aiConfig, setAiConfig] = useState(business.aiConfig);
  const [previewingVoice, setPreviewingVoice] = useState(false);

  // Integrations
  const [health, setHealth] = useState<{
    gemini?: { configured: boolean; label: string };
    telephony?: {
      providers: Array<{
        id: string;
        name: string;
        configured: boolean;
        missingVars: string[];
        supportsCountries: string[];
      }>;
    };
    whatsapp?: { configured: boolean; missingVars: string[] };
    stripe?: { configured: boolean; missingVars: string[] };
  } | null>(null);
  const [telephonyProvider, setTelephonyProvider] = useState(
    business.integrations?.telephonyProvider || 'twilio'
  );
  const [countryCode, setCountryCode] = useState(
    business.integrations?.countryCode || 'US'
  );
  const [phoneNumber, setPhoneNumber] = useState(
    business.integrations?.phoneNumber || ''
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    business.integrations?.whatsappNumber || ''
  );
  const [googleCal, setGoogleCal] = useState(
    business.integrations?.googleCalendarConnected || false
  );
  const [testCallTo, setTestCallTo] = useState('');

  // Team
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffDept, setNewStaffDept] = useState('Front Desk');

  // Notifications
  const [notifConfig, setNotifConfig] = useState(business.notificationsConfig);

  // Support ticket
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  useEffect(() => {
    setAiConfig(business.aiConfig);
    setNotifConfig(business.notificationsConfig);
  }, [business.id, business.aiConfig, business.notificationsConfig]);

  useEffect(() => {
    fetch('/api/integrations/health')
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => {});
  }, []);

  const showSaved = (msg: string) => {
    setErrorBanner(null);
    setSaveBanner(msg);
    setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleSaveAIConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const path = `businesses/${business.id}`;
    try {
      await updateDoc(doc(db, path), {
        aiConfig,
        updatedAt: serverTimestamp(),
      });
      showSaved('AI Voice & Receptionist settings saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handlePreviewVoice = async () => {
    setPreviewingVoice(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text:
            aiConfig.greeting ||
            `Hello! Welcome to ${business.name}. How can I assist you today?`,
          voiceName: aiConfig.voiceName,
          style: aiConfig.tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice preview failed.');
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audio.playbackRate = aiConfig.speed || 1.0;
      await audio.play();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to preview voice.');
    } finally {
      setPreviewingVoice(false);
    }
  };

  const handleVerifyAndSaveTelephony = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    try {
      const res = await fetch('/api/integrations/verify-telephony', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: telephonyProvider,
          countryCode,
          phoneNumber,
        }),
      });
      const check = await res.json();
      const path = `businesses/${business.id}`;
      await updateDoc(doc(db, path), {
        integrations: {
          ...business.integrations,
          telephonyProvider,
          countryCode,
          phoneNumber,
          telephonyConnected: Boolean(check.eligible),
          whatsappNumber,
          whatsappConnected: Boolean(health?.whatsapp?.configured && whatsappNumber),
          googleCalendarConnected: googleCal,
        },
        updatedAt: serverTimestamp(),
      });

      if (!check.eligible) {
        setErrorBanner(check.reason);
      } else {
        showSaved(`Verified and connected ${check.provider} (${phoneNumber}).`);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to verify telephony provider.'
      );
    }
  };

  const handleInitiateTestCall = async () => {
    setErrorBanner(null);
    try {
      const res = await fetch('/api/telephony/test-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toPhone: testCallTo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Test PSTN call requires Twilio credentials.');
        return;
      }
      showSaved(`Outbound test call initiated (SID: ${data.callSid}).`);
    } catch {
      setErrorBanner('Unable to dispatch outbound PSTN call.');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const path = `businesses/${business.id}/staff`;
    try {
      await addDoc(collection(db, path), {
        businessId: business.id,
        name: newStaffName.trim(),
        email: newStaffEmail.trim(),
        department: newStaffDept,
        role: 'Staff',
        available: true,
        createdAt: serverTimestamp(),
      });
      setNewStaffName('');
      setNewStaffEmail('');
      showSaved('Employee added to routing directory.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleToggleStaffAvailability = async (member: StaffMember) => {
    const path = `businesses/${business.id}/staff/${member.id}`;
    try {
      await updateDoc(doc(db, path), { available: !member.available });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveNotifications = async () => {
    const path = `businesses/${business.id}`;
    try {
      await updateDoc(doc(db, path), {
        notificationsConfig: notifConfig,
        updatedAt: serverTimestamp(),
      });
      showSaved('Notification preferences saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSwitchPlan = async (plan: SubscriptionPlan) => {
    setErrorBanner(null);
    const path = `businesses/${business.id}`;
    try {
      // Attempt Stripe checkout if server key configured
      const checkoutRes = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          priceMonthly: plan.priceMonthly,
          businessId: business.id,
        }),
      });
      const checkoutData = await checkoutRes.json();

      await updateDoc(doc(db, path), {
        planId: plan.id as PlanId,
        usage: {
          ...business.usage,
          callMinutesLimit: plan.callMinutesLimit,
          aiInteractionsLimit: plan.aiInteractionsLimit,
          whatsappMessagesLimit: plan.whatsappMessagesLimit,
        },
        updatedAt: serverTimestamp(),
      });

      if (checkoutData.checkoutUrl) {
        window.location.href = checkoutData.checkoutUrl;
        return;
      }
      showSaved(
        `Switched workspace allowance to ${plan.name} ($${plan.priceMonthly}/mo).${
          checkoutData.requiresCredentials
            ? ' Configure STRIPE_SECRET_KEY on server for live card checkout.'
            : ''
        }`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'supportTickets'), {
        businessId: business.id,
        ownerId: business.ownerId,
        businessName: business.name,
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTicketSubject('');
      setTicketMessage('');
      showSaved('Support request submitted to the Raynix AI platform team.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'supportTickets');
    }
  };

  const handleExportAllData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      business,
      knowledge,
      customers,
      appointments,
      conversations,
      staff,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raynix-${business.name.toLowerCase().replace(/\s+/g, '-')}-export.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteWorkspace = async () => {
    const path = `businesses/${business.id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const activePlans = plans.length > 0 ? plans : DEFAULT_PLANS;

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Settings & AI Configuration
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Customize voice, knowledge base, integrations, team, and subscription
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1528] px-3 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={onOpenWizard}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1528] px-3 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            Setup Wizard
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl bg-slate-900 dark:bg-violet-600 px-3.5 text-xs font-semibold text-white"
            >
              <Crown className="w-4 h-4" />
              Super Admin
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-x-auto">
        {(
          [
            { id: 'voice', label: 'AI Voice & Rules' },
            { id: 'knowledge', label: 'Knowledge Base' },
            { id: 'integrations', label: 'Phone & WhatsApp' },
            { id: 'team', label: 'Team & Alerts' },
            { id: 'billing', label: 'Plan & Usage' },
            { id: 'privacy', label: 'Privacy & Support' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              section === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {saveBanner && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* 1. AI Voice & Rules */}
      {section === 'voice' && (
        <form
          onSubmit={handleSaveAIConfig}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Select Receptionist Voice Persona
            </h2>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {VOICE_OPTIONS.map((v) => {
                const selected = aiConfig.voiceName === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      setAiConfig({
                        ...aiConfig,
                        voiceName: v.id,
                        voiceGender: v.gender,
                      })
                    }
                    className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-colors ${
                      selected
                        ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <img
                      src={v.avatar}
                      alt={v.label}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {v.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {v.gender === 'female' ? 'Female' : 'Male'} · {v.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Language
              </label>
              <select
                value={aiConfig.language}
                onChange={(e) =>
                  setAiConfig({ ...aiConfig, language: e.target.value })
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option>English (US)</option>
                <option>English (UK)</option>
                <option>Spanish</option>
                <option>French</option>
                <option>German</option>
                <option>Portuguese</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tone & Personality
              </label>
              <input
                type="text"
                value={aiConfig.tone}
                onChange={(e) => setAiConfig({ ...aiConfig, tone: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Speaking Speed ({aiConfig.speed.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={aiConfig.speed}
                onChange={(e) =>
                  setAiConfig({ ...aiConfig, speed: Number(e.target.value) })
                }
                className="w-full mt-2 accent-violet-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Greeting Message
            </label>
            <textarea
              rows={2}
              value={aiConfig.greeting}
              onChange={(e) =>
                setAiConfig({ ...aiConfig, greeting: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Business Instructions
            </label>
            <textarea
              rows={3}
              value={aiConfig.instructions}
              onChange={(e) =>
                setAiConfig({ ...aiConfig, instructions: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Human Handoff & Escalation Rules
            </label>
            <textarea
              rows={2}
              value={aiConfig.handoffRules}
              onChange={(e) =>
                setAiConfig({ ...aiConfig, handoffRules: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={aiConfig.medicalSafeMode}
              onChange={(e) =>
                setAiConfig({ ...aiConfig, medicalSafeMode: e.target.checked })
              }
              className="rounded border-slate-300 text-violet-600"
            />
            Enforce Medical Safety Guardrail (blocks diagnosis/clinical advice; administrative & booking only)
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewVoice}
                disabled={previewingVoice}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Volume2 className="w-4 h-4 text-violet-600" />
                {previewingVoice ? 'Synthesizing...' : 'Hear Voice Sample'}
              </button>
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[44px] rounded-xl border border-violet-300 dark:border-violet-800 px-4 text-xs font-semibold text-violet-700 dark:text-violet-300"
              >
                Open Full Voice Test
              </button>
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Save AI Settings
            </button>
          </div>
        </form>
      )}

      {/* 2. Knowledge Base */}
      {section === 'knowledge' && (
        <KnowledgeBasePanel businessId={business.id} knowledge={knowledge} />
      )}

      {/* 3. Phone & WhatsApp Integrations */}
      {section === 'integrations' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Server Integration Readiness
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Gemini AI Engine
                </div>
                <div className="mt-1 text-slate-600 dark:text-slate-400">
                  {health?.gemini?.label || 'Checking...'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  WhatsApp Business Cloud API
                </div>
                <div className="mt-1 text-slate-600 dark:text-slate-400">
                  {health?.whatsapp?.configured
                    ? 'Connected via Server Credentials'
                    : `Requires env: ${health?.whatsapp?.missingVars?.join(', ') || 'WHATSAPP_ACCESS_TOKEN'}`}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Stripe Billing
                </div>
                <div className="mt-1 text-slate-600 dark:text-slate-400">
                  {health?.stripe?.configured
                    ? 'Live Checkout Ready'
                    : 'Requires server env: STRIPE_SECRET_KEY'}
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleVerifyAndSaveTelephony}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-violet-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Telephony & Voice AI Provider
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Provider
                </label>
                <select
                  value={telephonyProvider}
                  onChange={(e) =>
                    setTelephonyProvider(
                      e.target.value as 'twilio' | 'telnyx' | 'retell' | 'vapi'
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value="twilio">Twilio Programmable Voice</option>
                  <option value="telnyx">Telnyx Voice API</option>
                  <option value="retell">Retell AI</option>
                  <option value="vapi">Vapi Voice Platform</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Country & Dial Code
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    const prevDial = getCountryByCode(countryCode).dialCode;
                    const nextDial = getCountryByCode(nextCode).dialCode;
                    setCountryCode(nextCode);
                    setPhoneNumber((prev) => applyDialCodePrefix(prev, prevDial, nextDial));
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  {WORLD_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code}) · {c.dialCode}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Business Phone (E.164)
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder={`${getCountryByCode(countryCode).dialCode} 4155550148`}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  WhatsApp Business Number
                </label>
                <PhoneInputWithCountry
                  value={whatsappNumber}
                  onChange={setWhatsappNumber}
                  defaultCountryCode={countryCode}
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 min-h-[42px] text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={googleCal}
                    onChange={(e) => setGoogleCal(e.target.checked)}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  Enable Google Calendar Two-Way Sync
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Webhook URL:{' '}
                <code className="font-mono-tabular">
                  {window.location.origin}/api/webhooks/twilio/voice
                </code>
              </div>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Verify Country & Save Channels
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <PhoneInputWithCountry
              value={testCallTo}
              onChange={setTestCallTo}
              defaultCountryCode={countryCode}
              placeholder="Destination phone for PSTN call test"
              className="flex-1"
            />
            <button
              type="button"
              onClick={handleInitiateTestCall}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Place PSTN Test Call
            </button>
          </div>
        </div>
      )}

      {/* 4. Team & Notifications */}
      {section === 'team' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Employees & Call Routing Departments
              </h2>
            </div>

            <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                required
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Employee name"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                required
                type="email"
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="Email"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                required
                type="text"
                value={newStaffDept}
                onChange={(e) => setNewStaffDept(e.target.value)}
                placeholder="Department"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Add Employee
              </button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((m) => (
                <div
                  key={m.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {m.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {m.department} · {m.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleStaffAvailability(m)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                      m.available
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {m.available ? 'Available for Handoff' : 'Away'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Automated Follow-ups & Push Notifications
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {(
                [
                  ['appointmentReminders', 'Automated appointment reminders'],
                  ['missedCallAlerts', 'Missed-call mobile alerts'],
                  ['newLeadAlerts', 'New lead captured alerts'],
                  ['unansweredEnquiryAlerts', 'Unanswered enquiry escalations'],
                  ['bookingConfirmations', 'Instant booking confirmations'],
                  ['customerFollowups', 'Post-visit customer follow-ups'],
                  ['cancelledAppointmentAlerts', 'Cancelled appointment alerts'],
                  ['pushEnabled', 'Mobile push notifications'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 p-3 cursor-pointer"
                >
                  <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    {label}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(notifConfig[key])}
                    onChange={(e) =>
                      setNotifConfig({ ...notifConfig, [key]: e.target.checked })
                    }
                    className="rounded border-slate-300 text-violet-600"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveNotifications}
              className="min-h-[42px] rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Save Notification Preferences
            </button>
          </div>
        </div>
      )}

      {/* 5. Subscription Plans & Usage */}
      {section === 'billing' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-violet-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Monthly Allowance & Usage
                </h2>
              </div>
              <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 uppercase">
                Current: {business.planId}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(
                [
                  [
                    'Voice Call Minutes',
                    business.usage?.callMinutesUsed || 0,
                    business.usage?.callMinutesLimit || 1000,
                  ],
                  [
                    'AI Interactions',
                    business.usage?.aiInteractionsUsed || 0,
                    business.usage?.aiInteractionsLimit || 5000,
                  ],
                  [
                    'WhatsApp Messages',
                    business.usage?.whatsappMessagesUsed || 0,
                    business.usage?.whatsappMessagesLimit || 2500,
                  ],
                ] as const
              ).map(([label, used, max]) => {
                const pct = Math.min(100, Math.round((used / Math.max(1, max)) * 100));
                return (
                  <div
                    key={label}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 p-3.5"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {label}
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {used.toLocaleString()} / {max.toLocaleString()}
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-violet-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activePlans.map((plan) => {
              const isCurrent = business.planId === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between ${
                    isCurrent
                      ? 'border-violet-600 bg-violet-50/40 dark:bg-violet-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {plan.name}
                    </div>
                    <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      ${plan.priceMonthly}
                      <span className="text-xs font-normal text-slate-500">/month</span>
                    </div>
                    <div className="mt-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums space-y-1">
                      <div>{plan.callMinutesLimit.toLocaleString()} call minutes</div>
                      <div>{plan.aiInteractionsLimit.toLocaleString()} AI interactions</div>
                      <div>{plan.whatsappMessagesLimit.toLocaleString()} WhatsApp msgs</div>
                      <div>Up to {plan.maxEmployees} employees</div>
                    </div>
                    <ul className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {plan.features.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => handleSwitchPlan(plan)}
                    className={`mt-5 w-full min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-default'
                        : 'bg-violet-600 text-white hover:bg-violet-700'
                    }`}
                  >
                    {isCurrent ? 'Current Plan' : `Switch to ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Privacy, Call Retention & Support */}
      {section === 'privacy' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-violet-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Recording Consent, Data Retention & Portability
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Recording Consent Notice
                </label>
                <input
                  type="text"
                  value={aiConfig.recordingConsentNotice}
                  onChange={(e) =>
                    setAiConfig({ ...aiConfig, recordingConsentNotice: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Call Log Retention Window
                </label>
                <select
                  value={aiConfig.callRetentionDays}
                  onChange={(e) =>
                    setAiConfig({
                      ...aiConfig,
                      callRetentionDays: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value={7}>7 days</option>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={365}>365 days</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveAIConfig}
                className="min-h-[42px] rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Save Privacy Settings
              </button>
              <button
                type="button"
                onClick={handleExportAllData}
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Download className="w-4 h-4" />
                Export All Workspace JSON
              </button>
              <button
                type="button"
                onClick={handleDeleteWorkspace}
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-red-200 dark:border-red-900 px-4 text-xs font-semibold text-red-600 dark:text-red-400"
              >
                <Trash2 className="w-4 h-4" />
                Delete Workspace
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSubmitSupport}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-violet-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Contact Raynix AI Support
              </h3>
            </div>
            <input
              required
              type="text"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject (e.g. Need help verifying WhatsApp Business ID)"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              required
              rows={3}
              value={ticketMessage}
              onChange={(e) => setTicketMessage(e.target.value)}
              placeholder="Describe how we can help..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-slate-900 dark:bg-violet-600 px-4 text-xs font-semibold text-white"
            >
              Submit Support Ticket
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
