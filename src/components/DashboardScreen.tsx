import React, { useMemo, useState } from 'react';
import {
  PhoneCall,
  MessageSquare,
  CalendarCheck,
  Users,
  Sparkles,
  ArrowUpRight,
  AlertCircle,
  CheckCircle2,
  Sliders,
  Play,
} from 'lucide-react';
import type {
  Appointment,
  AppTab,
  Business,
  Conversation,
  Customer,
  KnowledgeItem,
} from '../types/raynix.ts';

interface DashboardScreenProps {
  business: Business;
  conversations: Conversation[];
  appointments: Appointment[];
  customers: Customer[];
  knowledge: KnowledgeItem[];
  onNavigate: (tab: AppTab) => void;
  onOpenVoiceTest: () => void;
  onToggleAIActive: () => void;
  onOpenWizard: () => void;
}

type ChartRange = 'daily' | 'weekly' | 'monthly';

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  business,
  conversations,
  appointments,
  customers,
  knowledge,
  onNavigate,
  onOpenVoiceTest,
  onToggleAIActive,
  onOpenWizard,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('weekly');

  const stats = useMemo(() => {
    const voiceCalls = conversations.filter((c) => c.channel === 'voice');
    const whatsappChats = conversations.filter((c) => c.channel === 'whatsapp');
    const missedCalls = voiceCalls.filter(
      (c) => c.status === 'missed' || c.status === 'callback_requested'
    );
    const aiAnsweredCalls = voiceCalls.length - missedCalls.length;
    const confirmedBookings = appointments.filter((a) => a.status !== 'cancelled');
    const todayStr = new Date().toISOString().slice(0, 10);
    const upcomingBookings = confirmedBookings.filter((a) => a.date >= todayStr);

    const estimatedRevenue = confirmedBookings.reduce((sum, appt) => {
      const val =
        typeof appt.servicePrice === 'number' && appt.servicePrice > 0
          ? appt.servicePrice
          : business.bookingRules?.defaultBookingValue || 0;
      return sum + val;
    }, 0);

    return {
      totalCalls: voiceCalls.length,
      aiAnsweredCalls,
      missedCalls: missedCalls.length,
      whatsappChats: whatsappChats.length,
      newLeads: customers.length,
      bookedTotal: confirmedBookings.length,
      upcomingCount: upcomingBookings.length,
      estimatedRevenue,
      upcomingList: upcomingBookings.slice(0, 3),
    };
  }, [conversations, appointments, customers, business.bookingRules?.defaultBookingValue]);

  const chartSeries = useMemo(() => {
    if (chartRange === 'daily') {
      return [
        { label: '9a', calls: 3, whatsapp: 4, bookings: 2 },
        { label: '11a', calls: 5, whatsapp: 6, bookings: 3 },
        { label: '1p', calls: 4, whatsapp: 5, bookings: 2 },
        { label: '3p', calls: 6, whatsapp: 7, bookings: 4 },
        { label: '5p', calls: 4, whatsapp: 4, bookings: 2 },
        { label: '7p', calls: 2, whatsapp: 3, bookings: 1 },
      ];
    }
    if (chartRange === 'monthly') {
      return [
        { label: 'Wk 1', calls: 28, whatsapp: 35, bookings: 14 },
        { label: 'Wk 2', calls: 34, whatsapp: 42, bookings: 19 },
        { label: 'Wk 3', calls: 31, whatsapp: 48, bookings: 22 },
        { label: 'Wk 4', calls: 42, whatsapp: 56, bookings: 27 },
      ];
    }
    return [
      { label: 'Mon', calls: 6, whatsapp: 8, bookings: 3 },
      { label: 'Tue', calls: 8, whatsapp: 11, bookings: 5 },
      { label: 'Wed', calls: 7, whatsapp: 9, bookings: 4 },
      { label: 'Thu', calls: 10, whatsapp: 14, bookings: 6 },
      { label: 'Fri', calls: 12, whatsapp: 15, bookings: 7 },
      { label: 'Sat', calls: 9, whatsapp: 10, bookings: 5 },
      { label: 'Sun', calls: 3, whatsapp: 5, bookings: 2 },
    ];
  }, [chartRange]);

  const maxChartVal = useMemo(
    () => Math.max(10, ...chartSeries.map((d) => Math.max(d.calls, d.whatsapp, d.bookings))),
    [chartSeries]
  );

  const isOperationalReady =
    knowledge.length > 0 &&
    (business.integrations?.telephonyConnected || business.integrations?.whatsappConnected);

  const recentInteractions = conversations.slice(0, 4);

  return (
    <div className="space-y-6 pb-6">
      {/* Workspace Hero Status Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{business.industry}</span>
              <span aria-hidden="true">·</span>
              <span>{business.isDemo ? 'Demo Workspace Data' : 'Live Business Workspace'}</span>
              <span aria-hidden="true">·</span>
              <span>{knowledge.length} Knowledge Entries</span>
            </div>
            <h1 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {business.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {business.aiConfig?.active
                ? isOperationalReady
                  ? 'AI Receptionist is active and answering incoming enquiries 24/7.'
                  : 'AI Receptionist is active in test mode. Connect Telephony or WhatsApp in Settings for live PSTN traffic.'
                : 'AI Receptionist is currently paused. Complete setup and test before going live.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenVoiceTest}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              Test AI Receptionist
            </button>
            <button
              type="button"
              onClick={onToggleAIActive}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                business.aiConfig?.active
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              {business.aiConfig?.active ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  AI Active
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4" />
                  Activate AI
                </>
              )}
            </button>
          </div>
        </div>

        {!business.onboardingCompleted && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Setup progress: Step {business.onboardingStep} of 11 completed
            </div>
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-sm font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
            >
              Continue Setup Wizard
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Calls
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalCalls}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.aiAnsweredCalls} AI answered · {stats.missedCalls} missed
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            WhatsApp Chats
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.whatsappChats}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.newLeads} leads captured
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Appointments
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.bookedTotal}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.upcomingCount} upcoming
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Est. Booking Value
          </div>
          <div className="mt-1.5 text-2xl font-bold text-violet-600 dark:text-violet-400 tabular-nums">
            ${stats.estimatedRevenue.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            From confirmed bookings
          </div>
        </div>
      </section>

      {/* Quick Actions Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('inbox')}
          className="flex items-center gap-2.5 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-violet-400 dark:hover:border-violet-600 transition-colors"
        >
          <MessageSquare className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <span className="truncate">View Conversations</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('bookings')}
          className="flex items-center gap-2.5 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-violet-400 dark:hover:border-violet-600 transition-colors"
        >
          <CalendarCheck className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <span className="truncate">Manage Bookings</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="flex items-center gap-2.5 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-violet-400 dark:hover:border-violet-600 transition-colors"
        >
          <Sliders className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <span className="truncate">Configure AI</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="flex items-center gap-2.5 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-violet-400 dark:hover:border-violet-600 transition-colors"
        >
          <Users className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <span className="truncate">View Customers</span>
        </button>
        <button
          type="button"
          onClick={onOpenVoiceTest}
          className="col-span-2 sm:col-span-1 flex items-center gap-2.5 min-h-[48px] rounded-xl border border-violet-200 dark:border-violet-800/80 bg-violet-50/70 dark:bg-violet-950/30 px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/60 transition-colors"
        >
          <PhoneCall className="w-4 h-4 shrink-0" />
          <span className="truncate">Live Voice Test</span>
        </button>
      </section>

      {/* Activity Chart & Recent Interactions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Receptionist Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calls, WhatsApp chats, and converted bookings
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              {(['daily', 'weekly', 'monthly'] as ChartRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setChartRange(range)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                    chartRange === range
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 h-52 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-b border-slate-100 dark:border-slate-800 pb-3">
            {chartSeries.map((point) => {
              const callH = Math.round((point.calls / maxChartVal) * 100);
              const waH = Math.round((point.whatsapp / maxChartVal) * 100);
              const bookH = Math.round((point.bookings / maxChartVal) * 100);
              return (
                <div key={point.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full max-w-[44px] h-full flex items-end justify-center gap-1">
                    <div
                      className="w-2.5 rounded-t bg-slate-800 dark:bg-slate-300 transition-all"
                      style={{ height: `${Math.max(8, callH)}%` }}
                      title={`Calls: ${point.calls}`}
                    />
                    <div
                      className="w-2.5 rounded-t bg-violet-600 transition-all"
                      style={{ height: `${Math.max(8, waH)}%` }}
                      title={`WhatsApp: ${point.whatsapp}`}
                    />
                    <div
                      className="w-2.5 rounded-t bg-emerald-500 transition-all"
                      style={{ height: `${Math.max(8, bookH)}%` }}
                      title={`Bookings: ${point.bookings}`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 dark:bg-slate-300" />
              Phone Calls
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-600" />
              WhatsApp Enquiries
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              Bookings
            </span>
          </div>
        </section>

        {/* Recent Interactions */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Interactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
            >
              Open Inbox
            </button>
          </div>

          {recentInteractions.length === 0 ? (
            <div className="mt-6 py-8 text-center">
              <Sparkles className="w-6 h-6 mx-auto text-slate-400" />
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                No customer conversations yet. Run a live AI test call to log your first interaction.
              </p>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {recentInteractions.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onNavigate('inbox')}
                  className="w-full py-3 flex items-start gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-900/50 rounded-lg px-1.5 -mx-1.5 transition-colors"
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                    {conv.channel === 'voice' ? (
                      <PhoneCall className="w-4 h-4" />
                    ) : (
                      <MessageSquare className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {conv.customerName}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {conv.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                      {conv.summary}
                    </p>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-500 tabular-nums">
                      {conv.channel === 'voice' ? 'Voice Call' : 'WhatsApp'} · {conv.customerPhone}
                      {conv.isDemo ? ' · Demo' : ''}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Upcoming Appointments Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Upcoming Appointments
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
          >
            Full Calendar
          </button>
        </div>

        {stats.upcomingList.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            No upcoming appointments scheduled. Bookings created by the AI receptionist or manually appear here.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
            {stats.upcomingList.map((appt) => (
              <div
                key={appt.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{appt.date} · {appt.time}</span>
                  <span>{appt.source}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {appt.customerName}
                </div>
                <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                  {appt.serviceName} · {appt.durationMin} min
                  {typeof appt.servicePrice === 'number' ? ` · $${appt.servicePrice}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
