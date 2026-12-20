export type UserRole = 'supplier' | 'ngo' | 'buyer';

export type FoodCategory = 'cooked' | 'packaged' | 'bakery' | 'produce' | 'other';

export type ListingKind = 'free' | 'discount';

export type DonationStatus = 'available' | 'accepted' | 'completed' | 'cancelled';

export type WorkflowStage =
  | 'listed'
  | 'matched'
  | 'accepted'
  | 'collected'
  | 'distributed'
  | 'cancelled';

export type NotificationKind =
  | 'info'
  | 'greeting'
  | 'thanks'
  | 'warning'
  | 'rating'
  | 'report'
  | 'workflow';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string | null;
  org_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  privacy_accepted_at: string | null;
  privacy_version: string | null;
  banned: boolean;
  warnings: number;
  fake_reports: number;
  rating_avg: number;
  rating_count: number;
  created_at: string;
}

export interface SupplierRating {
  id: string;
  rating: number;
  cnt: number;
}

export interface AiFoodSummary {
  title?: string;
  category?: FoodCategory;
  estimated_servings?: number;
  estimated_weight_kg?: number;
  freshness_note?: string;
  dietary?: string;
  safety_notes?: string;
  confidence?: string;
  model?: string;
}

export interface Donation {
  id: string;
  donor_id: string;
  donor_name: string | null;
  title: string;
  category: FoodCategory;
  servings: number;
  weight_kg: number | null;
  notes: string | null;
  address: string;
  lat: number | null;
  lng: number | null;
  best_before: string;
  kind: ListingKind;
  orig_price: number | null;
  price: number | null;
  left_qty: number | null;
  status: DonationStatus;
  workflow_stage: WorkflowStage;
  pickup_code: string | null;
  matched_ngo_ids: string[] | null;
  ai_food_summary: AiFoodSummary | null;
  photo_thumb: string | null;
  accepted_by: string | null;
  ngo_name: string | null;
  ngo_phone: string | null;
  accepted_at: string | null;
  collected_at: string | null;
  completed_at: string | null;
  people_served: number | null;
  waste_kg: number | null;
  created_at: string;
  _km?: number | null;
  _r?: SupplierRating;
}

export interface WorkflowEvent {
  id: string;
  donation_id: string;
  actor_id: string | null;
  stage: string;
  message: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface Order {
  id: string;
  donation_id: string;
  buyer_id: string;
  buyer_name: string | null;
  buyer_phone: string | null;
  qty: number;
  unit_price: number;
  total: number;
  fee: number;
  status: 'reserved' | 'completed' | 'cancelled';
  created_at: string;
  completed_at: string | null;
  donations?: {
    title: string;
    address: string;
    lat: number | null;
    lng: number | null;
    donor_name: string | null;
  } | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  donation_id: string | null;
  kind: NotificationKind;
  title: string;
  body: string | null;
  read: boolean;
  created_at: string;
}

export interface ImpactRow {
  bucket: string;
  pickups: number;
  meals: number;
  people: number;
  kg: number;
  amount: number;
}

export interface PlatformTotals {
  pickups: number;
  meals: number;
  people: number;
  kg: number;
}

export interface NearbyNgo {
  id: string;
  org_name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  dist_km: number | null;
  completed_pickups: number;
  match_score?: number;
}

export interface FeedbackSummary {
  rating?: number;
  report?: 'open' | 'upheld' | 'dismissed';
}

export interface RatingEntry {
  stars: number;
  rater_name: string | null;
  created_at: string;
  donations?: { title: string } | { title: string }[] | null;
}

export interface AdminOverview {
  users: number;
  suppliers: number;
  ngos: number;
  buyers: number;
  banned: number;
  live: number;
  listings: number;
  orders: number;
  open_reports: number;
  ratings: number;
  workflow_events?: number;
}

export interface AdminReport {
  id: string;
  created_at: string;
  status: 'open' | 'upheld' | 'dismissed';
  reason: string;
  admin_note: string | null;
  reporter_id: string;
  reporter_name: string;
  reporter_role: string;
  supplier_id: string;
  supplier_name: string;
  supplier_warnings: number;
  reporter_fakes: number;
  food: string;
  donor_name: string;
}

export interface AdminUser {
  id: string;
  role: UserRole;
  full_name: string | null;
  org_name: string | null;
  email: string | null;
  phone: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  banned: boolean;
  warnings: number;
  fake_reports: number;
  rating_avg: number;
  rating_count: number;
  created_at: string;
}
