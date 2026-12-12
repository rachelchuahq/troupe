export type Role = 'admin' | 'member';

export type PaymentStatus = 'paid' | 'pending' | 'review' | 'overdue';

export interface Member {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
  emoji?: string;
  initials: string;
  initialsBg?: 'tertiary' | 'primary';
  joinedAt: string;
  paymentStatus: PaymentStatus;
  paymentNote: string;
  amountPaid: number;
  amountDue: number;
  totalShare: number;
  expenseBalance: number; // positive = owed to them, negative = they owe
}

export type StopCategory =
  | 'wake'
  | 'break'
  | 'food'
  | 'flight'
  | 'train'
  | 'bus'
  | 'ferry'
  | 'transit'
  | 'must_see'
  | 'activity'
  | 'free_time'
  | 'stay'
  | 'important';

export type TransitMode =
  | 'ferry'
  | 'van'
  | 'taxi'
  | 'bus'
  | 'train'
  | 'tuk_tuk'
  | 'walking';

export interface FlightBookingGroup {
  bookingRef: string;
  airline?: string;
  flightNumber?: string;
  fromDest?: string;
  toDest?: string;
  etd?: string;
  eta?: string;
  terminal?: string;
  gate?: string;
  seat?: string;
  baggage?: string;
  memberIds: string[];
}

export interface ItineraryStop {
  id: string;
  dayKey: string;
  dayLabel: string;
  timeLabel: string;
  title: string;
  location: string;
  category?: StopCategory;
  notes?: string;
  metaTag?: string;
  status: 'confirmed' | 'pending';
  locked?: boolean;
  addedByName: string;
  addedByRole: Role;
  addedByAvatar?: string;
  order: number;
  airline?: string;
  flightNumber?: string;
  fromCode?: string;
  fromCity?: string;
  toCode?: string;
  toCity?: string;
  stopType?: string;
  terminal?: string;
  gate?: string;
  seat?: string;
  baggage?: string;
  bookingRef?: string;
  flightBookings?: FlightBookingGroup[];
  memberQrCodes?: Record<string, string>;
  mutedReminders?: Record<string, string[]>;
  stayId?: string;
  stayAction?: 'check_in' | 'check_out';
  hotelName?: string;
  confirmationNumber?: string;
  bookingId?: string;
  leadGuest?: string;
  hotelAddress?: string;
  roomList?: string[];
  starRating?: number;
  hotelPhone?: string;
  hotelAmenities?: string[];
  roomAssignments?: { roomName: string; memberIds: string[] }[];
  checkoutChecklist?: string[];
  transitMode?: TransitMode;
  transitFrom?: string;
  transitTo?: string;
  transitDuration?: string;
  transitCost?: string;
  transitPickupTime?: string;
  transitPickupPoint?: string;
  transitDriverName?: string;
  transitDriverPhone?: string;
  transitRiderIds?: string[];
  transitAlertText?: string;
  transitInProgress?: boolean;
  foodMealType?: string;
  foodCuisines?: string[];
  foodPriceLevel?: string;
  foodMustTry?: string[];
  foodTableSize?: string;
  foodReservationStatus?: 'Reserved' | 'Walk-in' | 'Pending';
  foodDietaryNote?: string;
  foodAddress?: string;
  foodAlertText?: string;
  foodLikedCount?: number;
  foodDiningMemberIds?: string[];
}

export interface PollOption {
  id: string;
  label: string;
  votes: string[]; // member IDs who voted for this option
}

export interface Poll {
  id: string;
  question: string;
  description?: string;
  options?: PollOption[];
  createdById: string;
  createdByName: string;
  createdByAvatar?: string;
  createdAt: string;
  status: 'open' | 'closed';
  votes: string[]; // member IDs who voted up / yes
  downvotes?: string[]; // member IDs who voted down / no
}

export interface Suggestion {
  id: string;
  title: string;
  description: string;
  linkUrl: string;
  dayLabel: string;
  category: 'activity' | 'dining' | 'stay' | 'transport';
  status: 'pending' | 'approved' | 'declined';
  suggestedById: string;
  suggestedByName: string;
  suggestedByAvatar?: string;
  votes: string[]; // member IDs who voted up
  downvotes?: string[]; // member IDs who voted down
}

export interface PaymentItem {
  id: string;
  memberId: string;
  memberName: string;
  memberAvatar?: string;
  title: string;
  subtitle: string;
  dueDate: string;
  amount: number;
  status: PaymentStatus;
  receiptName?: string;
  receiptUrl?: string;
  submittedAt?: string;
  confirmedAt?: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  paidById: string;
  paidByName: string;
  splitMemberIds: string[];
  splitAmounts?: Record<string, number>;
  dateLabel: string;
  category:
    | 'flight'
    | 'accommodation'
    | 'dining'
    | 'transport'
    | 'shopping'
    | 'activities'
    | 'other'
    | 'groceries'
    | 'beach';
  status: 'pending' | 'paid';
  itineraryStopId?: string;
  itineraryStopTitle?: string;
  notes?: string;
}

export interface TaskComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  createdAt: string;
}

export interface ResponsibilityTask {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  assigneeName: string;
  assigneeAvatar?: string;
  dueDate: string;
  status: 'todo' | 'in_progress' | 'done';
  category: 'booking' | 'packing' | 'transport' | 'food';
  comments?: TaskComment[];
}

export interface ReminderItem {
  id: string;
  title: string;
  message: string;
  dateLabel: string;
  type: 'payment' | 'travel' | 'task';
  targetAudience: 'all' | 'admins' | 'unpaid';
  isRead: boolean;
}

export interface InstallmentRecord {
  id: string;
  amount: number;
  dateLabel: string;
  proofName?: string;
  proofDataUrl?: string;
}

export interface PersonalExpenseItem {
  id: string;
  memberId: string;
  title: string;
  amount: number;
  dateLabel: string;
  category: 'shopping' | 'food' | 'transport' | 'souvenirs' | 'other';
  itineraryStopTitle?: string;
  notes?: string;
}

export interface SettlementExpenseEntry {
  id: string;
  title: string;
  amount: number;
  dateLabel?: string;
}

export interface SettlementItem {
  id: string;
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  reason: string;
  totalAmount: number;
  paidAmount: number;
  installmentPlan?: number;
  installments: InstallmentRecord[];
  expenseHistory?: SettlementExpenseEntry[];
  status: 'pending' | 'in_progress' | 'paid';
}

export interface TripAnnouncement {
  id?: string;
  authorName: string;
  authorAvatar?: string;
  authorEmoji?: string;
  message: string;
  sentAt: string;
  reactions?: Record<string, string[]>;
  comments?: DiscussionComment[];
}

export interface DiscussionComment {
  id: string;
  suggestionId?: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  authorAvatar?: string;
  authorEmoji?: string;
  text: string;
  createdAt: string;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  dateRange: string;
  startDate: string;
  endDate: string;
  daysLeft: number;
  status: 'confirmed' | 'planning' | 'completed';
  coverImageUrl: string;
  inviteCode: string;
  hostId: string;
  hostName: string;
  ownerEmail?: string;
  memberEmails?: string[];
  totalExpected: number;
  announcement?: TripAnnouncement;
  announcements?: TripAnnouncement[];
  members: Member[];
  itinerary: ItineraryStop[];
  suggestions: Suggestion[];
  polls?: Poll[];
  payments: PaymentItem[];
  expenses: ExpenseItem[];
  personalExpenses: PersonalExpenseItem[];
  settlements: SettlementItem[];
  responsibilities: ResponsibilityTask[];
  reminders: ReminderItem[];
  comments?: DiscussionComment[];
}
