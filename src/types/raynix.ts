export type LeadStatus =
  | 'new_lead'
  | 'contacted'
  | 'interested'
  | 'appointment_booked'
  | 'converted'
  | 'lost';

export type PlanId = 'starter' | 'business' | 'professional';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'owner' | 'employee';
  activeBusinessId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessHoursDay {
  open: string;
  close: string;
  closed: boolean;
}

export interface BusinessAIConfig {
  active: boolean;
  voiceGender: 'female' | 'male';
  voiceName: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  language: string;
  speed: number;
  tone: string;
  greeting: string;
  instructions: string;
  handoffRules: string;
  recordingConsentNotice: string;
  callRetentionDays: number;
  medicalSafeMode: boolean;
}

export interface BusinessBookingRules {
  slotIntervalMin: number;
  bufferMin: number;
  defaultBookingValue: number;
  workingDays: string[];
  breakStart: string;
  breakEnd: string;
}

export interface BusinessIntegrations {
  telephonyProvider: 'twilio' | 'telnyx' | 'retell' | 'vapi';
  phoneNumber: string;
  countryCode: string;
  telephonyConnected: boolean;
  whatsappNumber: string;
  whatsappConnected: boolean;
  googleCalendarConnected: boolean;
  stripeStatus: 'trial' | 'active' | 'cancelled';
}

export interface BusinessUsage {
  callMinutesUsed: number;
  callMinutesLimit: number;
  aiInteractionsUsed: number;
  aiInteractionsLimit: number;
  whatsappMessagesUsed: number;
  whatsappMessagesLimit: number;
}

export interface BusinessNotificationsConfig {
  appointmentReminders: boolean;
  missedCallAlerts: boolean;
  newLeadAlerts: boolean;
  unansweredEnquiryAlerts: boolean;
  bookingConfirmations: boolean;
  customerFollowups: boolean;
  cancelledAppointmentAlerts: boolean;
  pushEnabled: boolean;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  industry: string;
  phone: string;
  email: string;
  address: string;
  description: string;
  isDemo: boolean;
  suspended: boolean;
  onboardingStep: number;
  onboardingCompleted: boolean;
  planId: PlanId;
  aiConfig: BusinessAIConfig;
  bookingRules: BusinessBookingRules;
  integrations: BusinessIntegrations;
  usage: BusinessUsage;
  notificationsConfig: BusinessNotificationsConfig;
  hours: Record<string, BusinessHoursDay>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type KnowledgeItemType =
  | 'service'
  | 'faq'
  | 'policy'
  | 'product'
  | 'document'
  | 'instruction';

export interface KnowledgeItem {
  id: string;
  businessId: string;
  type: KnowledgeItemType;
  title: string;
  content: string;
  category?: string;
  price?: number;
  durationMin?: number;
  fileName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  leadStatus: LeadStatus;
  notes?: string;
  source?: 'phone' | 'whatsapp' | 'manual';
  consentRecorded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Appointment {
  id: string;
  businessId: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  serviceName: string;
  servicePrice?: number;
  durationMin: number;
  staffName?: string;
  date: string;
  time: string;
  status: 'confirmed' | 'rescheduled' | 'cancelled' | 'completed';
  source: 'phone' | 'whatsapp' | 'manual';
  notes?: string;
  reminderSent?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Conversation {
  id: string;
  businessId: string;
  channel: 'voice' | 'whatsapp';
  customerId?: string;
  customerName: string;
  customerPhone: string;
  status: 'ai_active' | 'human_handoff' | 'resolved' | 'missed' | 'callback_requested';
  summary: string;
  escalationReason?: string;
  assignedStaffName?: string;
  durationSec?: number;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  sender: 'customer' | 'ai' | 'human';
  senderName: string;
  text: string;
  createdAt?: unknown;
}

export interface StaffMember {
  id: string;
  businessId: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  role?: string;
  available: boolean;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  businessId: string;
  type: 'booking' | 'missed_call' | 'new_lead' | 'escalation' | 'cancellation';
  title: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  priceMonthly: number;
  callMinutesLimit: number;
  aiInteractionsLimit: number;
  whatsappMessagesLimit: number;
  maxEmployees: number;
  features: string[];
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  businessId: string;
  ownerId: string;
  businessName: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppTab = 'home' | 'inbox' | 'bookings' | 'customers' | 'settings';
