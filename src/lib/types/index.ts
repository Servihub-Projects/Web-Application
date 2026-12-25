export type UserRole = 'CLIENT' | 'PROVIDER' | 'ADMIN';

export type BookingStatus =
  | 'PROPOSAL_SENT' // provider → client: awaiting the client's review of a proposal
  | 'PENDING' // client → provider: hire request awaiting the provider's response
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED_PENDING_CONFIRMATION'
  | 'COMPLETED'
  | 'DECLINED' // provider declined a hire request, or client rejected a proposal
  | 'CANCELLED'
  | 'DISPUTED';

/** Who initiated the booking — determines which side acts next while it is open. */
export type BookingInitiator = 'CLIENT' | 'PROVIDER';

export type ServiceCategory =
  | 'Electrical'
  | 'Plumbing'
  | 'Carpentry'
  | 'Painting'
  | 'Masonry'
  | 'Interior Design'
  | 'Landscaping'
  | 'Cleaning'
  | 'Security'
  | 'HVAC'
  | 'Roofing'
  | 'Tiling';

export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR' | 'GHS';

export type NotificationType =
  | 'BOOKING_REQUEST'
  | 'BOOKING_ACCEPTED'
  | 'BOOKING_DECLINED'
  | 'BOOKING_COMPLETED'
  | 'BOOKING_UPDATE'
  | 'BOOKING_DISPUTED'
  | 'NEW_MESSAGE'
  | 'JOB_REVIEW'
  | 'SYSTEM';

export type JobUrgency = 'FLEXIBLE' | 'WITHIN_WEEK' | 'URGENT';

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface JobRequestFilters {
  category?: ServiceCategory;
  location?: string;
  urgency?: JobUrgency;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ServiceFilters {
  category?: ServiceCategory;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

export type MarketplacePlacementKind = 'ORGANIC' | 'SPONSORED' | 'BOOSTED' | 'BANNER';

export interface MarketplacePlacement {
  kind: MarketplacePlacementKind;
  slot: number;
  source: 'organic' | 'promotion';
  campaignId?: string;
  trackingKey?: string;
  priority?: number;
}

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  avatar?: string;
  bio?: string;
  yearsOfExperience?: number;
  rating?: number;
  reviewCount?: number;
  hourlyRate?: number;
  skills?: string[];
  location?: string;
  preferredCurrency: CurrencyCode;
  isVerified: boolean;
  providerDetailsCompleted?: boolean;
  createdAt: string;
}

export interface Service {
  id: string;
  providerId: string;
  title: string;
  description: string;
  category: ServiceCategory;
  price: number;
  priceType: 'FIXED' | 'HOURLY';
  rating: number;
  reviewCount: number;
  deliveryTime: number;
  tags: string[];
  isActive: boolean;
  createdAt: string;
}

export interface Booking {
  id: string;
  serviceId: string;
  clientId: string;
  providerId: string;
  status: BookingStatus;
  /** Which side opened the booking. Drives whose action is pending while open. */
  initiatedBy: BookingInitiator;
  totalAmount: number;
  platformFee: number;
  description: string;
  /** Provider's pitch when this booking originated as a proposal to a job request. */
  proposalMessage?: string;
  /** Set when a proposal is sent in response to a client's job request. */
  jobRequestId?: string;
  startDate: string;
  completionDate?: string;
  cancelledAt?: string;
  cancelledReason?: string;
  /** Earliest day the booking completes by itself, while it awaits the client's confirmation. */
  autoCompletesAt?: string;
  disputedAt?: string;
  disputeReason?: string;
  createdAt: string;
}

export interface MessageAttachment {
  name: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface Message {
  id: string;
  senderId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
  /** Title of the booking this message is about, if the sender chose one. */
  bookingTitle?: string;
  attachment?: MessageAttachment;
}

export interface MessagePage {
  messages: Message[];
  hasMore: boolean;
}

export type ChatPartner = Pick<User, 'id' | 'name' | 'avatar' | 'role'>;

export interface ConversationSummary {
  id: string;
  otherUser: ChatPartner;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface Chat extends MessagePage {
  /** Null until the first message is sent. */
  conversationId: string | null;
  otherUser: ChatPartner;
  bookings: { id: string; title: string }[];
  /** The booking new messages are about, unless the user picks another. */
  bookingId: string | null;
}

export interface Inbox {
  notifications: Notification[];
  unreadMessages: number;
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface JobRequest {
  id: string;
  clientId: string;
  title: string;
  description: string;
  category: ServiceCategory;
  budgetMin: number;
  budgetMax: number;
  location: string;
  urgency: JobUrgency;
  status: 'OPEN' | 'ASSIGNED' | 'COMPLETED' | 'CLOSED';
  createdAt: string;
  updatedAt: string;
}

export interface DashboardMetrics {
  totalBookings: number;
  activeBookings: number;
  completedJobs?: number;
  totalSpent?: number;
  totalEarned?: number;
  averageRating?: number;
  completionRate?: number;
  monthlyEarnings?: number;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar?: string;
  bio?: string;
  yearsOfExperience?: number;
  hourlyRate?: number;
  skills?: string[];
  preferredCurrency: CurrencyCode;
  location?: string;
  providerDetailsCompleted?: boolean;
}

export interface UploadedImage {
  id: string;
  url?: string;
}

export interface PortfolioProject {
  id: string;
  title: string;
  description: string;
  category: ServiceCategory | null;
  location: string | null;
  completedOn: string | null;
  images: (UploadedImage & { altText: string | null })[];
}

export interface ProviderReview {
  id: string;
  rating: number;
  comment: string | null;
  reviewer: string;
  createdAt: string;
}

export interface PublicProvider {
  id: string;
  name: string;
  avatar?: string;
  bio: string | null;
  yearsOfExperience: number | null;
  hourlyRate: number | null;
  skills: string[];
  location: string | null;
  isVerified: boolean;
  rating: number | null;
  reviewCount: number;
  createdAt: string;
  services: Pick<Service, 'id' | 'title' | 'description' | 'category' | 'price' | 'priceType'>[];
  projects: PortfolioProject[];
}

export interface ServiceWithProvider extends Service {
  provider: Pick<User, 'id' | 'name' | 'avatar' | 'rating' | 'reviewCount' | 'isVerified'> & { location: string | null };
  placement?: MarketplacePlacement;
}

export interface BookingWithDetails extends Booking {
  service: Pick<Service, 'id' | 'title' | 'category'>;
  client?: Pick<User, 'id' | 'name' | 'avatar'>;
  provider?: Pick<User, 'id' | 'name' | 'avatar' | 'rating' | 'reviewCount' | 'isVerified'> & {
    yearsOfExperience: number | null;
  };
  /** Stars the client gave, once reviewed. */
  reviewRating?: number;
  /** Title of the originating job request, when this booking is a proposal. */
  jobRequestTitle?: string;
}

export interface DisputedBooking extends BookingWithDetails {
  clientEmail: string;
  providerEmail: string;
  /** What the client asked for: the job's description, or the direct hire request. */
  requestedWork: string;
  /** Only messages the client or provider labelled as about this booking. */
  messages: Message[];
}

export type BookingActionResult =
  | { success: true }
  | { success: false; error: string };

export interface JobRequestWithClient extends JobRequest {
  client: Pick<User, 'id' | 'name' | 'avatar' | 'isVerified' | 'location'>;
  /** The viewing provider's own position on this job. */
  hasOpenProposal: boolean;
  proposalsLeft: number;
}

export interface ClientJob extends JobRequest {
  proposalCount: number;
  openProposalCount: number;
}
