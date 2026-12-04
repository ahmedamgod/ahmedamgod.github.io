export type Role = 'customer' | 'merchant' | 'support' | 'super_admin' | 'courier';
export type OrderStatus =
  | 'AWAITING_PAYMENT' | 'PENDING' | 'ESCALATED' | 'ACCEPTED' | 'REJECTED' | 'PREPARING'
  | 'READY' | 'OUT_FOR_DELIVERY' | 'COMPLETED' | 'CANCELLED';
export type Approval = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface Profile {
  id: string; full_name: string; phone: string | null; email: string | null; avatar_url: string | null;
  city_id: number | null; neighborhood_id: number | null; address_text: string | null;
  lat: number | null; lng: number | null; locale: 'ar' | 'en'; is_suspended: boolean;
  refusal_count?: number; requires_prepayment?: boolean;
}
export interface Category { id: number; slug: string; name_ar: string; name_en: string; icon: string; color: string; sort_order: number; is_active: boolean }
export interface City { id: number; name_ar: string; name_en: string; governorate_ar: string; governorate_en: string; lat: number | null; lng: number | null; is_active: boolean }
export interface Neighborhood { id: number; city_id: number; name_ar: string; name_en: string; lat: number | null; lng: number | null; is_active: boolean }
export type DayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';
export type WorkingHours = Partial<Record<DayKey, { open: string; close: string; closed?: boolean }>>;
export interface Shop {
  delivery_base_km?: number; delivery_per_km?: number;
  id: string; merchant_id: string; category_id: number; name: string; name_en: string | null; description: string | null;
  logo_url: string | null; cover_url: string | null; gallery: string[]; phone: string; whatsapp: string | null;
  city_id: number; neighborhood_id: number | null; address: string; lat: number | null; lng: number | null;
  working_hours: WorkingHours; is_open: boolean; offers_delivery: boolean; offers_pickup: boolean;
  delivery_fee: number; min_order: number; delivery_radius_km: number; status: Approval; status_reason: string | null;
  commission_rate: number | null; is_featured: boolean; featured_until: string | null; rating_avg: number; rating_count: number;
  created_at: string; is_open_now?: boolean; prep_minutes?: number | null; delivery_mode?: 'self' | 'platform'; product_layout?: 'grid' | 'list';
}
export interface NearbyShop {
  id: string; name: string; name_en: string | null; description: string | null; logo_url: string | null; cover_url: string | null;
  category_id: number; city_id: number; neighborhood_id: number | null; address: string; phone: string;
  lat: number | null; lng: number | null; rating_avg: number; rating_count: number; offers_delivery: boolean; offers_pickup: boolean;
  delivery_fee: number; min_order: number; is_featured: boolean; open_now: boolean; distance_km: number | null;
  delivery_from?: boolean;
}
export interface Product {
  id: string; shop_id: string; name: string; name_en: string | null; description: string | null; price: number;
  compare_at_price: number | null; unit: string; is_available: boolean; is_sponsored: boolean; sponsored_until: string | null;
  sort_order: number; is_deleted: boolean; created_at: string;
  section_id?: string | null;
  product_images?: { id: number; url: string; sort_order: number }[];
  product_option_groups?: OptionGroup[];
  inventory?: { quantity: number | null; low_stock_threshold: number } | null;
}
export interface Order {
  id: string; order_number: number; customer_id: string; shop_id: string; status: OrderStatus; fulfillment: 'delivery' | 'pickup';
  subtotal: number; discount: number; delivery_fee: number; total: number; customer_name: string; customer_phone: string;
  delivery_address: string | null; delivery_lat: number | null; delivery_lng: number | null; notes: string | null;
  created_at: string; reminder_sent_at: string | null; escalated_at: string | null; responded_at: string | null;
  accepted_at: string | null; completed_at: string | null; cancelled_at: string | null; cancel_reason: string | null;
  reject_reason: string | null; cancelled_by_role: string | null; supervisor_notified_at: string | null; updated_at: string;
  prep_minutes?: number | null; estimated_ready_at?: string | null; delivery_km?: number | null;
  handed_over_at?: string | null; handed_over_by?: 'merchant' | 'courier' | null; receipt_disputed_at?: string | null;
  receipt_dispute_note?: string | null; receipt_confirmed_by?: 'customer' | 'auto' | 'admin' | null;
  delivery_mode?: 'self' | 'platform'; payment_status?: string; prepay_reference?: string | null; courier_id?: string | null;
  courier_assigned_at?: string | null; picked_up_at?: string | null; delivered_at?: string | null; courier_fee?: number | null;
  courier_paid_shop?: number | null; courier_collected?: number | null; refused?: boolean;
  shops?: { id: string; name: string; phone: string; logo_url: string | null; whatsapp: string | null; address: string };
  order_items?: OrderItem[];
}
export interface OrderItem { id: number; product_id: string; product_name: string; unit_price: number; quantity: number; line_total: number; options_text?: string | null }
export interface ProductOption { id: string; group_id: string; name: string; name_en: string | null; price_delta: number; is_available: boolean; sort_order: number }
export interface OptionGroup { id: string; product_id: string; name: string; name_en: string | null; type: 'single' | 'multi'; required: boolean; max_select: number | null; sort_order: number; product_options?: ProductOption[] }
export interface MenuSection { id: string; shop_id: string; name: string; name_en: string | null; sort_order: number }
export interface Notification {
  id: number; user_id: string; type: string; title: string; body: string; order_id: string | null;
  data: Record<string, unknown>; priority: 'normal' | 'high' | 'critical'; is_read: boolean; created_at: string;
}
export interface Timers { reminder_seconds: number; escalation_seconds: number; supervisor_seconds: number; lock_minutes: number }
