import React, { useEffect, useState } from 'react';
import { Crown, ArrowLeft, ShieldAlert, CheckCircle2 } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { DEFAULT_PLANS } from '../lib/demoSeed.ts';
import type {
  Business,
  SubscriptionPlan,
  SupportTicket,
} from '../types/raynix.ts';

interface SuperAdminDashboardProps {
  plans: SubscriptionPlan[];
  onBack: () => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  plans,
  onBack,
}) => {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [tab, setTab] = useState<'businesses' | 'plans' | 'tickets'>('businesses');
  const [editablePlans, setEditablePlans] = useState<SubscriptionPlan[]>(
    plans.length ? plans : DEFAULT_PLANS
  );

  useEffect(() => {
    if (plans.length > 0) setEditablePlans(plans);
  }, [plans]);

  useEffect(() => {
    const unsubBiz = onSnapshot(
      collection(db, 'businesses'),
      (snap) => {
        setBusinesses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'businesses')
    );

    const unsubTickets = onSnapshot(
      collection(db, 'supportTickets'),
      (snap) => {
        setTickets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
    );

    return () => {
      unsubBiz();
      unsubTickets();
    };
  }, []);

  const planPriceMap: Record<string, number> = {};
  editablePlans.forEach((p) => {
    planPriceMap[p.id] = p.priceMonthly;
  });

  const mrr = businesses
    .filter((b) => !b.suspended && !b.isDemo)
    .reduce((sum, b) => sum + (planPriceMap[b.planId] || 79), 0);

  const totalMinutes = businesses.reduce(
    (sum, b) => sum + (b.usage?.callMinutesUsed || 0),
    0
  );

  const toggleSuspend = async (biz: Business) => {
    const path = `businesses/${biz.id}`;
    try {
      await updateDoc(doc(db, path), {
        suspended: !biz.suspended,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSavePlan = async (plan: SubscriptionPlan) => {
    const path = `subscriptionPlans/${plan.id}`;
    try {
      await setDoc(doc(db, path), {
        ...plan,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleResolveTicket = async (t: SupportTicket) => {
    const path = `supportTickets/${t.id}`;
    try {
      await updateDoc(doc(db, path), {
        status: 'resolved',
        adminNotes: 'Resolved by Raynix AI Super Admin',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-400">
              <Crown className="w-3.5 h-3.5" />
              Platform Owner Console
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Raynix AI Super Admin
            </h1>
          </div>
        </div>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Registered Businesses</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {businesses.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Active Live MRR</div>
          <div className="mt-1 text-2xl font-bold text-violet-600 dark:text-violet-400 tabular-nums">
            ${mrr.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Platform Call Minutes</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalMinutes.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Open Support Tickets</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {tickets.filter((t) => t.status !== 'resolved').length}
          </div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 w-fit">
        {(
          [
            { id: 'businesses', label: 'Businesses & Usage' },
            { id: 'plans', label: 'Subscription Plans' },
            { id: 'tickets', label: 'Support Requests' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[36px] px-3.5 text-xs font-medium rounded-lg ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'businesses' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800">
          {businesses.map((biz) => (
            <div
              key={biz.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {biz.name}
                  {biz.isDemo && ' (Demo)'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {biz.industry} · Plan: {biz.planId} · {biz.usage?.callMinutesUsed || 0} mins ·{' '}
                  {biz.usage?.aiInteractionsUsed || 0} AI turns
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleSuspend(biz)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border ${
                  biz.suspended
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {biz.suspended ? 'Reactivate Account' : 'Suspend Account'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {editablePlans.map((plan, idx) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4 space-y-3"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {plan.name} ({plan.id})
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Monthly Price ($)
                </label>
                <input
                  type="number"
                  value={plan.priceMonthly}
                  onChange={(e) => {
                    const next = [...editablePlans];
                    next[idx] = { ...plan, priceMonthly: Number(e.target.value) };
                    setEditablePlans(next);
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Call Minutes Limit
                </label>
                <input
                  type="number"
                  value={plan.callMinutesLimit}
                  onChange={(e) => {
                    const next = [...editablePlans];
                    next[idx] = { ...plan, callMinutesLimit: Number(e.target.value) };
                    setEditablePlans(next);
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={() => handleSavePlan(plan)}
                className="w-full min-h-[40px] rounded-xl bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Save Plan Config
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'tickets' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800">
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No support tickets submitted yet.
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs text-slate-500">
                    {t.businessName} · Status: {t.status}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {t.subject}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {t.message}
                  </p>
                </div>
                {t.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => handleResolveTicket(t)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Resolved
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                    <ShieldAlert className="w-4 h-4" />
                    Resolved
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
