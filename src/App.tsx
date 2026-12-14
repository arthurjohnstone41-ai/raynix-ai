import React, { useEffect, useState } from 'react';
import {
  Home,
  MessageSquare,
  Calendar,
  Users,
  Settings,
  Bell,
  Plus,
  LogOut,
  Sparkles,
  Sun,
  Moon,
  Crown,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  signInWithGoogle,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  createBlankBusinessPayload,
  DEFAULT_PLANS,
  INDUSTRIES,
  seedDemoWorkspace,
} from './lib/demoSeed.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { DashboardScreen } from './components/DashboardScreen.tsx';
import { InboxScreen } from './components/InboxScreen.tsx';
import { BookingsScreen } from './components/BookingsScreen.tsx';
import { CustomersScreen } from './components/CustomersScreen.tsx';
import { SettingsScreen } from './components/SettingsScreen.tsx';
import { OnboardingWizard } from './components/OnboardingWizard.tsx';
import { SuperAdminDashboard } from './components/SuperAdminDashboard.tsx';
import type {
  Appointment,
  AppTab,
  Business,
  Conversation,
  Customer,
  KnowledgeItem,
  NotificationItem,
  StaffMember,
  SubscriptionPlan,
} from './types/raynix.ts';

const ADMIN_EMAIL = 'arthurjohnstone41@gmail.com';

function RaynixAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('raynix_theme');
    return saved ? saved === 'dark' : true;
  });

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [loadingBiz, setLoadingBiz] = useState(true);

  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [showVoiceTest, setShowVoiceTest] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCreateBusiness, setShowCreateBusiness] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  // New live business modal state
  const [newBizName, setNewBizName] = useState('');
  const [newBizIndustry, setNewBizIndustry] = useState(INDUSTRIES[0]);
  const [newBizPhone, setNewBizPhone] = useState('');
  const [newBizAddress, setNewBizAddress] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('raynix_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('raynix_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'Business Owner',
              photoURL: firebaseUser.photoURL || '',
              role: 'owner',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Profile sync failed:', err);
        }
      } else {
        setBusinesses([]);
        setActiveBusinessId(null);
        setLoadingBiz(false);
      }
    });
    return unsub;
  }, []);

  // Subscribe to user's businesses + subscription plans
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingBiz(true);

    const bizQuery = query(
      collection(db, 'businesses'),
      where('ownerId', '==', user.uid),
      limit(20)
    );
    const unsubBiz = onSnapshot(
      bizQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Business, 'id'>),
        }));
        setBusinesses(list);
        if (list.length > 0) {
          setActiveBusinessId((prev) =>
            prev && list.some((b) => b.id === prev) ? prev : list[0].id
          );
        } else {
          setActiveBusinessId(null);
        }
        setLoadingBiz(false);
      },
      (err) => {
        setLoadingBiz(false);
        handleFirestoreError(err, OperationType.LIST, 'businesses');
      }
    );

    const unsubPlans = onSnapshot(
      collection(db, 'subscriptionPlans'),
      (snap) => {
        if (!snap.empty) {
          setPlans(
            snap.docs.map((d) => ({
              id: d.id as SubscriptionPlan['id'],
              ...(d.data() as Omit<SubscriptionPlan, 'id'>),
            }))
          );
        }
      },
      () => {}
    );

    return () => {
      unsubBiz();
      unsubPlans();
    };
  }, [authReady, user]);

  const activeBusiness =
    businesses.find((b) => b.id === activeBusinessId) || null;

  // Subscribe to active business subcollections
  useEffect(() => {
    if (!authReady || !user || !activeBusinessId) return;

    const sub = <T,>(
      subcol: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      orderField?: string
    ) => {
      const path = `businesses/${activeBusinessId}/${subcol}`;
      const q = orderField
        ? query(collection(db, path), orderBy(orderField, 'desc'), limit(50))
        : query(collection(db, path), limit(50));
      return onSnapshot(
        q,
        (snap) => {
          setter(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Record<string, unknown>),
            })) as T[]
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, path)
      );
    };

    const u1 = sub<KnowledgeItem>('knowledge', setKnowledge);
    const u2 = sub<Customer>('customers', setCustomers, 'createdAt');
    const u3 = sub<Appointment>('appointments', setAppointments, 'date');
    const u4 = sub<Conversation>('conversations', setConversations, 'createdAt');
    const u5 = sub<StaffMember>('staff', setStaff);
    const u6 = sub<NotificationItem>('notifications', setNotifications, 'createdAt');

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, user, activeBusinessId]);

  const isAdmin =
    Boolean(user?.emailVerified) && user?.email === ADMIN_EMAIL;

  const handleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google.'
      );
    }
  };

  const handleCreateLiveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newBizName.trim()) return;
    const payload = createBlankBusinessPayload(
      user.uid,
      newBizName.trim(),
      newBizIndustry,
      newBizPhone.trim(),
      user.email || '',
      newBizAddress.trim(),
      false
    );
    try {
      const ref = await addDoc(collection(db, 'businesses'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveBusinessId(ref.id);
      setShowCreateBusiness(false);
      setNewBizName('');
      setNewBizPhone('');
      setNewBizAddress('');
      setShowWizard(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'businesses');
    }
  };

  const handleLoadDemo = async () => {
    if (!user || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const bizId = await seedDemoWorkspace(user.uid, user.email || '');
      setActiveBusinessId(bizId);
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleToggleAIActive = async () => {
    if (!activeBusiness) return;
    const path = `businesses/${activeBusiness.id}`;
    try {
      await updateDoc(doc(db, path), {
        aiConfig: {
          ...activeBusiness.aiConfig,
          active: !activeBusiness.aiConfig.active,
        },
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleMarkNotificationRead = async (n: NotificationItem) => {
    if (!activeBusiness || n.read) return;
    const path = `businesses/${activeBusiness.id}/notifications/${n.id}`;
    try {
      await updateDoc(doc(db, path), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  // Loading state
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B16]">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading Raynix AI...
        </div>
      </div>
    );
  }

  // Sign-In Screen
  if (!user) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-slate-50 dark:bg-[#070B16] p-6">
        <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/raynix_app_icon_1796838545979.jpg"
              alt="Raynix AI"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover"
            />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Raynix AI
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle theme"
              className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <main className="max-w-lg w-full mx-auto my-auto py-10">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-7 sm:p-9 shadow-sm">
            <img
              src="/src/assets/images/raynix_app_icon_1796838545979.jpg"
              alt="Raynix AI Icon"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover"
            />
            <h1 className="mt-5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Turn Every Missed Lead Into a Booked Customer.
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Your 24/7 AI voice and WhatsApp receptionist for salons, clinics, dealerships, hospitality, and local service businesses.
            </p>

            {authError && (
              <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              className="mt-6 w-full min-h-[48px] rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 transition-colors"
            >
              Sign in with Google to Launch Workspace
            </button>
          </div>
        </main>

        <footer className="text-center text-xs text-slate-500 dark:text-slate-500">
          Raynix AI · Business Receptionist Mobile SaaS
        </footer>
        <OfflineIndicator />
      </div>
    );
  }

  // First-time Workspace Selector / Empty State
  if (!loadingBiz && !activeBusiness && !showAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B16] p-5">
        <div className="max-w-lg w-full rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src="/src/assets/images/raynix_app_icon_1796838545979.jpg"
                alt="Raynix AI"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover"
              />
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  Welcome to Raynix AI
                </h1>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logOut}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Sign Out
            </button>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create your live business workspace with the 11-step setup wizard, or load an interactive demo workspace to explore voice testing, WhatsApp inbox, and bookings.
          </p>

          <form onSubmit={handleCreateLiveBusiness} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Create Live Business
            </h2>
            <input
              required
              type="text"
              value={newBizName}
              onChange={(e) => setNewBizName(e.target.value)}
              placeholder="Business name (e.g. Apex Dental Clinic)"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
            <select
              value={newBizIndustry}
              onChange={(e) => setNewBizIndustry(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="tel"
                value={newBizPhone}
                onChange={(e) => setNewBizPhone(e.target.value)}
                placeholder="Phone (+14155550100)"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newBizAddress}
                onChange={(e) => setNewBizAddress(e.target.value)}
                placeholder="City / Address"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Create Business & Launch Wizard
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={seedingDemo}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-violet-600" />
              {seedingDemo ? 'Preparing Demo...' : 'Load Demo Business (Sample Data)'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdmin(true)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
              >
                <Crown className="w-4 h-4" />
                Super Admin
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'inbox', label: 'Inbox', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'bookings', label: 'Bookings', icon: <Calendar className="w-5 h-5" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B16] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A0F1E] p-4 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2">
            <img
              src="/src/assets/images/raynix_app_icon_1796838545979.jpg"
              alt="Raynix AI"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover"
            />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Raynix AI
            </span>
          </div>

          {businesses.length > 0 && (
            <div className="space-y-1.5">
              <label className="px-2 text-[11px] font-semibold text-slate-500">
                Active Workspace
              </label>
              <select
                value={activeBusinessId || ''}
                onChange={(e) => {
                  setShowAdmin(false);
                  setActiveBusinessId(e.target.value);
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowCreateBusiness(true)}
                className="w-full min-h-[36px] rounded-xl text-xs font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30 flex items-center gap-1.5 px-2.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Business
              </button>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = !showAdmin && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowAdmin(false);
                    setActiveTab(item.id);
                  }}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
          <PWAInstallButton />
          <div className="flex items-center justify-between px-2 py-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user.displayName}</div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={logOut}
              aria-label="Sign out"
              className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Mobile/Desktop Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0A0F1E]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 lg:hidden">
            <img
              src="/src/assets/images/raynix_app_icon_1796838545979.jpg"
              alt="Raynix AI"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeBusiness?.name || 'Raynix AI'}
            </span>
          </div>

          <div className="hidden lg:block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {showAdmin
              ? 'Platform Administration'
              : navItems.find((n) => n.id === activeTab)?.label}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label="Notifications"
              className="relative min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-600 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadNotifs}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle theme"
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Notifications Drawer */}
        {showNotifications && (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] px-4 py-3">
            <div className="max-w-5xl mx-auto space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>Alerts & Escalations</span>
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  className="text-violet-600 dark:text-violet-400"
                >
                  Close
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">No notifications yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkNotificationRead(n)}
                      className={`w-full text-left rounded-xl p-2.5 text-xs border ${
                        n.read
                          ? 'border-slate-100 dark:border-slate-800 text-slate-500'
                          : 'border-violet-200 dark:border-violet-800 bg-violet-50/60 dark:bg-violet-950/30 text-slate-900 dark:text-white'
                      }`}
                    >
                      <div className="font-semibold">{n.title}</div>
                      <div className="mt-0.5 text-slate-600 dark:text-slate-400">
                        {n.body}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 pb-24 lg:pb-8">
          {showAdmin && isAdmin ? (
            <SuperAdminDashboard
              plans={plans}
              onBack={() => setShowAdmin(false)}
            />
          ) : loadingBiz || !activeBusiness ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading workspace...
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <DashboardScreen
                  business={activeBusiness}
                  conversations={conversations}
                  appointments={appointments}
                  customers={customers}
                  knowledge={knowledge}
                  onNavigate={(tab) => setActiveTab(tab)}
                  onOpenVoiceTest={() => {
                    setActiveTab('inbox');
                    setShowVoiceTest(true);
                  }}
                  onToggleAIActive={handleToggleAIActive}
                  onOpenWizard={() => setShowWizard(true)}
                />
              )}
              {activeTab === 'inbox' && (
                <InboxScreen
                  business={activeBusiness}
                  conversations={conversations}
                  knowledge={knowledge}
                  appointments={appointments}
                  staff={staff}
                  initialTestModalOpen={showVoiceTest}
                  onCloseTestModal={() => setShowVoiceTest(false)}
                />
              )}
              {activeTab === 'bookings' && (
                <BookingsScreen
                  business={activeBusiness}
                  appointments={appointments}
                  knowledge={knowledge}
                  staff={staff}
                />
              )}
              {activeTab === 'customers' && (
                <CustomersScreen
                  business={activeBusiness}
                  customers={customers}
                  conversations={conversations}
                  appointments={appointments}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsScreen
                  business={activeBusiness}
                  knowledge={knowledge}
                  staff={staff}
                  customers={customers}
                  appointments={appointments}
                  conversations={conversations}
                  plans={plans}
                  isAdmin={isAdmin}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode(!darkMode)}
                  onOpenAdmin={() => setShowAdmin(true)}
                  onOpenWizard={() => setShowWizard(true)}
                  onOpenVoiceTest={() => {
                    setActiveTab('inbox');
                    setShowVoiceTest(true);
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Fixed 5-Tab Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0A0F1E]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe">
          {navItems.map((item) => {
            const active = !showAdmin && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setShowAdmin(false);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active
                    ? 'text-violet-600 dark:text-violet-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-medium mt-0.5 tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Onboarding Wizard Modal */}
      {showWizard && activeBusiness && (
        <OnboardingWizard
          business={activeBusiness}
          onClose={() => setShowWizard(false)}
          onOpenVoiceTest={() => {
            setShowWizard(false);
            setActiveTab('inbox');
            setShowVoiceTest(true);
          }}
        />
      )}

      {/* Create New Business Modal */}
      {showCreateBusiness && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleCreateLiveBusiness}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Add New Business Workspace
            </h3>
            <div className="space-y-3">
              <input
                required
                type="text"
                value={newBizName}
                onChange={(e) => setNewBizName(e.target.value)}
                placeholder="Business name"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={newBizIndustry}
                onChange={(e) => setNewBizIndustry(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
              <input
                type="tel"
                value={newBizPhone}
                onChange={(e) => setNewBizPhone(e.target.value)}
                placeholder="Business phone"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newBizAddress}
                onChange={(e) => setNewBizAddress(e.target.value)}
                placeholder="Address"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateBusiness(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Create & Setup
              </button>
            </div>
          </form>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RaynixAppContent />
    </ErrorBoundary>
  );
}
