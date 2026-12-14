import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  XCircle,
  Bell,
  Sliders,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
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
  KnowledgeItem,
  StaffMember,
} from '../types/raynix.ts';

interface BookingsScreenProps {
  business: Business;
  appointments: Appointment[];
  knowledge: KnowledgeItem[];
  staff: StaffMember[];
}

type CalendarView = 'daily' | 'weekly' | 'monthly';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const BookingsScreen: React.FC<BookingsScreenProps> = ({
  business,
  appointments,
  knowledge,
  staff,
}) => {
  const [view, setView] = useState<CalendarView>('daily');
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [showNewModal, setShowNewModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [reschedulingAppt, setReschedulingAppt] = useState<Appointment | null>(null);
  const [newTimeInput, setNewTimeInput] = useState('10:00');
  const [newDateInput, setNewDateInput] = useState(selectedDate);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // New booking form state
  const services = knowledge.filter((k) => k.type === 'service');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceName, setServiceName] = useState(
    services[0]?.title || 'Consultation'
  );
  const [bookingTime, setBookingTime] = useState('10:00');
  const [staffName, setStaffName] = useState(staff[0]?.name || 'Any Available');
  const [notes, setNotes] = useState('');

  // Booking Rules form state
  const [slotIntervalMin, setSlotIntervalMin] = useState(
    business.bookingRules?.slotIntervalMin || 30
  );
  const [bufferMin, setBufferMin] = useState(business.bookingRules?.bufferMin || 10);
  const [defaultBookingValue, setDefaultBookingValue] = useState(
    business.bookingRules?.defaultBookingValue || 85
  );
  const [breakStart, setBreakStart] = useState(
    business.bookingRules?.breakStart || '13:00'
  );
  const [breakEnd, setBreakEnd] = useState(business.bookingRules?.breakEnd || '14:00');
  const [savingRules, setSavingRules] = useState(false);

  const shiftDate = (days: number) => {
    const dt = new Date(`${selectedDate}T12:00:00`);
    dt.setDate(dt.getDate() + days);
    setSelectedDate(dt.toISOString().slice(0, 10));
  };

  const hasTimeConflict = (
    date: string,
    time: string,
    durationMin: number,
    ignoreId?: string
  ): boolean => {
    const start = toMinutes(time);
    const end = start + durationMin + (business.bookingRules?.bufferMin || 0);

    // Check break window
    if (business.bookingRules?.breakStart && business.bookingRules?.breakEnd) {
      const bStart = toMinutes(business.bookingRules.breakStart);
      const bEnd = toMinutes(business.bookingRules.breakEnd);
      if (start < bEnd && end > bStart) return true;
    }

    return appointments.some((appt) => {
      if (appt.id === ignoreId || appt.status === 'cancelled') return false;
      if (appt.date !== date) return false;
      const aStart = toMinutes(appt.time);
      const aEnd = aStart + (appt.durationMin || 30);
      return start < aEnd && end > aStart;
    });
  };

  const availableSlots = useMemo(() => {
    const interval = business.bookingRules?.slotIntervalMin || 30;
    const slots: Array<{ time: string; occupied: boolean }> = [];
    for (let m = 9 * 60; m <= 17 * 60; m += interval) {
      const timeStr = fromMinutes(m);
      slots.push({
        time: timeStr,
        occupied: hasTimeConflict(selectedDate, timeStr, interval),
      });
    }
    return slots;
  }, [selectedDate, appointments, business.bookingRules]);

  const visibleAppointments = useMemo(() => {
    if (view === 'daily') {
      return appointments
        .filter((a) => a.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time));
    }
    if (view === 'weekly') {
      const start = new Date(`${selectedDate}T00:00:00`);
      const end = new Date(start.getTime() + 7 * 86400000);
      const startStr = start.toISOString().slice(0, 10);
      const endStr = end.toISOString().slice(0, 10);
      return appointments
        .filter((a) => a.date >= startStr && a.date <= endStr)
        .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    }
    const monthPrefix = selectedDate.slice(0, 7);
    return appointments
      .filter((a) => a.date.startsWith(monthPrefix))
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  }, [appointments, view, selectedDate]);

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    const matchedSvc = services.find((s) => s.title === serviceName);
    const durationMin = matchedSvc?.durationMin || 30;
    const servicePrice =
      matchedSvc?.price ?? business.bookingRules?.defaultBookingValue ?? 85;

    if (hasTimeConflict(selectedDate, bookingTime, durationMin)) {
      setConflictError(
        `Slot ${bookingTime} on ${selectedDate} overlaps with an existing booking or break window.`
      );
      return;
    }

    const path = `businesses/${business.id}/appointments`;
    try {
      await addDoc(collection(db, path), {
        businessId: business.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceName,
        servicePrice,
        durationMin,
        staffName,
        date: selectedDate,
        time: bookingTime,
        status: 'confirmed',
        source: 'manual',
        notes: notes.trim(),
        reminderSent: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleStatusChange = async (
    appt: Appointment,
    status: 'completed' | 'cancelled'
  ) => {
    const path = `businesses/${business.id}/appointments/${appt.id}`;
    try {
      await updateDoc(doc(db, path), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSendReminder = async (appt: Appointment) => {
    const path = `businesses/${business.id}/appointments/${appt.id}`;
    try {
      await updateDoc(doc(db, path), {
        reminderSent: true,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, `businesses/${business.id}/notifications`), {
        businessId: business.id,
        type: 'booking',
        title: `Reminder Queued · ${appt.customerName}`,
        body: `Reminder marked for ${appt.serviceName} on ${appt.date} at ${appt.time}.`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingAppt) return;
    setConflictError(null);
    if (
      hasTimeConflict(
        newDateInput,
        newTimeInput,
        reschedulingAppt.durationMin,
        reschedulingAppt.id
      )
    ) {
      setConflictError(
        `Cannot reschedule to ${newDateInput} ${newTimeInput} — conflicts with an existing slot.`
      );
      return;
    }
    const path = `businesses/${business.id}/appointments/${reschedulingAppt.id}`;
    try {
      await updateDoc(doc(db, path), {
        date: newDateInput,
        time: newTimeInput,
        status: 'rescheduled',
        updatedAt: serverTimestamp(),
      });
      setReschedulingAppt(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    const path = `businesses/${business.id}`;
    try {
      await updateDoc(doc(db, path), {
        bookingRules: {
          ...business.bookingRules,
          slotIntervalMin: Number(slotIntervalMin),
          bufferMin: Number(bufferMin),
          defaultBookingValue: Number(defaultBookingValue),
          breakStart,
          breakEnd,
        },
        updatedAt: serverTimestamp(),
      });
      setShowRulesModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Appointments & Calendar
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Double-booking protection active ·{' '}
            {business.integrations?.googleCalendarConnected
              ? 'Google Calendar synced'
              : 'Internal calendar active'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1528] px-3.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Sliders className="w-4 h-4" />
            Booking Rules
          </button>
          <button
            type="button"
            onClick={() => {
              setConflictError(null);
              setShowNewModal(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-violet-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-violet-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Booking
          </button>
        </div>
      </div>

      {/* View Switcher & Date Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-3.5">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
          {(['daily', 'weekly', 'monthly'] as CalendarView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors ${
                view === v
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftDate(-1)}
            aria-label="Previous date"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white tabular-nums"
          />
          <button
            type="button"
            onClick={() => shiftDate(1)}
            aria-label="Next date"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Available Time Slots Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Availability for {selectedDate}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {availableSlots.filter((s) => !s.occupied).length} open slots
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {availableSlots.map((slot) => (
            <button
              key={slot.time}
              type="button"
              disabled={slot.occupied}
              onClick={() => {
                setBookingTime(slot.time);
                setConflictError(null);
                setShowNewModal(true);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums border transition-colors ${
                slot.occupied
                  ? 'border-slate-100 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 line-through cursor-not-allowed'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-violet-500 hover:text-violet-600'
              }`}
            >
              {slot.time}
            </button>
          ))}
        </div>
      </section>

      {/* Appointments List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800">
        {visibleAppointments.length === 0 ? (
          <div className="p-10 text-center">
            <Calendar className="w-7 h-7 mx-auto text-slate-400" />
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              No appointments scheduled for this {view} window.
            </p>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="mt-4 min-h-[42px] rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Schedule Appointment
            </button>
          </div>
        ) : (
          visibleAppointments.map((appt) => {
            const isTerminal =
              appt.status === 'cancelled' || appt.status === 'completed';
            return (
              <div
                key={appt.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      {appt.date} · {appt.time}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{appt.durationMin} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">Source: {appt.source}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold capitalize ${
                        appt.status === 'cancelled'
                          ? 'text-red-600 dark:text-red-400'
                          : appt.status === 'completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-violet-600 dark:text-violet-400'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <div className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                    {appt.customerName} — {appt.serviceName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {appt.customerPhone || 'No phone'} · Staff: {appt.staffName || 'Unassigned'}
                    {typeof appt.servicePrice === 'number' ? ` · $${appt.servicePrice}` : ''}
                  </div>
                </div>

                {!isTerminal && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSendReminder(appt)}
                      disabled={appt.reminderSent}
                      className="inline-flex items-center gap-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {appt.reminderSent ? 'Reminded' : 'Remind'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReschedulingAppt(appt);
                        setNewDateInput(appt.date);
                        setNewTimeInput(appt.time);
                        setConflictError(null);
                      }}
                      className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(appt, 'completed')}
                      className="inline-flex items-center gap-1 min-h-[38px] rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(appt, 'cancelled')}
                      className="inline-flex items-center gap-1 min-h-[38px] rounded-lg border border-red-200 dark:border-red-900 px-3 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* New Appointment Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleCreateAppointment}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Schedule Appointment
            </h3>

            {conflictError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                {conflictError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Customer Name
                </label>
                <input
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <PhoneInputWithCountry
                  required
                  value={customerPhone}
                  onChange={setCustomerPhone}
                  defaultCountryCode={business.integrations?.countryCode || 'US'}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    required
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Time
                  </label>
                  <input
                    required
                    type="time"
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Service
                </label>
                {services.length > 0 ? (
                  <select
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.title}>
                        {s.title} {s.price ? `($${s.price})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    type="text"
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Assigned Employee
                </label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Confirm Booking
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedulingAppt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSaveReschedule}
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Reschedule · {reschedulingAppt.customerName}
            </h3>
            {conflictError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                {conflictError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  New Date
                </label>
                <input
                  required
                  type="date"
                  value={newDateInput}
                  onChange={(e) => setNewDateInput(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  New Time
                </label>
                <input
                  required
                  type="time"
                  value={newTimeInput}
                  onChange={(e) => setNewTimeInput(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReschedulingAppt(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Save Time
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Booking Rules Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSaveRules}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Appointment Rules & Breaks
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Slot Interval (min)
                </label>
                <select
                  value={slotIntervalMin}
                  onChange={(e) => setSlotIntervalMin(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Buffer Time (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={bufferMin}
                  onChange={(e) => setBufferMin(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Break Start
                </label>
                <input
                  type="time"
                  value={breakStart}
                  onChange={(e) => setBreakStart(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Break End
                </label>
                <input
                  type="time"
                  value={breakEnd}
                  onChange={(e) => setBreakEnd(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Default Booking Value ($ for Revenue Analytics)
              </label>
              <input
                type="number"
                min={0}
                value={defaultBookingValue}
                onChange={(e) => setDefaultBookingValue(Number(e.target.value))}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRules}
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                {savingRules ? 'Saving...' : 'Save Rules'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
