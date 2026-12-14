import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type { Business, SubscriptionPlan } from '../types/raynix.ts';

export const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    priceMonthly: 39,
    callMinutesLimit: 250,
    aiInteractionsLimit: 1000,
    whatsappMessagesLimit: 500,
    maxEmployees: 2,
    features: [
      '1 business workspace',
      'AI voice receptionist (250 mins/mo)',
      'WhatsApp AI assistant (500 msgs/mo)',
      'Appointment booking & CRM',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    priceMonthly: 79,
    callMinutesLimit: 1000,
    aiInteractionsLimit: 5000,
    whatsappMessagesLimit: 2500,
    maxEmployees: 8,
    features: [
      'Everything in Starter',
      '1,000 voice minutes & 2,500 WhatsApp msgs',
      'Automated follow-ups & reminders',
      'Google Calendar sync & employee routing',
    ],
  },
  {
    id: 'professional',
    name: 'Professional',
    priceMonthly: 149,
    callMinutesLimit: 3000,
    aiInteractionsLimit: 15000,
    whatsappMessagesLimit: 10000,
    maxEmployees: 25,
    features: [
      'Everything in Business',
      'Multi-department call routing',
      '3,000 voice minutes & 10,000 WhatsApp msgs',
      'Priority support & advanced reporting',
    ],
  },
];

export const INDUSTRIES = [
  'Beauty Salon & Barbershop',
  'Medical & Dental Practice',
  'Car Dealership & Auto Service',
  'Real Estate Agency',
  'Hotel & Guesthouse',
  'Restaurant & Hospitality',
  'Cleaning Company',
  'Repair & Maintenance',
  'Other Service Business',
];

export function createBlankBusinessPayload(
  ownerId: string,
  name: string,
  industry: string,
  phone: string,
  email: string,
  address: string,
  isDemo = false
): Omit<Business, 'id'> {
  const isMedical = /medical|dental|clinic|health/i.test(industry);
  return {
    ownerId,
    name,
    industry,
    phone,
    email,
    address,
    description: `${name} — ${industry}.`,
    isDemo,
    suspended: false,
    onboardingStep: isDemo ? 11 : 2,
    onboardingCompleted: isDemo,
    planId: 'business',
    aiConfig: {
      active: false,
      voiceGender: 'female',
      voiceName: 'Kore',
      language: 'English (US)',
      speed: 1.0,
      tone: 'Warm, attentive, and efficient',
      greeting: `Thank you for calling ${name}. I'm your virtual assistant. How can I help you today?`,
      instructions:
        'Greet callers politely, answer questions strictly from the Knowledge Base, capture name and phone number, and book open time slots.',
      handoffRules:
        'Transfer or escalate immediately if the customer asks for a manager, reports an urgent issue, or asks a question not covered in the Knowledge Base.',
      recordingConsentNotice:
        'This call may be recorded to ensure accurate booking and service quality.',
      callRetentionDays: 30,
      medicalSafeMode: isMedical,
    },
    bookingRules: {
      slotIntervalMin: 30,
      bufferMin: 10,
      defaultBookingValue: 85,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      breakStart: '13:00',
      breakEnd: '14:00',
    },
    integrations: {
      telephonyProvider: 'twilio',
      phoneNumber: '',
      countryCode: 'US',
      telephonyConnected: false,
      whatsappNumber: '',
      whatsappConnected: false,
      googleCalendarConnected: false,
      stripeStatus: 'trial',
    },
    usage: {
      callMinutesUsed: isDemo ? 342 : 0,
      callMinutesLimit: 1000,
      aiInteractionsUsed: isDemo ? 814 : 0,
      aiInteractionsLimit: 5000,
      whatsappMessagesUsed: isDemo ? 492 : 0,
      whatsappMessagesLimit: 2500,
    },
    notificationsConfig: {
      appointmentReminders: true,
      missedCallAlerts: true,
      newLeadAlerts: true,
      unansweredEnquiryAlerts: true,
      bookingConfirmations: true,
      customerFollowups: true,
      cancelledAppointmentAlerts: true,
      pushEnabled: true,
    },
    hours: {
      Mon: { open: '09:00', close: '18:00', closed: false },
      Tue: { open: '09:00', close: '18:00', closed: false },
      Wed: { open: '09:00', close: '18:00', closed: false },
      Thu: { open: '09:00', close: '19:00', closed: false },
      Fri: { open: '09:00', close: '19:00', closed: false },
      Sat: { open: '10:00', close: '16:00', closed: false },
      Sun: { open: '10:00', close: '16:00', closed: true },
    },
  };
}

