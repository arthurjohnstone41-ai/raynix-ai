import React, { useState } from 'react';
import { CheckCircle2, ArrowRight, ArrowLeft, Play } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { INDUSTRIES } from '../lib/demoSeed.ts';
import { PhoneInputWithCountry } from './PhoneInputWithCountry.tsx';
import type { Business } from '../types/raynix.ts';

interface OnboardingWizardProps {
  business: Business;
  onClose: () => void;
  onOpenVoiceTest: () => void;
}

const STEP_TITLES = [
  '1. Account Verified',
  '2. Business Details',
  '3. Services & Prices',
  '4. Business Hours',
  '5. AI Voice & Personality',
  '6. Frequently Asked Questions',
  '7. Connect Phone Number',
  '8. Connect WhatsApp Business',
  '9. Appointment Booking Rules',
  '10. Test AI Receptionist',
  '11. Activate Receptionist',
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  business,
  onClose,
  onOpenVoiceTest,
}) => {
  const [step, setStep] = useState<number>(
    Math.max(2, Math.min(11, business.onboardingStep || 2))
  );
  const [saving, setSaving] = useState(false);

  // Step 2: Business Info
  const [name, setName] = useState(business.name);
  const [industry, setIndustry] = useState(business.industry);
  const [phone, setPhone] = useState(business.phone);
  const [address, setAddress] = useState(business.address);

  // Step 3: Initial Service
  const [serviceTitle, setServiceTitle] = useState('');
  const [servicePrice, setServicePrice] = useState('75');
  const [serviceDuration, setServiceDuration] = useState('45');

  // Step 4: Hours
  const [hours, setHours] = useState(business.hours);

  // Step 5: Voice
  const [voiceName, setVoiceName] = useState(business.aiConfig.voiceName);
  const [tone, setTone] = useState(business.aiConfig.tone);
  const [greeting, setGreeting] = useState(business.aiConfig.greeting);

  // Step 6: FAQ
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');

  // Step 7 & 8: Phone & WhatsApp
  const [provider, setProvider] = useState(
    business.integrations?.telephonyProvider || 'twilio'
  );
  const [countryCode, setCountryCode] = useState(
    business.integrations?.countryCode || 'US'
  );
  const [inboundNumber, setInboundNumber] = useState(
    business.integrations?.phoneNumber || business.phone || ''
  );
  const [waNumber, setWaNumber] = useState(
    business.integrations?.whatsappNumber || ''
  );

  // Step 9: Booking
  const [slotInterval, setSlotInterval] = useState(
    business.bookingRules?.slotIntervalMin || 30
  );
  const [defaultValue, setDefaultValue] = useState(
    business.bookingRules?.defaultBookingValue || 85
  );

  const saveStepProgress = async (nextStep: number, completed = false) => {
    setSaving(true);
    const path = `businesses/${business.id}`;
    try {
      if (step === 3 && serviceTitle.trim()) {
        await addDoc(collection(db, `businesses/${business.id}/knowledge`), {
          businessId: business.id,
          type: 'service',
          title: serviceTitle.trim(),
          content: `${serviceTitle.trim()} service`,
          price: Number(servicePrice) || 0,
          durationMin: Number(serviceDuration) || 30,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setServiceTitle('');
      }

      if (step === 6 && faqQuestion.trim() && faqAnswer.trim()) {
        await addDoc(collection(db, `businesses/${business.id}/knowledge`), {
          businessId: business.id,
          type: 'faq',
          title: faqQuestion.trim(),
          content: faqAnswer.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFaqQuestion('');
        setFaqAnswer('');
      }

      await updateDoc(doc(db, path), {
        name: name.trim() || business.name,
        industry,
        phone: phone.trim(),
        address: address.trim(),
        hours,
        aiConfig: {
          ...business.aiConfig,
          voiceName,
          voiceGender:
            voiceName === 'Kore' || voiceName === 'Zephyr' ? 'female' : 'male',
          tone,
          greeting,
          active: completed ? true : business.aiConfig.active,
        },
        bookingRules: {
          ...business.bookingRules,
          slotIntervalMin: Number(slotInterval),
          defaultBookingValue: Number(defaultValue),
        },
        integrations: {
          ...business.integrations,
          telephonyProvider: provider,
          countryCode,
          phoneNumber: inboundNumber,
          whatsappNumber: waNumber,
        },
        onboardingStep: nextStep,
        onboardingCompleted: completed || business.onboardingCompleted,
        updatedAt: serverTimestamp(),
      });

      if (completed) {
        onClose();
      } else {
        setStep(nextStep);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const progressPct = Math.round((step / 11) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] shadow-2xl flex flex-col max-h-[92vh]">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                Setup Wizard · Step {step} of 11 ({progressPct}%)
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                {STEP_TITLES[step - 1]}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Exit
            </button>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-violet-600 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 2 && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Business Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Industry
                </label>
                <select
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Business Phone
                </label>
                <PhoneInputWithCountry
                  value={phone}
                  onChange={setPhone}
                  countryCode={countryCode}
                  onCountryCodeChange={setCountryCode}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Location / Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Add a primary service so your AI receptionist can quote accurate prices and book durations. (You can add more anytime in Settings &gt; Knowledge Base.)
              </p>
              <input
                type="text"
                value={serviceTitle}
                onChange={(e) => setServiceTitle(e.target.value)}
                placeholder="Service name (e.g. Dental Checkup & Cleaning)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  value={servicePrice}
                  onChange={(e) => setServicePrice(e.target.value)}
                  placeholder="Price ($)"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  value={serviceDuration}
                  onChange={(e) => setServiceDuration(e.target.value)}
                  placeholder="Duration (min)"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-2">
              {Object.entries(hours).map(([day, cfg]) => (
                <div
                  key={day}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <span className="font-semibold w-10 text-slate-900 dark:text-white">
                    {day}
                  </span>
                  <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={!cfg.closed}
                      onChange={(e) =>
                        setHours({
                          ...hours,
                          [day]: { ...cfg, closed: !e.target.checked },
                        })
                      }
                    />
                    Open
                  </label>
                  {!cfg.closed && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={cfg.open}
                        onChange={(e) =>
                          setHours({
                            ...hours,
                            [day]: { ...cfg, open: e.target.value },
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs"
                      />
                      <span>-</span>
                      <input
                        type="time"
                        value={cfg.close}
                        onChange={(e) =>
                          setHours({
                            ...hours,
                            [day]: { ...cfg, close: e.target.value },
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  AI Voice Persona
                </label>
                <select
                  value={voiceName}
                  onChange={(e) =>
                    setVoiceName(
                      e.target.value as 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir'
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Kore">Maya (Female · Warm)</option>
                  <option value="Zephyr">Elena (Female · Bright)</option>
                  <option value="Puck">David (Male · Friendly)</option>
                  <option value="Charon">Marcus (Male · Executive)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Personality & Tone
                </label>
                <input
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Opening Greeting
                </label>
                <textarea
                  rows={2}
                  value={greeting}
                  onChange={(e) => setGreeting(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Add a common customer question and approved answer.
              </p>
              <input
                type="text"
                value={faqQuestion}
                onChange={(e) => setFaqQuestion(e.target.value)}
                placeholder="Question (e.g. Do you accept walk-ins?)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={faqAnswer}
                onChange={(e) => setFaqAnswer(e.target.value)}
                placeholder="Approved answer..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          {step === 7 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Choose your voice telephony provider and inbound business number (requires server API credentials for live PSTN routing).
              </p>
              <select
                value={provider}
                onChange={(e) =>
                  setProvider(e.target.value as 'twilio' | 'telnyx' | 'retell' | 'vapi')
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="twilio">Twilio Programmable Voice</option>
                <option value="telnyx">Telnyx Voice API</option>
                <option value="retell">Retell AI</option>
                <option value="vapi">Vapi Voice Platform</option>
              </select>
              <PhoneInputWithCountry
                value={inboundNumber}
                onChange={setInboundNumber}
                countryCode={countryCode}
                onCountryCodeChange={setCountryCode}
              />
            </div>
          )}

          {step === 8 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Enter your WhatsApp Business number. Official Cloud API credentials are verified on the server before automated WhatsApp replies go live.
              </p>
              <PhoneInputWithCountry
                value={waNumber}
                onChange={setWaNumber}
                defaultCountryCode={countryCode}
              />
            </div>
          )}

          {step === 9 && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Booking Slot Interval (minutes)
                </label>
                <select
                  value={slotInterval}
                  onChange={(e) => setSlotInterval(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                  <option value={60}>60 min</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Default Estimated Booking Value ($)
                </label>
                <input
                  type="number"
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 10 && (
            <div className="py-4 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Try speaking or chatting with your configured AI receptionist before activating it.
              </p>
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="inline-flex items-center gap-2 min-h-[48px] rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white hover:bg-violet-700"
              >
                <Play className="w-4 h-4" />
                Launch Live AI Receptionist Test
              </button>
            </div>
          )}

          {step === 11 && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Readiness Summary
                </div>
                <div className="flex items-center justify-between">
                  <span>Business Profile & Hours</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="flex items-center justify-between">
                  <span>AI Voice ({voiceName})</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="flex items-center justify-between">
                  <span>PSTN Telephony ({provider})</span>
                  <span className="text-slate-500">
                    {business.integrations?.telephonyConnected
                      ? 'Verified'
                      : 'Requires server credentials for live PSTN'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>WhatsApp Business</span>
                  <span className="text-slate-500">
                    {business.integrations?.whatsappConnected
                      ? 'Verified'
                      : 'Requires Cloud API credentials'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step <= 2 || saving}
            onClick={() => setStep((s) => Math.max(2, s - 1))}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          {step < 11 ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveStepProgress(step + 1, false)}
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save & Continue'}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveStepProgress(11, true)}
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Activate Receptionist
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
