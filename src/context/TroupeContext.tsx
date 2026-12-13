import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import {
  deleteTripFromSupabase,
  fetchTripByIdFromSupabase,
  fetchTripByInviteCodeFromSupabase,
  fetchTripsFromSupabase,
  supabase,
  upsertTripToSupabase,
} from '../lib/supabase';
import { INITIAL_TRIPS } from '../data/seedData';
import { computeDaysLeft, formatDateRange, generateTripDays } from '../lib/dateUtils';
import type {
  DiscussionComment,
  ExpenseItem,
  ItineraryStop,
  Member,
  PaymentItem,
  PersonalExpenseItem,
  ReminderItem,
  ResponsibilityTask,
  Role,
  SettlementItem,
  Suggestion,
  Trip,
} from '../types/troupe';

const STORAGE_KEY = 'troupe_state_v1';
const AUTH_EMAIL_KEY = 'troupe_user_email';
const ACTIVE_TRIP_KEY = 'troupe_active_trip_id';
const AUTH_EMOJI_KEY = 'troupe_user_emoji';
const AUTH_AVATAR_KEY = 'troupe_user_avatar';

export function reconcileTripMembers(trip: Trip): Trip {
  const existingEmails = new Set(
    trip.members.map((m) => m.email?.trim().toLowerCase()).filter(Boolean)
  );
  const missingEmails = (trip.memberEmails ?? [])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e && !existingEmails.has(e));

  if (missingEmails.length === 0) return trip;

  const extraMembers: Member[] = missingEmails.map((email) => {
    const localPart = email.split('@')[0] || email;
    const displayName =
      localPart.charAt(0).toUpperCase() + localPart.slice(1).replace(/[._-]+/g, ' ');
    const initials =
      displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'TR';
    const isOwner = trip.ownerEmail?.trim().toLowerCase() === email;
    return {
      id: `member-${email}`,
      userId: email,
      name: displayName,
      email,
      role: isOwner ? 'admin' : 'member',
      emoji: isOwner ? '🦊' : '🧳',
      initials,
      joinedAt: 'Joined',
      paymentStatus: isOwner ? 'paid' : 'pending',
      paymentNote: isOwner ? 'Trip host' : 'Joined via invite code',
      amountPaid: 0,
      amountDue: 0,
      totalShare: 0,
      expenseBalance: 0,
    };
  });

  return {
    ...trip,
    members: [...trip.members, ...extraMembers],
  };
}

export function reconcileSettlementsWithExpenses(
  settlements: SettlementItem[],
  expenses: ExpenseItem[]
): SettlementItem[] {
  const expenseIds = new Set(expenses.map((e) => e.id));
  return settlements
    .map((s): SettlementItem | null => {
      const hasPairExpense = expenses.some(
        (e) => e.paidById === s.toMemberId && e.splitMemberIds.includes(s.fromMemberId)
      );

      if (s.expenseHistory && s.expenseHistory.length > 0) {
        const remainingHistory = s.expenseHistory.filter(
          (entry) => !entry.id.startsWith('exp-') || expenseIds.has(entry.id)
        );
        const removedAmount = s.expenseHistory
          .filter((entry) => entry.id.startsWith('exp-') && !expenseIds.has(entry.id))
          .reduce((sum, entry) => sum + entry.amount, 0);

        const hasLiveExpEntry = remainingHistory.some((e) => expenseIds.has(e.id));
        if (!hasLiveExpEntry && !hasPairExpense) {
          return null;
        }
        if (removedAmount === 0) return s;

        const nextTotal = Math.max(0, Number((s.totalAmount - removedAmount).toFixed(2)));
        if (remainingHistory.length === 0 || nextTotal <= 0) {
          return null;
        }

        const nextPaid = Math.min(s.paidAmount, nextTotal);
        const nextStatus: SettlementItem['status'] =
          nextPaid >= nextTotal
            ? 'paid'
            : nextPaid > 0
              ? 'in_progress'
              : 'pending';

        return {
          ...s,
          totalAmount: nextTotal,
          paidAmount: nextPaid,
          status: nextStatus,
          expenseHistory: remainingHistory,
          reason:
            remainingHistory.length === 1
              ? remainingHistory[0].title
              : `${remainingHistory.length} shared expenses`,
        };
      }

      return hasPairExpense ? s : null;
    })
    .filter((s): s is SettlementItem => s !== null);
}
const AUTH_NAME_KEY = 'troupe_user_name';

const EMPTY_TRIP_FALLBACK: Trip = {
  id: 'no-trip',
  title: 'No trip selected',
  destination: '',
  dateRange: '',
  startDate: '2026-01-01',
  endDate: '2026-01-01',
  daysLeft: 0,
  status: 'planning',
  coverImageUrl: '',
  inviteCode: '',
  hostId: 'self',
  hostName: 'You',
  totalExpected: 0,
  members: [
    {
      id: 'self',
      userId: 'self',
      name: 'Traveler',
      email: '',
      role: 'admin',
      emoji: '🧭',
      initials: 'TR',
      joinedAt: 'Just now',
      paymentStatus: 'paid',
      paymentNote: '',
      amountPaid: 0,
      amountDue: 0,
      totalShare: 0,
      expenseBalance: 0,
    },
  ],
  itinerary: [],
  suggestions: [],
  polls: [],
  payments: [],
  expenses: [],
  personalExpenses: [],
  settlements: [],
  responsibilities: [],
  reminders: [],
  comments: [],
};

interface TroupeContextValue {
  trips: Trip[];
  activeTrip: Trip;
  activeTripId: string;
  setActiveTripId: (id: string) => void;
  currentRole: Role;
  currentMember: Member;
  toggleRole: () => void;
  setRole: (role: Role) => void;
  isAuthenticated: boolean;
  currentUserEmail: string | null;
  currentUserName: string | null;
  authUser: User | null;
  firebaseReady: boolean;
  signInDemo: (contact: string, displayName?: string) => void;
  signOut: () => Promise<void>;
  joinTripByCode: (inviteCode: string) => Promise<Trip | null>;
  toast: string | null;
  showToast: (msg: string) => void;

  // Trip actions
  createTrip: (input: {
    title: string;
    destination: string;
    startDate: string;
    endDate: string;
    totalExpected: number;
  }) => Trip;
  updateTripDetails: (
    tripId: string,
    updates: Partial<Pick<Trip, 'title' | 'destination' | 'dateRange' | 'startDate' | 'endDate' | 'status'>>
  ) => void;
  deleteTrip: (tripId: string) => void;

  // Itinerary & Suggestions
  addItineraryStop: (stop: Omit<ItineraryStop, 'id' | 'order'>) => void;
  updateItineraryStop: (stopId: string, updates: Partial<Omit<ItineraryStop, 'id'>>) => void;
  reorderItineraryStops: (dayKey: string, orderedStopIds: string[]) => void;
  deleteItineraryStop: (stopId: string) => void;
  addSuggestion: (input: {
    title: string;
    description: string;
    linkUrl: string;
    dayLabel: string;
    category: Suggestion['category'];
  }) => void;
  addPoll: (input: { question: string; description?: string; options?: string[] }) => void;
  togglePollVote: (pollId: string) => void;
  votePollOption: (pollId: string, optionId: string) => void;
  togglePollDownvote: (pollId: string) => void;
  togglePollStatus: (pollId: string) => void;
  deletePoll: (pollId: string) => void;
  toggleVote: (suggestionId: string) => void;
  toggleDownvote: (suggestionId: string) => void;
  approveSuggestion: (suggestionId: string) => void;
  declineSuggestion: (suggestionId: string) => void;
  deleteSuggestion: (suggestionId: string) => void;

  // Payments
  markPaymentSubmitted: (paymentId: string, receiptName?: string) => void;
  confirmPayment: (paymentId: string) => void;
  rejectPayment: (paymentId: string) => void;
  deletePayment: (paymentId: string) => void;

  // Expenses
  addExpense: (input: {
    title: string;
    amount: number;
    paidById: string;
    splitMemberIds: string[];
    splitAmounts?: Record<string, number>;
    category: ExpenseItem['category'];
    dateLabel: string;
    itineraryStopId?: string;
    itineraryStopTitle?: string;
    notes?: string;
  }) => void;
  updateExpense: (
    expenseId: string,
    input: {
      title: string;
      amount: number;
      paidById: string;
      splitMemberIds: string[];
      splitAmounts?: Record<string, number>;
      category: ExpenseItem['category'];
      dateLabel: string;
      status?: ExpenseItem['status'];
      itineraryStopId?: string;
      itineraryStopTitle?: string;
      notes?: string;
    }
  ) => void;
  deleteExpense: (expenseId: string) => void;
  addPersonalExpense: (input: Omit<PersonalExpenseItem, 'id' | 'memberId'>) => void;
  updatePersonalExpense: (
    id: string,
    input: Omit<PersonalExpenseItem, 'id' | 'memberId'>
  ) => void;
  deletePersonalExpense: (id: string) => void;
  settleMyExpenses: () => void;
  paySettlementInstallment: (
    settlementId: string,
    amount: number,
    planCount?: number,
    proof?: { proofName: string; proofDataUrl?: string }
  ) => void;
  reopenSettlement: (settlementId: string) => void;
  deleteSettlement: (settlementId: string) => void;