export async function seedDemoWorkspace(ownerId: string, ownerEmail: string): Promise<string> {
  const businessRef = doc(collection(db, 'businesses'));
  const businessId = businessRef.id;
  const batch = writeBatch(db);

  const bizData = createBlankBusinessPayload(
    ownerId,
    'Lumiere Studio & Spa (Demo)',
    'Beauty Salon & Barbershop',
    '+14155550148',
    ownerEmail,
    '742 Market Street, Suite 4B, San Francisco, CA',
    true
  );
  bizData.description =
    'Full-service hair studio, scalp spa, and precision grooming lounge offering same-week appointments and bridal packages.';

  batch.set(businessRef, {
    ...bizData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Knowledge Base items (Services, FAQs, Policies)
  const kbItems = [
    {
      type: 'service',
      title: 'Signature Haircut & Blowout',
      content: 'Precision consultation, wash, scalp massage, cut, and styled finish.',
      category: 'Hair',
      price: 85,
      durationMin: 60,
    },
    {
      type: 'service',
      title: 'Balayage Color & Gloss',
      content: 'Custom hand-painted highlights with bond-building treatment and toner.',
      category: 'Color',
      price: 210,
      durationMin: 150,
    },
    {
      type: 'service',
      title: 'Express Beard Sculpt & Hot Towel',
      content: 'Clipper/razor line-up, essential oil hot towel, and conditioning balm.',
      category: 'Grooming',
      price: 45,
      durationMin: 30,
    },
    {
      type: 'faq',
      title: 'Parking & Arrival',
      content: 'Validated 2-hour garage parking is available across the street at 755 Market Garage. Please arrive 10 minutes early.',
      category: 'General',
    },
    {
      type: 'policy',
      title: '24-Hour Cancellation Policy',
      content: 'Appointments may be rescheduled or cancelled free of charge up to 24 hours in advance. Late cancellations incur a 50% service fee.',
      category: 'Booking Policy',
    },
  ];

  for (const item of kbItems) {
    const ref = doc(collection(db, 'businesses', businessId, 'knowledge'));
    batch.set(ref, {
      businessId,
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Staff members
  const staffList = [
    { name: 'Elena Vance', email: 'elena@lumieredemo.example', department: 'Styling', role: 'Lead Stylist', available: true },
    { name: 'Marcus Cole', email: 'marcus@lumieredemo.example', department: 'Front Desk', role: 'Shift Manager', available: true },
  ];
  for (const s of staffList) {
    const ref = doc(collection(db, 'businesses', businessId, 'staff'));
    batch.set(ref, {
      businessId,
      ...s,
      createdAt: serverTimestamp(),
    });
  }

  // Demo Customers
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const customers = [
    {
      name: 'Clara Henderson',
      phone: '+14155550191',
      email: 'clara.h@example.com',
      leadStatus: 'appointment_booked',
      source: 'phone',
      notes: 'Booked Balayage Color & Gloss via AI phone call.',
      consentRecorded: true,
    },
    {
      name: 'Devon Brooks',
      phone: '+14155550234',
      email: 'devon.b@example.com',
      leadStatus: 'interested',
      source: 'whatsapp',
      notes: 'Asked about weekend availability for Beard Sculpt.',
      consentRecorded: true,
    },
    {
      name: 'Nadia Patel',
      phone: '+14155550377',
      email: 'nadia.p@example.com',
      leadStatus: 'new_lead',
      source: 'whatsapp',
      notes: 'Requested bridal group quote — flagged for manager follow-up.',
      consentRecorded: true,
    },
  ];

  const customerIds: string[] = [];
  for (const c of customers) {
    const ref = doc(collection(db, 'businesses', businessId, 'customers'));
    customerIds.push(ref.id);
    batch.set(ref, {
      businessId,
      ...c,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Demo Appointments
  const appts = [
    {
      customerId: customerIds[0],
      customerName: 'Clara Henderson',
      customerPhone: '+14155550191',
      serviceName: 'Balayage Color & Gloss',
      servicePrice: 210,
      durationMin: 150,
      staffName: 'Elena Vance',
      date: today,
      time: '11:00',
      status: 'confirmed',
      source: 'phone',
      notes: 'Booked automatically by AI voice receptionist.',
      reminderSent: true,
    },
    {
      customerId: customerIds[1],
      customerName: 'Devon Brooks',
      customerPhone: '+14155550234',
      serviceName: 'Express Beard Sculpt & Hot Towel',
      servicePrice: 45,
      durationMin: 30,
      staffName: 'Marcus Cole',
      date: tomorrow,
      time: '15:30',
      status: 'confirmed',
      source: 'whatsapp',
      notes: 'Confirmed over WhatsApp AI chat.',
      reminderSent: false,
    },
  ];

  for (const a of appts) {
    const ref = doc(collection(db, 'businesses', businessId, 'appointments'));
    batch.set(ref, {
      businessId,
      ...a,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Demo Conversations + Messages
  const conv1Ref = doc(collection(db, 'businesses', businessId, 'conversations'));
  batch.set(conv1Ref, {
    businessId,
    channel: 'voice',
    customerId: customerIds[0],
    customerName: 'Clara Henderson',
    customerPhone: '+14155550191',
    status: 'resolved',
    summary: 'Booked Balayage Color & Gloss ($210) for today at 11:00 AM.',
    durationSec: 118,
    isDemo: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const conv1Msgs = [
    { sender: 'ai', senderName: 'Raynix AI', text: 'Thank you for calling Lumiere Studio & Spa. I am your virtual assistant. How can I help you today?' },
    { sender: 'customer', senderName: 'Clara Henderson', text: 'Hi, how much is a Balayage and do you have anything open today around 11?' },
    { sender: 'ai', senderName: 'Raynix AI', text: 'Our Balayage Color & Gloss is $210 and takes 150 minutes. We do have an opening today at 11:00 AM with Elena Vance. Would you like me to reserve that for you?' },
    { sender: 'customer', senderName: 'Clara Henderson', text: 'Yes please, Clara Henderson.' },
    { sender: 'ai', senderName: 'Raynix AI', text: 'You are confirmed for today at 11:00 AM with Elena Vance. We look forward to seeing you!' },
  ];
  for (const m of conv1Msgs) {
    const mRef = doc(collection(db, 'businesses', businessId, 'conversations', conv1Ref.id, 'messages'));
    batch.set(mRef, {
      conversationId: conv1Ref.id,
      ...m,
      createdAt: serverTimestamp(),
    });
  }

  const conv2Ref = doc(collection(db, 'businesses', businessId, 'conversations'));
  batch.set(conv2Ref, {
    businessId,
    channel: 'whatsapp',
    customerId: customerIds[2],
    customerName: 'Nadia Patel',
    customerPhone: '+14155550377',
    status: 'human_handoff',
    summary: 'Requested custom bridal party quote for 6 guests — escalated to manager.',
    escalationReason: 'Custom group pricing not in Knowledge Base',
    assignedStaffName: 'Marcus Cole',
    isDemo: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const conv2Msgs = [
    { sender: 'customer', senderName: 'Nadia Patel', text: 'Hello! Do you offer a group discount for a bridal party of 6 next month?' },
    { sender: 'ai', senderName: 'Raynix AI', text: 'Congratulations on the upcoming celebration! Custom bridal party pricing is handled directly by our manager so we can tailor a package for your group. I have flagged Marcus Cole to message you here shortly.' },
  ];
  for (const m of conv2Msgs) {
    const mRef = doc(collection(db, 'businesses', businessId, 'conversations', conv2Ref.id, 'messages'));
    batch.set(mRef, {
      conversationId: conv2Ref.id,
      ...m,
      createdAt: serverTimestamp(),
    });
  }

  // Demo Notification
  const notifRef = doc(collection(db, 'businesses', businessId, 'notifications'));
  batch.set(notifRef, {
    businessId,
    type: 'escalation',
    title: 'Human Handoff Requested · Nadia Patel',
    body: 'Bridal party group quote requires manager confirmation on WhatsApp.',
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return businessId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}`);
  }
}
