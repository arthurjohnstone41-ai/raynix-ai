import React, { useEffect, useState } from 'react';
import { Plus, Search, Download, Phone, Mail, ShieldCheck } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { PhoneInputWithCountry } from './PhoneInputWithCountry.tsx';
import type {
  Appointment,
  Business,
  Conversation,
  Customer,
  LeadStatus,
} from '../types/raynix.ts';

interface CustomersScreenProps {
  business: Business;
  customers: Customer[];
  conversations: Conversation[];
  appointments: Appointment[];
}

const LEAD_STATUSES: Array<{ value: LeadStatus; label: string }> = [
  { value: 'new_lead', label: 'New Lead' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'interested', label: 'Interested' },
  { value: 'appointment_booked', label: 'Appointment Booked' },
  { value: 'converted', label: 'Converted' },
  { value: 'lost', label: 'Lost' },
];

export const CustomersScreen: React.FC<CustomersScreenProps> = ({
  business,
  customers,
  conversations,
  appointments,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    customers[0]?.id || null
  );
  const [showAddModal, setShowAddModal] = useState(false);

  // Add customer state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [consentRecorded, setConsentRecorded] = useState(true);

  useEffect(() => {
    if (!selectedId && customers.length > 0) {
      setSelectedId(customers[0].id);
    }
  }, [customers, selectedId]);

  const selectedCustomer = customers.find((c) => c.id === selectedId) || null;
  const [editNotes, setEditNotes] = useState(selectedCustomer?.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setEditNotes(selectedCustomer?.notes || '');
  }, [selectedCustomer?.id, selectedCustomer?.notes]);

  const filtered = customers.filter((c) => {
    if (statusFilter !== 'all' && c.leadStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const path = `businesses/${business.id}/customers`;
    try {
      const ref = await addDoc(collection(db, path), {
        businessId: business.id,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        leadStatus: 'new_lead',
        notes: notes.trim(),
        source: 'manual',
        consentRecorded,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(ref.id);
      setShowAddModal(false);
      setName('');
      setPhone('');
      setEmail('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleStatusUpdate = async (customer: Customer, leadStatus: LeadStatus) => {
    const path = `businesses/${business.id}/customers/${customer.id}`;
    try {
      await updateDoc(doc(db, path), {
        leadStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedCustomer) return;
    setSavingNotes(true);
    const path = `businesses/${business.id}/customers/${selectedCustomer.id}`;
    try {
      await updateDoc(doc(db, path), {
        notes: editNotes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Name', 'Phone', 'Email', 'Lead Status', 'Source', 'Consent', 'Notes'];
    const rows = customers.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.phone}"`,
      `"${c.email || ''}"`,
      c.leadStatus,
      c.source || 'manual',
      c.consentRecorded ? 'Yes' : 'No',
      `"${(c.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${business.name.toLowerCase().replace(/\s+/g, '-')}-customers.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const customerHistory = selectedCustomer
    ? conversations.filter(
        (c) =>
          c.customerId === selectedCustomer.id ||
          c.customerPhone === selectedCustomer.phone
      )
    : [];

  const customerBookings = selectedCustomer
    ? appointments.filter(
        (a) =>
          a.customerId === selectedCustomer.id ||
          a.customerPhone === selectedCustomer.phone
      )
    : [];

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Customers & Leads CRM
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track lead progression, consent flags, conversation history, and notes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1528] px-3.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-violet-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-violet-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-x-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All ({customers.length})
          </button>
          {LEAD_STATUSES.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => setStatusFilter(st.value)}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                statusFilter === st.value
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="relative sm:max-w-xs flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] text-sm text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* CRM Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No customers found.
            </div>
          ) : (
            filtered.map((cust) => {
              const active = cust.id === selectedId;
              const statusLabel =
                LEAD_STATUSES.find((s) => s.value === cust.leadStatus)?.label ||
                cust.leadStatus;
              return (
                <button
                  key={cust.id}
                  type="button"
                  onClick={() => setSelectedId(cust.id)}
                  className={`w-full p-4 text-left transition-colors ${
                    active
                      ? 'bg-violet-50/70 dark:bg-violet-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {cust.name}
                    </span>
                    <span className="text-xs font-medium text-violet-600 dark:text-violet-400 whitespace-nowrap">
                      {statusLabel}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {cust.phone}
                    {cust.email ? ` · ${cust.email}` : ''}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-5">
          {!selectedCustomer ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Select a customer to view full CRM history and update lead status.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedCustomer.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {selectedCustomer.phone}
                    </span>
                    {selectedCustomer.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5" />
                        {selectedCustomer.email}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {selectedCustomer.consentRecorded
                        ? 'Messaging Consent Recorded'
                        : 'No Consent'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="sr-only">Lead Status</label>
                  <select
                    value={selectedCustomer.leadStatus}
                    onChange={(e) =>
                      handleStatusUpdate(
                        selectedCustomer,
                        e.target.value as LeadStatus
                      )
                    }
                    className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Staff Notes */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Customer Notes
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline disabled:opacity-50"
                  >
                    {savingNotes ? 'Saving...' : 'Save Notes'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Add employee notes or qualification details..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {/* Appointments & Conversations History */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Appointments ({customerBookings.length})
                  </h3>
                  {customerBookings.length === 0 ? (
                    <p className="text-xs text-slate-500">No bookings recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {customerBookings.map((b) => (
                        <div
                          key={b.id}
                          className="rounded-xl border border-slate-100 dark:border-slate-800 p-2.5 text-xs"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {b.serviceName}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {b.date} · {b.time} · {b.status}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Call & WhatsApp History ({customerHistory.length})
                  </h3>
                  {customerHistory.length === 0 ? (
                    <p className="text-xs text-slate-500">No calls or messages yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {customerHistory.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-xl border border-slate-100 dark:border-slate-800 p-2.5 text-xs"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white capitalize">
                            {h.channel} · {h.status.replace('_', ' ')}
                          </div>
                          <div className="text-slate-500 line-clamp-2">{h.summary}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Add Customer / Lead
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <PhoneInputWithCountry
                  required
                  value={phone}
                  onChange={setPhone}
                  defaultCountryCode={business.integrations?.countryCode || 'US'}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consentRecorded}
                  onChange={(e) => setConsentRecorded(e.target.checked)}
                  className="rounded border-slate-300 text-violet-600"
                />
                Customer opted in for WhatsApp / SMS appointment updates
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