  // Members & Profile
  promoteMember: (memberId: string) => void;
  removeMember: (memberId: string) => void;
  inviteMember: (name: string, email: string) => void;
  updateCurrentProfile: (updates: {
    name?: string;
    email?: string;
    emoji?: string;
    avatarUrl?: string | null;
  }) => void;

  // Responsibilities & Reminders
  addTask: (input: Omit<ResponsibilityTask, 'id'>) => void;
  updateTask: (
    taskId: string,
    updates: Partial<
      Pick<
        ResponsibilityTask,
        'title' | 'description' | 'assigneeId' | 'assigneeName' | 'assigneeAvatar' | 'dueDate' | 'category'
      >
    >
  ) => void;
  addTaskComment: (taskId: string, text: string) => void;
  cycleTaskStatus: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addReminder: (input: Omit<ReminderItem, 'id' | 'isRead'>) => void;
  toggleReminderRead: (reminderId: string) => void;
  deleteReminder: (reminderId: string) => void;
  clearReminders: () => void;
  clearAnnouncement: () => void;
  toggleAnnouncementReaction: (emoji: string, announcementId?: string) => void;
  addAnnouncementComment: (text: string, announcementId?: string) => void;
  addDiscussionComment: (text: string, suggestionId?: string) => void;
  deleteDiscussionComment: (commentId: string) => void;
}

const TroupeContext = createContext<TroupeContextValue | null>(null);

export const TroupeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [trips, setTrips] = useState<Trip[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Trip[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((t) => {
            const seed = INITIAL_TRIPS.find((s) => s.id === t.id);
            const members = t.members.map((m) => {
              const seedMember = seed?.members.find((sm) => sm.id === m.id);
              const isOldStockUrl =
                typeof m.avatarUrl === 'string' &&
                m.avatarUrl.startsWith('https://lh3.googleusercontent.com/aida/');
              return {
                ...m,
                emoji: m.emoji ?? seedMember?.emoji,
                avatarUrl: isOldStockUrl ? undefined : m.avatarUrl,
              };
            });
            const hasStaleSeedDates =
              Boolean(seed) &&
              ((t.id === 'amalfi-2026' && t.startDate === '2026-06-14') ||
                (t.id === 'kyoto-autumn-2026' && t.startDate === '2026-11-08'));
            const hasOldDay3Only =
              t.id === 'amalfi-2026' &&
              t.itinerary.some((s) => s.id === 'stop-6') &&
              !t.itinerary.some((s) => s.id === 'stop-day3-1');
            const seedDay3Stops =
              hasOldDay3Only && seed
                ? seed.itinerary.filter((s) => s.dayKey === 'day3')
                : [];
            const baseItinerary = hasOldDay3Only
              ? [...t.itinerary.filter((s) => s.id !== 'stop-6'), ...seedDay3Stops]
              : t.itinerary;
            const seedFlight =
              t.id === 'amalfi-2026' &&
              !baseItinerary.some((s) => s.id === 'stop-flight-1') &&
              seed
                ? seed.itinerary.find((s) => s.id === 'stop-flight-1')
                : undefined;
            const seedStayOut =
              t.id === 'amalfi-2026' &&
              !baseItinerary.some((s) => s.id === 'stop-stay-out-1') &&
              seed
                ? seed.itinerary.find((s) => s.id === 'stop-stay-out-1')
                : undefined;
            const seedStayIn =
              t.id === 'amalfi-2026' && seed
                ? seed.itinerary.find((s) => s.id === 'stop-2')
                : undefined;
            const withStayLink = baseItinerary.map((s) => {
              if (s.id === 'stop-2' && s.hotelName === 'Villa Solare' && seedStayIn) {
                return seedStayIn;
              }
              if (s.id === 'stop-stay-out-1' && s.hotelName === 'Villa Solare' && seedStayOut) {
                return seedStayOut;
              }
              if (s.id === 'stop-2' && !s.stayId && seedStayIn) {
                return seedStayIn;
              }
              return s;
            });
            const nextItinerary = [
              ...(seedFlight ? [seedFlight] : []),
              ...withStayLink,
              ...(seedStayOut ? [seedStayOut] : []),
            ];
            return {
              ...t,
              ...(hasStaleSeedDates && seed
                ? {
                    startDate: seed.startDate,
                    endDate: seed.endDate,
                    dateRange: seed.dateRange,
                    daysLeft: seed.daysLeft,
                  }
                : {}),
              itinerary: nextItinerary,
              members,
              personalExpenses: Array.isArray(t.personalExpenses)
                ? t.personalExpenses
                : (seed?.personalExpenses ?? []),
              settlements: reconcileSettlementsWithExpenses(
                Array.isArray(t.settlements)
                  ? t.settlements
                  : (seed?.settlements ?? []),
                Array.isArray(t.expenses) ? t.expenses : (seed?.expenses ?? [])
              ),
              comments: Array.isArray(t.comments)
                ? t.comments
                : (seed?.comments ?? []),
            };
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_TRIPS;
  });

  const [activeTripId, setActiveTripIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_TRIP_KEY) || trips[0]?.id || 'amalfi-2026';
    } catch {
      return trips[0]?.id ?? 'amalfi-2026';
    }
  });
  const setActiveTripId = (id: string) => {
    setActiveTripIdState(id);
    try {
      localStorage.setItem(ACTIVE_TRIP_KEY, id);
    } catch {
      // ignore
    }
  };
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AUTH_EMAIL_KEY);
    } catch {
      return null;
    }
  });
  const [currentUserName, setCurrentUserName] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AUTH_NAME_KEY);
    } catch {
      return null;
    }
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(AUTH_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
    } catch {
      // ignore quota errors
    }
  }, [trips]);

  const tripWriteQueueRef = React.useRef<Record<string, Promise<void>>>({});
  const activeWriteCountRef = React.useRef(0);

  const enqueueTripSync = (
    tripId: string,
    updater: (trip: Trip) => Trip,
    fallbackTrip: Trip
  ) => {
    activeWriteCountRef.current += 1;
    const prevQueue = tripWriteQueueRef.current[tripId] ?? Promise.resolve();
    const nextQueue = prevQueue
      .catch(() => {})
      .then(async () => {
        try {
          if (supabase) {
            const remote = await fetchTripByIdFromSupabase(tripId);
            const base = remote ? reconcileTripMembers(remote) : fallbackTrip;
            const mergedRaw = remote ? updater(base) : fallbackTrip;
            const baseReconciled = reconcileTripMembers({
              ...mergedRaw,
              settlements: reconcileSettlementsWithExpenses(
                Array.isArray(mergedRaw.settlements) ? mergedRaw.settlements : [],
                Array.isArray(mergedRaw.expenses) ? mergedRaw.expenses : []
              ),
            });
            const merged: Trip = baseReconciled;
            await upsertTripToSupabase(merged);
            setTrips((prev) =>
              prev.map((t) => (t.id === tripId ? merged : t))
            );
            void syncTripToFirestore(merged);
          } else {
            void syncTripToFirestore(fallbackTrip);
          }
        } finally {
          activeWriteCountRef.current = Math.max(0, activeWriteCountRef.current - 1);
        }
      });
    tripWriteQueueRef.current[tripId] = nextQueue;
  };

  // Initial load + live sync (Realtime, focus, and periodic poll) from Supabase
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let cancelled = false;
    let isFirstLoad = true;

    const applyRemoteTrips = (remoteTrips: Trip[] | null) => {
      if (cancelled || !remoteTrips || activeWriteCountRef.current > 0) return;
      if (remoteTrips.length > 0) {
        const reconciledRemote = remoteTrips.map((t) =>
          reconcileTripMembers({
            ...t,
            settlements: reconcileSettlementsWithExpenses(
              Array.isArray(t.settlements) ? t.settlements : [],
              Array.isArray(t.expenses) ? t.expenses : []
            ),
          })
        );
        setTrips((prev) => {
          const nextSerialized = JSON.stringify(reconciledRemote);
          return JSON.stringify(prev) === nextSerialized ? prev : reconciledRemote;
        });
      } else if (isFirstLoad) {
        trips.forEach((t) => {
          void upsertTripToSupabase(t);
        });
      }
      isFirstLoad = false;
    };

    const syncNow = () => {
      fetchTripsFromSupabase().then(applyRemoteTrips);
    };

    syncNow();

    const channel = client
      .channel('troupe_trips_live_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'troupe_trips' },
        () => {
          syncNow();
        }
      )
      .subscribe();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    }, 15000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollId);
      void client.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (user?.email) {
        const normalized = user.email.trim().toLowerCase();
        setCurrentUserEmail(normalized);
        if (user.displayName) setCurrentUserName(user.displayName);
        try {
          localStorage.setItem(AUTH_EMAIL_KEY, normalized);
          if (user.displayName) localStorage.setItem(AUTH_NAME_KEY, user.displayName);
        } catch {
          // ignore
        }
        setIsAuthenticated(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const syncSupabaseSession = (user: { email?: string; user_metadata?: Record<string, unknown> } | null | undefined) => {
      if (!user?.email) return;
      const normalized = user.email.trim().toLowerCase();
      const first = typeof user.user_metadata?.first_name === 'string' ? user.user_metadata.first_name : '';
      const last = typeof user.user_metadata?.last_name === 'string' ? user.user_metadata.last_name : '';
      const fullName = `${first} ${last}`.trim();
      const metaEmoji = typeof user.user_metadata?.emoji === 'string' ? user.user_metadata.emoji : '';
      const metaAvatar = typeof user.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '';
      setCurrentUserEmail(normalized);
      if (fullName) setCurrentUserName(fullName);
      try {
        localStorage.setItem(AUTH_EMAIL_KEY, normalized);
        if (fullName) localStorage.setItem(AUTH_NAME_KEY, fullName);
        if (metaEmoji) localStorage.setItem(AUTH_EMOJI_KEY, metaEmoji);
        if (metaAvatar) localStorage.setItem(AUTH_AVATAR_KEY, metaAvatar);
      } catch {
        // ignore
      }
      setIsAuthenticated(true);
    };

    supabase.auth.getSession().then(({ data }) => {
      syncSupabaseSession(data.session?.user);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSupabaseSession(session?.user);
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const visibleTrips = useMemo(() => {
    if (!isAuthenticated || !currentUserEmail) return [];
    const normalized = currentUserEmail.trim().toLowerCase();
    return trips.filter((t) => {
      if (t.ownerEmail?.toLowerCase() === normalized) return true;
      if (t.memberEmails?.some((e) => e.toLowerCase() === normalized)) return true;
      if (t.members.some((m) => m.email?.toLowerCase() === normalized)) return true;
      return false;
    });
  }, [trips, isAuthenticated, currentUserEmail]);

  const activeTrip = useMemo(
    () => visibleTrips.find((t) => t.id === activeTripId) ?? visibleTrips[0] ?? EMPTY_TRIP_FALLBACK,
    [visibleTrips, activeTripId]
  );

  const currentMember = useMemo(() => {
    const normalized = (currentUserEmail ?? '').trim().toLowerCase();
    if (normalized) {
      const matched = activeTrip.members.find((m) => m.email?.toLowerCase() === normalized);
      if (matched) return matched;
    }
    const displayName =
      currentUserName?.trim() ||
      (normalized.includes('@') ? normalized.split('@')[0] : normalized) ||
      'Traveler';
    const initials = displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'TR';
    return {
      ...EMPTY_TRIP_FALLBACK.members[0],
      id: normalized || 'self',
      userId: normalized || 'self',
      name: displayName,
      email: normalized,
      role: (activeTrip.ownerEmail?.toLowerCase() === normalized ? 'admin' : 'member') as Role,
      initials,
    };
  }, [activeTrip, currentUserEmail, currentUserName]);

  const currentRole: Role = useMemo(() => {
    const normalized = (currentUserEmail ?? '').trim().toLowerCase();
    if (normalized && activeTrip.ownerEmail?.toLowerCase() === normalized) {
      return 'admin';
    }
    return currentMember.role;
  }, [activeTrip.ownerEmail, currentMember.role, currentUserEmail]);

  const syncTripToFirestore = async (trip: Trip) => {
    if (!db || !authUser) return;
    try {
      await setDoc(
        doc(db, 'trips', trip.id),
        {
          id: trip.id,
          title: trip.title,
          destination: trip.destination,
          dateRange: trip.dateRange,
          startDate: trip.startDate,
          endDate: trip.endDate,
          status: trip.status,
          coverImageUrl: trip.coverImageUrl,
          inviteCode: trip.inviteCode,
          hostId: authUser.uid,
          hostName: trip.hostName,
          memberIds: [authUser.uid, ...trip.members.map((m) => m.userId)],
          adminIds: [authUser.uid],
          totalExpected: trip.totalExpected,
        },
        { merge: true }
      );
    } catch {
      // keep local state responsive even if offline
    }
  };

  const mutateActiveTrip = (updater: (trip: Trip) => Trip) => {
    const targetTrip = trips.find((t) => t.id === activeTrip.id) ?? activeTrip;
    const optimisticNext = updater(targetTrip);
    setTrips((prev) =>
      prev.map((t) => (t.id === targetTrip.id ? updater(t) : t))
    );
    enqueueTripSync(targetTrip.id, updater, optimisticNext);
  };

  const toggleRole = () => {
    // Role switching across accounts is disabled; role is tied to the signed-in user.
  };

  const signInDemo = (contact: string, displayName?: string) => {
    const normalized = (contact || 'maya@troupe.app').trim().toLowerCase();
    const prevNormalized = (currentUserEmail ?? '').trim().toLowerCase();
    const isDifferentUser = prevNormalized !== normalized;
    const resolvedName =
      displayName?.trim() ||
      (normalized.includes('@') ? normalized.split('@')[0] : contact.trim()) ||
      'Traveler';
    if (isDifferentUser) {
      setActiveTripIdState('');
      try {
        localStorage.removeItem(ACTIVE_TRIP_KEY);
        localStorage.removeItem(AUTH_EMOJI_KEY);
        localStorage.removeItem(AUTH_AVATAR_KEY);
      } catch {
        // ignore
      }
    }
    setCurrentUserEmail(normalized);
    setCurrentUserName(resolvedName);
    try {
      localStorage.setItem(AUTH_EMAIL_KEY, normalized);
      localStorage.setItem(AUTH_NAME_KEY, resolvedName);
    } catch {
      // ignore
    }
    setIsAuthenticated(true);
    showToast(`Signed in as ${resolvedName}`);
  };

  const signOut = async () => {
    if (auth && authUser) {
      await firebaseSignOut(auth);
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    try {
      localStorage.removeItem(AUTH_EMAIL_KEY);
      localStorage.removeItem(AUTH_NAME_KEY);
      localStorage.removeItem(ACTIVE_TRIP_KEY);
      localStorage.removeItem(AUTH_EMOJI_KEY);
      localStorage.removeItem(AUTH_AVATAR_KEY);
    } catch {
      // ignore
    }
    setCurrentUserEmail(null);
    setCurrentUserName(null);
    setIsAuthenticated(false);
    showToast('Signed out');
  };

  const joinTripByCode = async (inviteCode: string): Promise<Trip | null> => {
    const cleaned = inviteCode.trim().toUpperCase();
    let fallbackEmail: string | null = null;
    let fallbackName: string | null = null;
    try {
      fallbackEmail = localStorage.getItem(AUTH_EMAIL_KEY);
      fallbackName = localStorage.getItem(AUTH_NAME_KEY);
    } catch {
      // ignore
    }
    const normalizedEmail = (currentUserEmail || fallbackEmail || '').trim().toLowerCase();
    if (!cleaned || !normalizedEmail) return null;
    const displayName =
      (currentUserName || fallbackName)?.trim() ||
      (normalizedEmail.includes('@') ? normalizedEmail.split('@')[0] : normalizedEmail);
    const initials = displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'TR';

    // Always fetch latest trip from Supabase first so we don't overwrite recently joined members
    let target = await fetchTripByInviteCodeFromSupabase(cleaned);
    if (!target) {
      target = trips.find((t) => t.inviteCode.toUpperCase() === cleaned) ?? null;
    }
    if (!target) return null;

    const alreadyMember = target.members.some(
      (m) => m.email?.toLowerCase() === normalizedEmail
    );
    const updatedMemberEmails = Array.from(
      new Set([...(target.memberEmails ?? []), normalizedEmail])
    );
    let savedEmoji = '🧳';
    let savedAvatar: string | undefined;
    try {
      savedEmoji = localStorage.getItem(AUTH_EMOJI_KEY) || '🧳';
      savedAvatar = localStorage.getItem(AUTH_AVATAR_KEY) || undefined;
    } catch {
      // ignore
    }
    const updatedMembers: Member[] = alreadyMember
      ? target.members
      : [
          ...target.members,
          {
            id: `member-${Date.now()}`,
            userId: `user-${Date.now()}`,
            name: displayName,
            email: normalizedEmail,
            role: 'member',
            emoji: savedEmoji,
            avatarUrl: savedAvatar,
            initials,
            joinedAt: 'Just now',
            paymentStatus: 'pending',
            paymentNote: 'Joined via invite code',
            amountPaid: 0,
            amountDue: 0,
            totalShare: 0,
            expenseBalance: 0,
          },
        ];

    const updatedTrip: Trip = {
      ...target,
      memberEmails: updatedMemberEmails,
      members: updatedMembers,
    };

    setTrips((prev) => {
      const exists = prev.some((t) => t.id === updatedTrip.id);
      return exists
        ? prev.map((t) => (t.id === updatedTrip.id ? updatedTrip : t))
        : [updatedTrip, ...prev];
    });
    activeWriteCountRef.current += 1;
    try {
      if (supabase) {
        const latestRemote = await fetchTripByIdFromSupabase(target.id);
        const base = latestRemote ? reconcileTripMembers(latestRemote) : target;
        const alreadyInBase = base.members.some(
          (m) => m.email?.toLowerCase() === normalizedEmail
        );
        const finalTrip: Trip = {
          ...base,
          memberEmails: Array.from(
            new Set([...(base.memberEmails ?? []), normalizedEmail])
          ),
          members: alreadyInBase
            ? base.members
            : [
                ...base.members,
                updatedMembers[updatedMembers.length - 1],
              ],
        };
        await upsertTripToSupabase(finalTrip);
        setTrips((prev) => {
          const exists = prev.some((t) => t.id === finalTrip.id);
          return exists
            ? prev.map((t) => (t.id === finalTrip.id ? finalTrip : t))
            : [finalTrip, ...prev];
        });
        void syncTripToFirestore(finalTrip);
        setActiveTripId(finalTrip.id);
        return finalTrip;
      }
      void syncTripToFirestore(updatedTrip);
      setActiveTripId(updatedTrip.id);
      return updatedTrip;
    } finally {
      activeWriteCountRef.current = Math.max(0, activeWriteCountRef.current - 1);
    }
  };

  const createTrip: TroupeContextValue['createTrip'] = ({
    title,
    destination,
    startDate,
    endDate,
    totalExpected,
  }) => {
    const id = `trip-${Date.now()}`;
    const dateRange = formatDateRange(startDate, endDate);
    const daysLeft = Math.max(0, computeDaysLeft(startDate));
    const codePrefix = title.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase() || 'TROUPE';
    let fallbackEmail: string | null = null;
    let fallbackName: string | null = null;
    try {
      fallbackEmail = localStorage.getItem(AUTH_EMAIL_KEY);
      fallbackName = localStorage.getItem(AUTH_NAME_KEY);
    } catch {
      // ignore
    }
    const hostEmail = (currentUserEmail || fallbackEmail || '').trim().toLowerCase();
    const hostDisplayName =
      (currentUserName || fallbackName)?.trim() ||
      (hostEmail.includes('@') ? hostEmail.split('@')[0] : hostEmail) ||
      'Trip Host';
    const hostInitials = hostDisplayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'TH';

    const newTrip: Trip = {
      id,
      title: title.trim(),
      destination: destination.trim() || 'Destination TBD',
      dateRange,
      startDate,
      endDate,
      daysLeft,
      status: 'planning',
      coverImageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
      inviteCode: `${codePrefix}-${Math.floor(10 + Math.random() * 89)}`,
      hostId: hostEmail || currentMember.id,
      hostName: hostDisplayName,
      ownerEmail: hostEmail || undefined,
      memberEmails: hostEmail ? [hostEmail] : [],
      totalExpected: totalExpected || 0,
      members: [
        {
          id: `host-${Date.now()}`,
          userId: hostEmail || 'host',
          name: hostDisplayName,
          email: hostEmail,
          role: 'admin',
          emoji: (() => {
            try {
              return localStorage.getItem(AUTH_EMOJI_KEY) || '🦊';
            } catch {
              return '🦊';
            }
          })(),
          avatarUrl: (() => {
            try {
              return localStorage.getItem(AUTH_AVATAR_KEY) || undefined;
            } catch {
              return undefined;
            }
          })(),
          initials: hostInitials,
          joinedAt: 'Just now',
          paymentStatus: 'paid',
          paymentNote: 'Trip host · You',
          amountPaid: 0,
          amountDue: 0,
          totalShare: 0,
          expenseBalance: 0,
        },
      ],
      itinerary: [],
      suggestions: [],
      payments: [],
      expenses: [],
      personalExpenses: [],
      settlements: [],
      responsibilities: [],
      reminders: [],
      comments: [],
    };
    setTrips((prev) => [newTrip, ...prev]);
    setActiveTripId(newTrip.id);
    void upsertTripToSupabase(newTrip);
    void syncTripToFirestore(newTrip);
    showToast(`Created "${newTrip.title}"`);
    return newTrip;
  };

  const updateTripDetails: TroupeContextValue['updateTripDetails'] = (tripId, updates) => {
    const applyTripUpdates = (t: Trip): Trip => {
      const datesChanged =
        updates.startDate !== undefined || updates.endDate !== undefined;
      const nextStart = updates.startDate ?? t.startDate;
      const nextEnd = updates.endDate ?? t.endDate;
      const recomputedRange = datesChanged
        ? formatDateRange(nextStart, nextEnd)
        : updates.dateRange ?? t.dateRange;
      const recomputedDaysLeft =
        updates.startDate !== undefined
          ? Math.max(0, computeDaysLeft(nextStart))
          : t.daysLeft;

      let syncedItinerary = t.itinerary;
      let syncedSuggestions = t.suggestions;

      if (datesChanged) {
        const newDays = generateTripDays(nextStart, nextEnd);
        const dayByKey = new Map(newDays.map((d) => [d.key, d]));

        syncedItinerary = t.itinerary.map((stop) => {
          const matchedDay = dayByKey.get(stop.dayKey);
          return matchedDay ? { ...stop, dayLabel: matchedDay.upperLabel } : stop;
        });

        syncedSuggestions = t.suggestions.map((sug) => {
          const dayMatch = sug.dayLabel.match(/DAY\s*(\d+)/i);
          if (!dayMatch) return sug;
          const matchedDay = dayByKey.get(`day${dayMatch[1]}`);
          if (!matchedDay) return sug;
          const parts = sug.dayLabel.split('·').map((p) => p.trim());
          const timePart = parts.length >= 3 ? parts[parts.length - 1] : '';
          return {
            ...sug,
            dayLabel: timePart
              ? `${matchedDay.upperLabel} · ${timePart}`
              : matchedDay.upperLabel,
          };
        });
      }

      return {
        ...t,
        ...updates,
        startDate: nextStart,
        endDate: nextEnd,
        dateRange: recomputedRange,
        daysLeft: recomputedDaysLeft,
        itinerary: syncedItinerary,
        suggestions: syncedSuggestions,
      };
    };

    const targetTrip = trips.find((t) => t.id === tripId);
    setTrips((prev) =>
      prev.map((t) => (t.id === tripId ? applyTripUpdates(t) : t))
    );
    if (targetTrip) {
      enqueueTripSync(tripId, applyTripUpdates, applyTripUpdates(targetTrip));
    }
    showToast('Trip details updated');
  };

  const deleteTrip = (tripId: string) => {
    const target = trips.find((t) => t.id === tripId);
    setTrips((prev) => {
      const remaining = prev.filter((t) => t.id !== tripId);
      if (activeTripId === tripId) {
        setActiveTripId(remaining[0]?.id ?? '');
      }
      return remaining;
    });
    void deleteTripFromSupabase(tripId);
    showToast(target ? `Deleted "${target.title}"` : 'Trip deleted');
  };

  const addItineraryStop: TroupeContextValue['addItineraryStop'] = (stop) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const newReminder: ReminderItem = {
      id: `rem-stop-${Date.now()}`,
      title: `New itinerary stop: ${stop.title}`,
      message: `${stop.dayLabel}${stop.timeLabel ? ` · ${stop.timeLabel}` : ''}${stop.location ? ` · ${stop.location}` : ''}`,
      dateLabel: `Just now · ${nowTime}`,
      type: 'travel',
      targetAudience: 'all',
      isRead: false,
    };
    mutateActiveTrip((t) => ({
      ...t,
      itinerary: [
        ...t.itinerary,
        {
          ...stop,
          id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          order: t.itinerary.filter((i) => i.dayKey === stop.dayKey).length + 1,
        },
      ],
      reminders: [newReminder, ...t.reminders],
    }));
    showToast(`Added "${stop.title}" to itinerary`);
  };

  const updateItineraryStop = (
    stopId: string,
    updates: Partial<Omit<ItineraryStop, 'id'>>
  ) => {
    mutateActiveTrip((t) => ({
      ...t,
      itinerary: t.itinerary.map((s) =>
        s.id === stopId ? { ...s, ...updates } : s
      ),
    }));
    showToast('Itinerary stop updated');
  };

  const deleteItineraryStop = (stopId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      itinerary: t.itinerary.filter((s) => s.id !== stopId),
    }));
    showToast('Itinerary stop deleted');
  };

  const reorderItineraryStops = (dayKey: string, orderedStopIds: string[]) => {
    mutateActiveTrip((t) => {
      const orderMap = new Map<string, number>();
      orderedStopIds.forEach((id, idx) => orderMap.set(id, idx + 1));
      return {
        ...t,
        itinerary: t.itinerary.map((s) =>
          s.dayKey === dayKey && orderMap.has(s.id)
            ? { ...s, order: orderMap.get(s.id)! }
            : s
        ),
      };
    });
    showToast('Itinerary order updated');
  };

  const addSuggestion: TroupeContextValue['addSuggestion'] = ({
    title,
    description,
    linkUrl,
    dayLabel,
    category,
  }) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const firstName = currentMember.name.split(' ')[0];
    const newReminder: ReminderItem = {
      id: `rem-${Date.now()}-sug`,
      title: 'New itinerary suggestion',
      message: `${firstName} suggested "${title}" (${dayLabel}).`,
      dateLabel: `Today · ${nowTime}`,
      type: 'travel',
      targetAudience: 'all',
      isRead: false,
    };
    mutateActiveTrip((t) => ({
      ...t,
      suggestions: [
        {
          id: `sug-${Date.now()}`,
          title,
          description,
          linkUrl,
          dayLabel,
          category,
          status: 'pending',
          suggestedById: currentMember.id,
          suggestedByName: firstName,
          suggestedByAvatar: currentMember.avatarUrl,
          votes: [currentMember.id],
        },
        ...t.suggestions,
      ],
      reminders: [newReminder, ...(t.reminders ?? [])],
    }));
    showToast('Suggestion posted for group voting');
  };

  const toggleVote = (suggestionId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      suggestions: t.suggestions.map((s) => {
        if (s.id !== suggestionId) return s;
        const hasVoted = s.votes.includes(currentMember.id);
        return {
          ...s,
          votes: hasVoted
            ? s.votes.filter((id) => id !== currentMember.id)
            : [...s.votes, currentMember.id],
          downvotes: (s.downvotes ?? []).filter((id) => id !== currentMember.id),
        };
      }),
    }));
  };

  const addPoll: TroupeContextValue['addPoll'] = ({ question, description, options }) => {
    const cleanOptions = (options ?? [])
      .map((opt) => opt.trim())
      .filter(Boolean)
      .slice(0, 5);
    const pollOptions =
      cleanOptions.length > 0
        ? cleanOptions.map((label, idx) => ({
            id: `opt-${Date.now()}-${idx}`,
            label,
            votes: [],
          }))
        : undefined;

    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const firstName = currentMember.name.split(' ')[0];
    const pollReminder: ReminderItem = {
      id: `rem-${Date.now()}-poll`,
      title: 'New group poll',
      message: `${firstName} created a poll: "${question.trim()}".`,
      dateLabel: `Today · ${nowTime}`,
      type: 'task',
      targetAudience: 'all',
      isRead: false,
    };

    mutateActiveTrip((t) => ({
      ...t,
      polls: [
        {
          id: `poll-${Date.now()}`,
          question: question.trim(),
          description: description?.trim() || undefined,
          options: pollOptions,
          createdById: currentMember.id,
          createdByName: firstName,
          createdByAvatar: currentMember.avatarUrl,
          createdAt: 'Just now',
          status: 'open',
          votes: pollOptions ? [] : [currentMember.id],
          downvotes: [],
        },
        ...(t.polls ?? []),
      ],
      reminders: [pollReminder, ...(t.reminders ?? [])],
    }));
    showToast('Poll created');
  };

  const votePollOption = (pollId: string, optionId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      polls: (t.polls ?? []).map((p) => {
        if (p.id !== pollId || !p.options) return p;
        const alreadyPicked = p.options
          .find((o) => o.id === optionId)
          ?.votes.includes(currentMember.id);
        const nextOptions = p.options.map((o) => {
          const withoutMe = o.votes.filter((id) => id !== currentMember.id);
          if (o.id === optionId && !alreadyPicked) {
            return { ...o, votes: [...withoutMe, currentMember.id] };
          }
          return { ...o, votes: withoutMe };
        });
        const uniqueVoters = Array.from(
          new Set(nextOptions.flatMap((o) => o.votes))
        );
        return {
          ...p,
          options: nextOptions,
          votes: uniqueVoters,
        };
      }),
    }));
  };

  const togglePollVote = (pollId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      polls: (t.polls ?? []).map((p) => {
        if (p.id !== pollId) return p;
        const hasVoted = p.votes.includes(currentMember.id);
        return {
          ...p,
          votes: hasVoted
            ? p.votes.filter((id) => id !== currentMember.id)
            : [...p.votes, currentMember.id],
          downvotes: (p.downvotes ?? []).filter((id) => id !== currentMember.id),
        };
      }),
    }));
  };

  const togglePollDownvote = (pollId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      polls: (t.polls ?? []).map((p) => {
        if (p.id !== pollId) return p;
        const prevDown = p.downvotes ?? [];
        const hasDown = prevDown.includes(currentMember.id);
        return {
          ...p,
          downvotes: hasDown
            ? prevDown.filter((id) => id !== currentMember.id)
            : [...prevDown, currentMember.id],
          votes: p.votes.filter((id) => id !== currentMember.id),
        };
      }),
    }));
  };

  const togglePollStatus = (pollId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      polls: (t.polls ?? []).map((p) =>
        p.id === pollId
          ? { ...p, status: p.status === 'open' ? 'closed' : 'open' }
          : p
      ),
    }));
  };

  const deletePoll = (pollId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      polls: (t.polls ?? []).filter((p) => p.id !== pollId),
    }));
    showToast('Poll deleted');
  };

  const toggleDownvote = (suggestionId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      suggestions: t.suggestions.map((s) => {
        if (s.id !== suggestionId) return s;
        const currentDown = s.downvotes ?? [];
        const hasDownvoted = currentDown.includes(currentMember.id);
        return {
          ...s,
          downvotes: hasDownvoted
            ? currentDown.filter((id) => id !== currentMember.id)
            : [...currentDown, currentMember.id],
          votes: s.votes.filter((id) => id !== currentMember.id),
        };
      }),
    }));
  };

  const approveSuggestion = (suggestionId: string) => {
    mutateActiveTrip((t) => {
      const target = t.suggestions.find((s) => s.id === suggestionId);
      if (!target) return t;
      const dayMatch = target.dayLabel.match(/DAY\s*(\d+)/i);
      const dayKey = dayMatch ? `day${dayMatch[1]}` : 'day1';
      const newStop: ItineraryStop = {
        id: `stop-${Date.now()}`,
        dayKey,
        dayLabel: target.dayLabel,
        timeLabel: target.dayLabel.split('·').pop()?.trim() || 'TBD',
        title: target.title,
        location: target.description,
        category: target.category === 'dining' ? 'food' : undefined,
        ...(target.category === 'dining' && target.votes.length > 0
          ? { foodLikedCount: target.votes.length }
          : {}),
        status: 'confirmed',
        addedByName: target.suggestedByName,
        addedByRole: 'member',
        addedByAvatar: target.suggestedByAvatar,
        order: t.itinerary.length + 1,
      };
      return {
        ...t,
        itinerary: [...t.itinerary, newStop],
        suggestions: t.suggestions.map((s) =>
          s.id === suggestionId ? { ...s, status: 'approved' } : s
        ),
      };
    });
    showToast('Approved and added to confirmed itinerary');
  };

  const declineSuggestion = (suggestionId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      suggestions: t.suggestions.map((s) =>
        s.id === suggestionId ? { ...s, status: 'declined' } : s
      ),
    }));
    showToast('Suggestion declined');
  };

  const deleteSuggestion = (suggestionId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      suggestions: t.suggestions.filter((s) => s.id !== suggestionId),
    }));
    showToast('Suggestion deleted');
  };

  const markPaymentSubmitted = (paymentId: string, receiptName?: string) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    mutateActiveTrip((t) => {
      const target = t.payments.find((p) => p.id === paymentId);
      const proofFile = receiptName || target?.receiptName || 'payment_receipt.jpg';
      const proofReminder: ReminderItem | null = target
        ? {
            id: `rem-${Date.now()}-proof`,
            title: 'Payment proof submitted',
            message: `${target.memberName.split(' ')[0]} uploaded proof (${proofFile}) for ${target.title}.`,
            dateLabel: `Today · ${nowTime}`,
            type: 'payment',
            targetAudience: 'admins',
            isRead: false,
          }
        : null;
      return {
        ...t,
        payments: t.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: 'review',
                receiptName: proofFile,
                submittedAt: 'Uploaded just now',
              }
            : p
        ),
        reminders: proofReminder
          ? [proofReminder, ...(t.reminders ?? [])]
          : t.reminders,
      };
    });
    showToast('Marked as paid — sent to Admin for confirmation');
  };

  const confirmPayment = (paymentId: string) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    mutateActiveTrip((t) => {
      const target = t.payments.find((p) => p.id === paymentId);
      if (!target) return t;
      const confirmReminder: ReminderItem = {
        id: `rem-${Date.now()}-paid`,
        title: 'Payment confirmed',
        message: `${target.memberName.split(' ')[0]}'s payment for ${target.title} (₱${target.amount.toFixed(2)}) was confirmed.`,
        dateLabel: `Today · ${nowTime}`,
        type: 'payment',
        targetAudience: 'all',
        isRead: false,
      };
      return {
        ...t,
        payments: t.payments.map((p) =>
          p.id === paymentId
            ? { ...p, status: 'paid', confirmedAt: 'Confirmed just now' }
            : p
        ),
        reminders: [confirmReminder, ...(t.reminders ?? [])],
        members: t.members.map((m) => {
          if (m.id !== target.memberId) return m;
          const nextPaid = m.amountPaid + target.amount;
          const nextDue = Math.max(0, m.amountDue - target.amount);
          return {
            ...m,
            amountPaid: nextPaid,
            amountDue: nextDue,
            paymentStatus: nextDue === 0 ? 'paid' : m.paymentStatus,
            paymentNote: nextDue === 0 ? 'Member · All paid' : m.paymentNote,
          };
        }),
      };
    });
    showToast('Payment confirmed');
  };

  const rejectPayment = (paymentId: string) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    mutateActiveTrip((t) => {
      const target = t.payments.find((p) => p.id === paymentId);
      const rejectReminder: ReminderItem | null = target
        ? {
            id: `rem-${Date.now()}-rej`,
            title: 'Payment proof rejected',
            message: `${target.memberName.split(' ')[0]}'s proof for ${target.title} needs re-submission.`,
            dateLabel: `Today · ${nowTime}`,
            type: 'payment',
            targetAudience: 'all',
            isRead: false,
          }
        : null;
      return {
        ...t,
        payments: t.payments.map((p) =>
          p.id === paymentId
            ? { ...p, status: 'pending', submittedAt: undefined }
            : p
        ),
        reminders: rejectReminder
          ? [rejectReminder, ...(t.reminders ?? [])]
          : t.reminders,
      };
    });
    showToast('Payment proof rejected — member notified');
  };

  const deletePayment = (paymentId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      payments: t.payments.filter((p) => p.id !== paymentId),
    }));
    showToast('Payment removed');
  };

  const addExpense: TroupeContextValue['addExpense'] = ({
    title,
    amount,
    paidById,
    splitMemberIds,
    splitAmounts,
    category,
    dateLabel,
    itineraryStopId,
    itineraryStopTitle,
    notes,
  }) => {
    mutateActiveTrip((t) => {
      const payer = t.members.find((m) => m.id === paidById) ?? currentMember;
      const defaultShare = splitMemberIds.length > 0 ? amount / splitMemberIds.length : amount;
      const shareFor = (memberId: string) =>
        splitAmounts && typeof splitAmounts[memberId] === 'number'
          ? splitAmounts[memberId]
          : defaultShare;

      const newExpense: ExpenseItem = {
        id: `exp-${Date.now()}`,
        title,
        amount,
        paidById: payer.id,
        paidByName: payer.name.split(' ')[0],
        splitMemberIds,
        splitAmounts,
        dateLabel,
        category,
        status: 'pending',
        itineraryStopId,
        itineraryStopTitle,
        notes,
      };
      const existingSettlements = [...(t.settlements ?? [])];
      const newSettlements: SettlementItem[] = [];

      splitMemberIds
        .filter((id) => id !== payer.id && shareFor(id) > 0)
        .forEach((memberId) => {
          const addedShare = Number(shareFor(memberId).toFixed(2));
          const existingIdx = existingSettlements.findIndex(
            (s) => s.fromMemberId === memberId && s.toMemberId === payer.id
          );

          if (existingIdx !== -1) {
            // Reopen / merge into the existing 1:1 card between these two travelers
            const cur = existingSettlements[existingIdx];
            const prevHistory =
              cur.expenseHistory && cur.expenseHistory.length > 0
                ? cur.expenseHistory
                : [{ id: `${cur.id}-init`, title: cur.reason, amount: cur.totalAmount }];
            const nextHistory = [
              ...prevHistory,
              { id: newExpense.id, title, amount: addedShare, dateLabel },
            ];
            const nextTotal = Number((cur.totalAmount + addedShare).toFixed(2));
            const nextStatus: SettlementItem['status'] =
              cur.paidAmount >= nextTotal
                ? 'paid'
                : cur.paidAmount > 0
                  ? 'in_progress'
                  : 'pending';
            existingSettlements[existingIdx] = {
              ...cur,
              totalAmount: nextTotal,
              status: nextStatus,
              expenseHistory: nextHistory,
              reason: `${nextHistory.length} shared expenses`,
            };
          } else {
            const debtor = t.members.find((m) => m.id === memberId);
            newSettlements.push({
              id: `set-${Date.now()}-${memberId}`,
              fromMemberId: memberId,
              fromMemberName: debtor?.name ?? 'Traveler',
              toMemberId: payer.id,
              toMemberName: payer.name,
              reason: title,
              totalAmount: addedShare,
              paidAmount: 0,
              installments: [],
              expenseHistory: [{ id: newExpense.id, title, amount: addedShare, dateLabel }],
              status: 'pending',
            });
          }
        });

      return {
        ...t,
        expenses: [newExpense, ...t.expenses],
        settlements: [...newSettlements, ...existingSettlements],
        members: t.members.map((m) => {
          const isPayer = m.id === payer.id;
          const isInSplit = splitMemberIds.includes(m.id);
          let delta = 0;
          if (isPayer) delta += amount;
          if (isInSplit) delta -= shareFor(m.id);
          return {
            ...m,
            expenseBalance: Number((m.expenseBalance + delta).toFixed(2)),
          };
        }),
      };
    });
    showToast(`Added expense "${title}"`);
  };

  const updateExpense: TroupeContextValue['updateExpense'] = (expenseId, input) => {
    mutateActiveTrip((t) => {
      const oldExp = t.expenses.find((e) => e.id === expenseId);
      if (!oldExp) return t;
      const oldDefault =
        oldExp.splitMemberIds.length > 0
          ? oldExp.amount / oldExp.splitMemberIds.length
          : oldExp.amount;
      const oldShareFor = (id: string) =>
        oldExp.splitAmounts && typeof oldExp.splitAmounts[id] === 'number'
          ? oldExp.splitAmounts[id]
          : oldDefault;

      const newPayer = t.members.find((m) => m.id === input.paidById) ?? currentMember;
      const newDefault =
        input.splitMemberIds.length > 0
          ? input.amount / input.splitMemberIds.length
          : input.amount;
      const newShareFor = (id: string) =>
        input.splitAmounts && typeof input.splitAmounts[id] === 'number'
          ? input.splitAmounts[id]
          : newDefault;

      const updated: ExpenseItem = {
        ...oldExp,
        title: input.title,
        amount: input.amount,
        paidById: newPayer.id,
        paidByName: newPayer.name.split(' ')[0],
        splitMemberIds: input.splitMemberIds,
        splitAmounts: input.splitAmounts,
        category: input.category,
        dateLabel: input.dateLabel,
        status: input.status ?? oldExp.status,
        itineraryStopId: input.itineraryStopId,
        itineraryStopTitle: input.itineraryStopTitle,
        notes: input.notes,
      };

      return {
        ...t,
        expenses: t.expenses.map((e) => (e.id === expenseId ? updated : e)),
        members: t.members.map((m) => {
          let delta = 0;
          if (m.id === oldExp.paidById) delta -= oldExp.amount;
          if (oldExp.splitMemberIds.includes(m.id)) delta += oldShareFor(m.id);
          if (m.id === newPayer.id) delta += input.amount;
          if (input.splitMemberIds.includes(m.id)) delta -= newShareFor(m.id);
          return {
            ...m,
            expenseBalance: Number((m.expenseBalance + delta).toFixed(2)),
          };
        }),
      };
    });
    showToast(`Updated "${input.title}"`);
  };

  const deleteExpense = (expenseId: string) => {
    mutateActiveTrip((t) => {
      const target = t.expenses.find((e) => e.id === expenseId);
      if (!target) return t;
      const defaultShare =
        target.splitMemberIds.length > 0
          ? target.amount / target.splitMemberIds.length
          : target.amount;
      const shareFor = (id: string) =>
        target.splitAmounts && typeof target.splitAmounts[id] === 'number'
          ? target.splitAmounts[id]
          : defaultShare;

      const updatedSettlements = (t.settlements ?? [])
        .map((s): SettlementItem | null => {
          if (s.expenseHistory && s.expenseHistory.length > 0) {
            const removed = s.expenseHistory.filter((entry) => entry.id === expenseId);
            if (removed.length === 0) return s;

            const remainingHistory = s.expenseHistory.filter((entry) => entry.id !== expenseId);
            const removedAmount = removed.reduce((sum, entry) => sum + entry.amount, 0);
            const nextTotal = Math.max(0, Number((s.totalAmount - removedAmount).toFixed(2)));

            if (remainingHistory.length === 0 || nextTotal <= 0) {
              return null;
            }

            const nextPaid = Math.min(s.paidAmount, nextTotal);
            const nextStatus: SettlementItem['status'] =
              nextPaid >= nextTotal
                ? 'paid'
                : nextPaid > 0
                  ? 'in_progress'
                  : 'pending';

            return {
              ...s,
              totalAmount: nextTotal,
              paidAmount: nextPaid,
              status: nextStatus,
              expenseHistory: remainingHistory,
              reason:
                remainingHistory.length === 1
                  ? remainingHistory[0].title
                  : `${remainingHistory.length} shared expenses`,
            };
          }

          // Fallback for settlements without expenseHistory that match this expense
          if (
            s.toMemberId === target.paidById &&
            target.splitMemberIds.includes(s.fromMemberId)
          ) {
            if (s.reason.trim().toLowerCase() === target.title.trim().toLowerCase()) {
              return null;
            }
            const remainingForPair = t.expenses.filter(
              (e) =>
                e.id !== expenseId &&
                e.paidById === s.toMemberId &&
                e.splitMemberIds.includes(s.fromMemberId)
            );
            if (remainingForPair.length === 0) {
              return null;
            }
          }

          return s;
        })
        .filter((s): s is SettlementItem => s !== null);

      const remainingExpenses = t.expenses.filter((e) => e.id !== expenseId);
      return {
        ...t,
        expenses: remainingExpenses,
        settlements: reconcileSettlementsWithExpenses(updatedSettlements, remainingExpenses),
        members: t.members.map((m) => {
          const isPayer = m.id === target.paidById;
          const isInSplit = target.splitMemberIds.includes(m.id);
          let delta = 0;
          if (isPayer) delta -= target.amount;
          if (isInSplit) delta += shareFor(m.id);
          return {
            ...m,
            expenseBalance: Number((m.expenseBalance + delta).toFixed(2)),
          };
        }),
      };
    });
    showToast('Expense deleted');
  };

  const addPersonalExpense: TroupeContextValue['addPersonalExpense'] = (input) => {
    mutateActiveTrip((t) => ({
      ...t,
      personalExpenses: [
        {
          ...input,
          id: `pexp-${Date.now()}`,
          memberId: currentMember.id,
        },
        ...(t.personalExpenses ?? []),
      ],
    }));
    showToast(`Saved personal expense "${input.title}" to your profile`);
  };

  const updatePersonalExpense: TroupeContextValue['updatePersonalExpense'] = (id, input) => {
    mutateActiveTrip((t) => ({
      ...t,
      personalExpenses: (t.personalExpenses ?? []).map((item) =>
        item.id === id && item.memberId === currentMember.id
          ? { ...item, ...input }
          : item
      ),
    }));
    showToast(`Updated personal expense "${input.title}"`);
  };

  const deletePersonalExpense = (id: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      personalExpenses: (t.personalExpenses ?? []).filter((item) => item.id !== id),
    }));
    showToast('Personal expense deleted');
  };

  const settleMyExpenses = () => {
    mutateActiveTrip((t) => ({
      ...t,
      members: t.members.map((m) =>
        m.id === currentMember.id ? { ...m, expenseBalance: 0 } : m
      ),
      expenses: t.expenses.map((e) =>
        e.splitMemberIds.includes(currentMember.id) ? { ...e, status: 'paid' } : e
      ),
      settlements: (t.settlements ?? []).map((s) =>
        s.fromMemberId === currentMember.id
          ? { ...s, paidAmount: s.totalAmount, status: 'paid' }
          : s
      ),
    }));
    showToast('Expense balance settled');
  };

  const paySettlementInstallment = (
    settlementId: string,
    amount: number,
    planCount?: number,
    proof?: { proofName: string; proofDataUrl?: string }
  ) => {
    if (amount <= 0) return;
    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const timeLabel = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    let recipientFirstName = '';
    let appliedAmount = 0;

    mutateActiveTrip((t) => {
      const target = (t.settlements ?? []).find((s) => s.id === settlementId);
      if (!target) return t;
      const remainingBefore = Math.max(0, Number((target.totalAmount - target.paidAmount).toFixed(2)));
      const applied = Math.min(remainingBefore, Number(amount.toFixed(2)));
      if (applied <= 0) return t;
      appliedAmount = applied;
      recipientFirstName = target.toMemberName.split(' ')[0];
      const nextPaid = Number((target.paidAmount + applied).toFixed(2));
      const isFullyPaid = nextPaid >= target.totalAmount - 0.005;

      const notificationReminder: ReminderItem = {
        id: `rem-${Date.now()}`,
        title: `Payment sent to ${recipientFirstName}`,
        message: `${target.fromMemberName.split(' ')[0]} paid ₱${applied.toFixed(2)} for ${target.reason}${
          proof?.proofName ? ` (proof: ${proof.proofName})` : ''
        }.`,
        dateLabel: `${todayLabel} · ${timeLabel}`,
        type: 'payment',
        targetAudience: 'all',
        isRead: false,
      };

      return {
        ...t,
        settlements: (t.settlements ?? []).map((s) =>
          s.id === settlementId
            ? {
                ...s,
                paidAmount: isFullyPaid ? s.totalAmount : nextPaid,
                installmentPlan: planCount ?? s.installmentPlan,
                status: isFullyPaid ? 'paid' : 'in_progress',
                installments: [
                  ...s.installments,
                  {
                    id: `inst-${Date.now()}`,
                    amount: applied,
                    dateLabel: todayLabel,
                    proofName: proof?.proofName,
                    proofDataUrl: proof?.proofDataUrl,
                  },
                ],
              }
            : s
        ),
        reminders: [notificationReminder, ...(t.reminders ?? [])],
        members: t.members.map((m) => {
          if (m.id === target.fromMemberId) {
            return {
              ...m,
              expenseBalance: Number((m.expenseBalance + applied).toFixed(2)),
            };
          }
          if (m.id === target.toMemberId) {
            return {
              ...m,
              expenseBalance: Number((m.expenseBalance - applied).toFixed(2)),
            };
          }
          return m;
        }),
      };
    });
    if (appliedAmount > 0) {
      showToast(
        recipientFirstName
          ? `Paid ₱${appliedAmount.toFixed(2)} — notified ${recipientFirstName}`
          : `Recorded ₱${appliedAmount.toFixed(2)} payment`
      );
    }
  };

  const deleteSettlement = (settlementId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      settlements: (t.settlements ?? []).filter((s) => s.id !== settlementId),
    }));
    showToast('Balance item removed');
  };

  const reopenSettlement = (settlementId: string) => {
    mutateActiveTrip((t) => {
      const target = (t.settlements ?? []).find((s) => s.id === settlementId);
      if (!target || target.paidAmount <= 0) return t;
      const refund = target.paidAmount;
      return {
        ...t,
        settlements: (t.settlements ?? []).map((s) =>
          s.id === settlementId
            ? { ...s, paidAmount: 0, installments: [], status: 'pending' }
            : s
        ),
        members: t.members.map((m) => {
          if (m.id === target.fromMemberId) {
            return {
              ...m,
              expenseBalance: Number((m.expenseBalance - refund).toFixed(2)),
            };
          }
          if (m.id === target.toMemberId) {
            return {
              ...m,
              expenseBalance: Number((m.expenseBalance + refund).toFixed(2)),
            };
          }
          return m;
        }),
      };
    });
    showToast('Settlement reopened as pending');
  };

  const promoteMember = (memberId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      members: t.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              role: m.role === 'admin' ? 'member' : 'admin',
              paymentNote:
                m.role === 'admin'
                  ? 'Member'
                  : 'Co-Admin · Can edit & confirm',
            }
          : m
      ),
    }));
    showToast('Updated traveler role');
  };

  const removeMember = (memberId: string) => {
    mutateActiveTrip((t) => {
      const removed = t.members.find((m) => m.id === memberId);
      const removedEmail =
        removed?.email?.trim().toLowerCase() ??
        (memberId.startsWith('member-') && memberId.includes('@')
          ? memberId.slice('member-'.length).trim().toLowerCase()
          : undefined);
      return {
        ...t,
        members: t.members.filter((m) => m.id !== memberId),
        memberEmails: removedEmail
          ? (t.memberEmails ?? []).filter((e) => e.trim().toLowerCase() !== removedEmail)
          : t.memberEmails,
      };
    });
    showToast('Traveler removed from trip');
  };

  const inviteMember = (name: string, email: string) => {
    const parts = name.trim().split(/\s+/);
    const initials = (
      (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')
    ).toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();
    const newMember: Member = {
      id: `mem-${Date.now()}`,
      userId: `mem-${Date.now()}`,
      name: name.trim(),
      email: normalizedEmail,
      role: 'member',
      initials: initials || 'TR',
      initialsBg: 'tertiary',
      joinedAt: 'Just now',
      paymentStatus: 'pending',
      paymentNote: '',
      amountPaid: 0,
      amountDue: 760,
      totalShare: 760,
      expenseBalance: 0,
    };
    mutateActiveTrip((t) => ({
      ...t,
      memberEmails: Array.from(new Set([...(t.memberEmails ?? []), normalizedEmail])),
      members: [...t.members, newMember],
    }));

    const inviteLink = `${window.location.origin}/auth?invite=${encodeURIComponent(activeTrip.inviteCode)}`;
    void fetch('/api/send-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: normalizedEmail,
        recipientName: newMember.name,
        inviterName: currentMember.name,
        tripTitle: activeTrip.title,
        destination: activeTrip.destination,
        dateRange: activeTrip.dateRange,
        inviteCode: activeTrip.inviteCode,
        inviteLink,
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (res.ok && data.ok) {
          showToast(`Invite email sent to ${normalizedEmail}`);
        } else if (data.error) {
          showToast(`Added ${newMember.name}, but email failed: ${data.error}`);
        } else {
          showToast(`Added ${newMember.name} to ${activeTrip.title}`);
        }
      })
      .catch(() => {
        showToast(`Added ${newMember.name} to ${activeTrip.title}`);
      });
  };

  const updateCurrentProfile: TroupeContextValue['updateCurrentProfile'] = ({
    name,
    email,
    emoji,
    avatarUrl,
  }) => {
    const targetId = currentMember.id;
    const targetEmail = (currentUserEmail || currentMember.email || '').trim().toLowerCase();

    try {
      if (name !== undefined && name.trim()) {
        localStorage.setItem(AUTH_NAME_KEY, name.trim());
        setCurrentUserName(name.trim());
      }
      if (emoji !== undefined) {
        if (emoji) localStorage.setItem(AUTH_EMOJI_KEY, emoji);
        else localStorage.removeItem(AUTH_EMOJI_KEY);
      }
      if (avatarUrl === null) {
        localStorage.removeItem(AUTH_AVATAR_KEY);
      } else if (avatarUrl !== undefined) {
        localStorage.setItem(AUTH_AVATAR_KEY, avatarUrl);
      }
    } catch {
      // ignore
    }

    if (supabase) {
      const metaPatch: Record<string, string | null> = {};
      if (emoji !== undefined) metaPatch.emoji = emoji || null;
      if (avatarUrl === null) metaPatch.avatar_url = null;
      else if (avatarUrl !== undefined && avatarUrl.length < 4000) metaPatch.avatar_url = avatarUrl;
      if (Object.keys(metaPatch).length > 0) {
        void supabase.auth.updateUser({ data: metaPatch });
      }
    }

    const isMatchingMember = (m: Member) =>
      m.id === targetId ||
      Boolean(targetEmail && m.email?.trim().toLowerCase() === targetEmail);

    const applyProfileToTrip = (t: Trip): Trip => {
      if (!t.members.some(isMatchingMember)) return t;

      return {
        ...t,
        hostName: t.hostId === targetId && name ? name.trim() : t.hostName,
        members: t.members.map((m) => {
          if (!isMatchingMember(m)) return m;
          const nextName = name !== undefined ? name.trim() || m.name : m.name;
          const parts = nextName.split(/\s+/);
          const initials = (
            (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')
          ).toUpperCase();
          return {
            ...m,
            name: nextName,
            email: email !== undefined ? email.trim() : m.email,
            initials: initials || m.initials,
            emoji: emoji !== undefined ? emoji : m.emoji,
            avatarUrl:
              avatarUrl === null
                ? undefined
                : avatarUrl !== undefined
                  ? avatarUrl
                  : m.avatarUrl,
          };
        }),
      };
    };

    const matchingTrips = trips.filter((t) => t.members.some(isMatchingMember));
    setTrips((prev) => prev.map(applyProfileToTrip));
    matchingTrips.forEach((t) => {
      enqueueTripSync(t.id, applyProfileToTrip, applyProfileToTrip(t));
    });
    showToast('Profile updated');
  };

  const addTask: TroupeContextValue['addTask'] = (input) => {
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const newReminder: ReminderItem = {
      id: `rem-task-${Date.now()}`,
      title: `New task: ${input.title}`,
      message: `Assigned to ${input.assigneeName || 'troupe'}${input.dueDate ? ` · Due ${input.dueDate}` : ''}`,
      dateLabel: `Just now · ${nowTime}`,
      type: 'task',
      targetAudience: 'all',
      isRead: false,
    };
    mutateActiveTrip((t) => ({
      ...t,
      responsibilities: [
        { ...input, id: `task-${Date.now()}` },
        ...t.responsibilities,
      ],
      reminders: [newReminder, ...t.reminders],
    }));
    showToast('Task added');
  };

  const updateTask: TroupeContextValue['updateTask'] = (taskId, updates) => {
    mutateActiveTrip((t) => ({
      ...t,
      responsibilities: t.responsibilities.map((task) =>
        task.id === taskId ? { ...task, ...updates } : task
      ),
    }));
    showToast('Task updated');
  };

  const addTaskComment: TroupeContextValue['addTaskComment'] = (taskId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nowLabel = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    mutateActiveTrip((t) => ({
      ...t,
      responsibilities: t.responsibilities.map((task) => {
        if (task.id !== taskId) return task;
        const nextComment = {
          id: `tcmt-${Date.now()}`,
          authorId: currentMember.id,
          authorName: currentMember.name.split(' ')[0],
          authorAvatar: currentMember.avatarUrl,
          text: trimmed,
          createdAt: nowLabel,
        };
        return {
          ...task,
          comments: [...(task.comments ?? []), nextComment],
        };
      }),
    }));
  };

  const cycleTaskStatus = (taskId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      responsibilities: t.responsibilities.map((task) => {
        if (task.id !== taskId) return task;
        const next: ResponsibilityTask['status'] =
          task.status === 'todo'
            ? 'in_progress'
            : task.status === 'in_progress'
              ? 'done'
              : 'todo';
        return { ...task, status: next };
      }),
    }));
  };

  const deleteTask = (taskId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      responsibilities: t.responsibilities.filter((task) => task.id !== taskId),
    }));
    showToast('Checklist item deleted');
  };

  const addReminder: TroupeContextValue['addReminder'] = (input) => {
    const now = new Date();
    const datePart = now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const timeLabel = now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const dateTimeStamp = `${datePart} · ${timeLabel}`;
    const text = input.message.trim() || input.title.trim();
    const firstName = currentMember.name.split(' ')[0];
    const newAnnouncement = {
      id: `ann-${Date.now()}`,
      authorName: firstName,
      authorAvatar: currentMember.avatarUrl,
      authorEmoji: currentMember.emoji,
      message: text,
      sentAt: dateTimeStamp,
      reactions: {},
      comments: [],
    };
    const resolvedDateLabel =
      input.dateLabel && input.dateLabel !== 'Today' && input.dateLabel !== 'Just now'
        ? `${input.dateLabel} · ${timeLabel}`
        : dateTimeStamp;
    mutateActiveTrip((t) => {
      const existingList =
        t.announcements && t.announcements.length > 0
          ? t.announcements
          : t.announcement
            ? [t.announcement]
            : [];
      return {
        ...t,
        announcement: newAnnouncement,
        announcements: [newAnnouncement, ...existingList],
        reminders: [
          { ...input, dateLabel: resolvedDateLabel, id: `rem-${Date.now()}`, isRead: false },
          ...t.reminders,
        ],
      };
    });
    showToast(`Announcement posted: "${text}"`);
  };

  const clearAnnouncement = () => {
    mutateActiveTrip((t) => ({
      ...t,
      announcement: undefined,
    }));
  };

  const toggleAnnouncementReaction = (emoji: string, announcementId?: string) => {
    mutateActiveTrip((t) => {
      const updateAnn = (ann: Trip['announcement']) => {
        if (!ann) return ann;
        if (announcementId && ann.id && ann.id !== announcementId) return ann;
        const reactions = { ...(ann.reactions ?? {}) };
        const current = reactions[emoji] ?? [];
        reactions[emoji] = current.includes(currentMember.id)
          ? current.filter((id) => id !== currentMember.id)
          : [...current, currentMember.id];
        return { ...ann, reactions };
      };
      const nextList = (
        t.announcements && t.announcements.length > 0
          ? t.announcements
          : t.announcement
            ? [t.announcement]
            : []
      ).map((a) => updateAnn(a)!);
      return {
        ...t,
        announcement: t.announcement ? updateAnn(t.announcement) : undefined,
        announcements: nextList,
      };
    });
  };

  const addAnnouncementComment = (text: string, announcementId?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const timeLabel = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const newComment: DiscussionComment = {
      id: `acmt-${Date.now()}`,
      authorId: currentMember.id,
      authorName: currentMember.name.split(' ')[0],
      authorRole: currentMember.role,
      authorAvatar: currentMember.avatarUrl,
      authorEmoji: currentMember.emoji,
      text: trimmed,
      createdAt: timeLabel,
    };
    mutateActiveTrip((t) => {
      const appendComment = (ann: Trip['announcement']) => {
        if (!ann) return ann;
        if (announcementId && ann.id && ann.id !== announcementId) return ann;
        return { ...ann, comments: [...(ann.comments ?? []), newComment] };
      };
      const nextList = (
        t.announcements && t.announcements.length > 0
          ? t.announcements
          : t.announcement
            ? [t.announcement]
            : []
      ).map((a) => appendComment(a)!);
      return {
        ...t,
        announcement: t.announcement ? appendComment(t.announcement) : undefined,
        announcements: nextList,
      };
    });
  };

  const addDiscussionComment = (text: string, suggestionId?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const timeLabel = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const newComment: DiscussionComment = {
      id: `cmt-${Date.now()}`,
      suggestionId,
      authorId: currentMember.id,
      authorName: currentMember.name,
      authorRole: currentMember.role,
      authorAvatar: currentMember.avatarUrl,
      authorEmoji: currentMember.emoji,
      text: trimmed,
      createdAt: `Just now · ${timeLabel}`,
    };
    mutateActiveTrip((t) => ({
      ...t,
      comments: [newComment, ...(t.comments ?? [])],
    }));
    showToast('Comment posted');
  };

  const deleteDiscussionComment = (commentId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      comments: (t.comments ?? []).filter((c) => c.id !== commentId),
    }));
    showToast('Comment deleted');
  };

  const toggleReminderRead = (reminderId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      reminders: t.reminders.map((r) =>
        r.id === reminderId ? { ...r, isRead: !r.isRead } : r
      ),
    }));
  };

  const deleteReminder = (reminderId: string) => {
    mutateActiveTrip((t) => ({
      ...t,
      reminders: t.reminders.filter((r) => r.id !== reminderId),
    }));
    showToast('Reminder deleted');
  };

  const clearReminders = () => {
    mutateActiveTrip((t) => ({
      ...t,
      reminders: [],
    }));
    showToast('All reminders cleared');
  };

  const value: TroupeContextValue = {
    trips: visibleTrips,
    activeTrip,
    activeTripId,
    setActiveTripId,
    currentRole,
    currentMember,
    toggleRole,
    setRole: () => {},
    isAuthenticated,
    currentUserEmail,
    currentUserName,
    authUser,
    firebaseReady: isFirebaseConfigured,
    signInDemo,
    signOut,
    joinTripByCode,
    toast,
    showToast,
    createTrip,
    updateTripDetails,
    deleteTrip,
    addItineraryStop,
    updateItineraryStop,
    reorderItineraryStops,
    deleteItineraryStop,
    addSuggestion,
    addPoll,
    togglePollVote,
    votePollOption,
    togglePollDownvote,
    togglePollStatus,
    deletePoll,
    toggleVote,
    toggleDownvote,
    approveSuggestion,
    declineSuggestion,
    deleteSuggestion,
    markPaymentSubmitted,
    confirmPayment,
    rejectPayment,
    deletePayment,
    addExpense,
    updateExpense,
    deleteExpense,
    addPersonalExpense,
    updatePersonalExpense,
    deletePersonalExpense,
    settleMyExpenses,
    paySettlementInstallment,
    reopenSettlement,
    deleteSettlement,
    promoteMember,
    removeMember,
    inviteMember,
    updateCurrentProfile,
    addTask,
    updateTask,
    addTaskComment,
    cycleTaskStatus,
    deleteTask,
    addReminder,
    toggleReminderRead,
    deleteReminder,
    clearReminders,
    clearAnnouncement,
    toggleAnnouncementReaction,
    addAnnouncementComment,
    addDiscussionComment,
    deleteDiscussionComment,
  };

  return <TroupeContext.Provider value={value}>{children}</TroupeContext.Provider>;
};

export function useTroupe() {
  const ctx = useContext(TroupeContext);
  if (!ctx) throw new Error('useTroupe must be used inside TroupeProvider');
  return ctx;
}
