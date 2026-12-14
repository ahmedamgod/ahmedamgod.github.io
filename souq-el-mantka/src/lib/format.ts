import type { OrderStatus } from './types';

type Tr = (ar: string, en: string) => string;

export function money(n: number | string | null | undefined, lang: 'ar' | 'en' = 'ar') {
  const v = Number(n ?? 0);
  const s = v.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return lang === 'ar' ? `${s} ج.م` : `EGP ${s}`;
}
export function num(n: number | string | null | undefined, lang: 'ar' | 'en' = 'ar') {
  return Number(n ?? 0).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG');
}
export function dateTime(s: string | null | undefined, lang: 'ar' | 'en' = 'ar') {
  if (!s) return '—';
  return new Date(s).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}
export function timeOnly(s: string | null | undefined, lang: 'ar' | 'en' = 'ar') {
  if (!s) return '—';
  return new Date(s).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
export function duration(sec: number, lang: 'ar' | 'en' = 'ar') {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60), r = s % 60, h = Math.floor(m / 60);
  if (h > 0) return lang === 'ar' ? `${h}س ${m % 60}د` : `${h}h ${m % 60}m`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
export function timeAgo(s: string, tr: Tr) {
  const sec = (Date.now() - new Date(s).getTime()) / 1000;
  if (sec < 60) return tr('الآن', 'just now');
  if (sec < 3600) return tr(`منذ ${Math.floor(sec / 60)} د`, `${Math.floor(sec / 60)}m ago`);
  if (sec < 86400) return tr(`منذ ${Math.floor(sec / 3600)} س`, `${Math.floor(sec / 3600)}h ago`);
  return tr(`منذ ${Math.floor(sec / 86400)} يوم`, `${Math.floor(sec / 86400)}d ago`);
}

export const STATUS_FLOW: OrderStatus[] = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED'];

export function statusLabel(s: OrderStatus, tr: Tr) {
  const m: Record<OrderStatus, [string, string]> = {
    AWAITING_PAYMENT: ['في انتظار الدفع', 'Awaiting payment'],
    PENDING: ['في انتظار المحل', 'Waiting for shop'],
    ESCALATED: ['قيد المتابعة', 'Escalated'],
    ACCEPTED: ['تم القبول', 'Accepted'],
    REJECTED: ['مرفوض', 'Rejected'],
    PREPARING: ['جاري التجهيز', 'Preparing'],
    READY: ['جاهز', 'Ready'],
    OUT_FOR_DELIVERY: ['في الطريق', 'Out for delivery'],
    COMPLETED: ['تم التسليم', 'Delivered'],
    CANCELLED: ['ملغي', 'Cancelled'],
  };
  return tr(...m[s]);
}
export function statusTone(s: OrderStatus): 'warn' | 'danger' | 'ok' | 'info' | 'muted' {
  if (s === 'PENDING' || s === 'AWAITING_PAYMENT') return 'warn';
  if (s === 'ESCALATED' || s === 'REJECTED') return 'danger';
  if (s === 'COMPLETED') return 'ok';
  if (s === 'CANCELLED') return 'muted';
  return 'info';
}

/** Egyptian mobile → canonical international digits (2010xxxxxxxx). */
export function normalizePhone(input: string) {
  let d = (input || '').replace(/[^\d]/g, '');
  d = d.replace(/^00/, '');
  if (d.startsWith('01') && d.length === 11) d = '2' + d;
  if (d.startsWith('1') && d.length === 10) d = '20' + d;
  return d;
}
export const isValidEgMobile = (p: string) => /^201[0125]\d{8}$/.test(normalizePhone(p));
export const localPhone = (p: string | null | undefined) => (p ? p.replace(/^20/, '0') : '');
export const telHref = (p: string) => `tel:+${normalizePhone(p)}`;
export const waHref = (p: string, text = '') => `https://wa.me/${normalizePhone(p)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

const ERRORS: Record<string, [string, string]> = {
  AUTH_REQUIRED: ['لازم تسجل دخول الأول', 'Please sign in first'],
  ACCOUNT_SUSPENDED: ['الحساب موقوف. تواصل مع الدعم', 'Account suspended. Contact support'],
  FORBIDDEN_ADMIN_ONLY: ['الصلاحية للمدير فقط', 'Admins only'],
  FORBIDDEN_SUPPORT_ONLY: ['الصلاحية لفريق المتابعة فقط', 'Support staff only'],
  FORBIDDEN_SUPERVISOR_ONLY: ['الصلاحية للمشرف فقط', 'Supervisors only'],
  SHOP_UNAVAILABLE: ['المحل غير متاح حالياً', 'Shop is not available'],
  SHOP_CLOSED: ['المحل مقفول دلوقتي', 'The shop is closed now'],
  CANNOT_ORDER_FROM_OWN_SHOP: ['مينفعش تطلب من محلك', 'You cannot order from your own shop'],
  DELIVERY_NOT_OFFERED: ['المحل مش بيوصّل', 'This shop does not deliver'],
  PICKUP_NOT_OFFERED: ['المحل مش بيقدم استلام من المحل', 'Pickup not offered'],
  DELIVERY_ADDRESS_REQUIRED: ['اكتب عنوان التوصيل', 'Delivery address is required'],
  CART_EMPTY: ['السلة فاضية', 'Cart is empty'],
  INVALID_QUANTITY: ['كمية غير صحيحة', 'Invalid quantity'],
  PRODUCT_UNAVAILABLE: ['منتج غير متوفر', 'A product is unavailable'],
  PRODUCT_NOT_IN_SHOP: ['منتج غير موجود في المحل', 'Product not in this shop'],
  INSUFFICIENT_STOCK: ['الكمية المطلوبة أكبر من المتاح', 'Not enough stock'],
  BELOW_MIN_ORDER: ['الطلب أقل من الحد الأدنى للمحل', 'Below the shop minimum order'],
  COUPON_INVALID: ['كود الخصم غير صالح', 'Invalid coupon'],
  COUPON_EXHAUSTED: ['كود الخصم خلص', 'Coupon fully used'],
  COUPON_MIN_ORDER: ['الطلب أقل من الحد الأدنى للكوبون', 'Below coupon minimum'],
  COUPON_ALREADY_USED: ['استخدمت الكود ده قبل كده', 'Coupon already used'],
  TOO_MANY_OPEN_ORDERS: ['عندك طلبات كتير مستنية تأكيد', 'Too many unconfirmed orders'],
  PROFILE_PHONE_REQUIRED: ['أضف رقم موبايلك في حسابك', 'Add your phone number first'],
  MERCHANT_CONTACT_ADMIN: ['عندك محل مسجل — كلم الإدارة علشان نقفل المحل وبعدين نمسح الحساب', 'You have a shop — contact the admin to close it first'],
  STAFF_CONTACT_ADMIN: ['حسابات الطيارين والموظفين بتتمسح عن طريق الإدارة', 'Courier/staff accounts are removed by the admin'],
  HAS_OPEN_ORDERS: ['عندك طلب لسه شغال — استنى لما يخلص أو الغيه الأول', 'You have an open order — wait for it to finish or cancel it'],
  PASSWORD_TOO_SHORT: ['كلمة السر لازم 8 حروف/أرقام على الأقل', 'Password must be at least 8 characters'],
  PROFILE_NAME_REQUIRED: ['أضف اسمك في حسابك', 'Add your name in your profile'],
  ORDER_NOT_FOUND: ['الطلب غير موجود', 'Order not found'],
  ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL: ['المحل أكد الطلب ومينفعش يتلغي', 'Order already confirmed; cannot cancel'],
  INVALID_TRANSITION: ['تغيير الحالة غير مسموح', 'Status change not allowed'],
  REJECT_REASON_REQUIRED: ['اكتب سبب الرفض', 'Rejection reason required'],
  CANCEL_REASON_REQUIRED: ['اكتب سبب الإلغاء', 'Cancel reason required'],
  ORDER_LOCKED_BY: ['الطلب مع موظف تاني', 'Order is being handled by'],
  CLAIM_ORDER_FIRST: ['استلم الطلب الأول (تولي المتابعة)', 'Claim the order first'],
  ESCALATION_ALREADY_RESOLVED: ['الطلب اتحل خلاص', 'Already resolved'],
  CUSTOMER_CANCEL_REQUEST_NOT_RECORDED: ['لازم تسجل مكالمة "العميل طلب الإلغاء" الأول', 'Record a "customer requested cancel" call first'],
  FORBIDDEN_CANCEL_PERMISSION: ['معندكش صلاحية الإلغاء', 'No cancel permission'],
  ALREADY_MERCHANT: ['أنت مسجل كتاجر بالفعل', 'Already registered as merchant'],
  RECEIPT_NOT_YET: ['الطلب لسه موصلكش', 'The order has not reached you yet'],
  LOCATION_REQUIRED: ['حدد موقعك على الخريطة علشان نحسب سعر التوصيل', 'Set your location so we can price the delivery'],
  PLAN_PRODUCT_LIMIT: ['وصلت للحد الأقصى للمنتجات في باقتك', 'Plan product limit reached'],
  REVIEW_ONLY_COMPLETED_ORDERS: ['التقييم بعد استلام الطلب فقط', 'Review completed orders only'],
  INVALID_TIMERS: ['التوقيتات غير صحيحة: التذكير < التصعيد < المشرف', 'Invalid timers: reminder < escalation < supervisor'],
  NOTHING_DUE: ['مفيش عمولات مستحقة', 'Nothing due'],
  FORBIDDEN_FIELD: ['مش مسموح تعدل الحقل ده', 'Not allowed to change this field'],
  'Invalid login credentials': ['رقم الموبايل أو كلمة السر غلط', 'Wrong phone or password'],
  'User already registered': ['الرقم ده متسجل قبل كده — سجل دخول', 'This number is already registered'],
  INVALID_IMAGE: ['ملف صورة غير صالح', 'Invalid image'],
  IMAGE_TOO_LARGE: ['الصورة كبيرة جداً', 'Image too large'],
  'Failed to fetch': ['مفيش اتصال بالإنترنت أو بالسيرفر', 'Network error'],
  'schema cache': ['الميزة دي محتاجة تحديث لقاعدة البيانات من الإدارة. جرّب تاني بعد شوية.', 'This feature needs a server update by the admin. Please try again later.'],
  'does not exist': ['الميزة دي محتاجة تحديث لقاعدة البيانات من الإدارة. جرّب تاني بعد شوية.', 'This feature needs a server update by the admin. Please try again later.'],
  'permission denied': ['معندكش صلاحية للعملية دي', 'Permission denied'],
  'row-level security': ['معندكش صلاحية للعملية دي', 'Permission denied'],
  'JWT expired': ['انتهت الجلسة، سجّل دخول تاني', 'Session expired, please sign in again'],
  POST_DAILY_LIMIT: ['وصلت للحد الأقصى للمنشورات النهارده (10)', 'Daily post limit reached (10)'],
  COMMENT_RATE_LIMIT: ['تعليقات كتير في وقت قصير، استنى شوية', 'Too many comments, slow down'],
  SHOP_NOT_APPROVED: ['المحل لسه مستني موافقة الإدارة', 'Shop awaiting approval'],
  POST_NOT_FOUND: ['المنشور مش موجود', 'Post not found'],
  PLATFORM_COURIER_HANDLES_DELIVERY: ['الطلب ده توصيل سوق المنطقة: الطيار هو اللي بيستلمه ويسلّمه', 'Platform courier handles this delivery'],
  NOT_PLATFORM_DELIVERY: ['الطلب ده مش توصيل سوق المنطقة', 'Not a platform delivery order'],
  ORDER_NOT_READY_FOR_COURIER: ['الطلب لازم يكون المحل قبله الأول', 'The shop must accept the order first'],
  COURIER_NOT_ACTIVE: ['الطيار ده مش نشط', 'Courier is not active'],
  FORBIDDEN_COURIER_ONLY: ['الصفحة دي للطيارين بس', 'Couriers only'],
  ORDER_NOT_AWAITING_PAYMENT: ['الطلب مش مستني دفع', 'Order is not awaiting payment'],
  REFERENCE_REQUIRED: ['اكتب رقم التحويل', 'Transfer reference required'],
  REASON_REQUIRED: ['اكتب السبب', 'Reason required'],
  INVALID_AMOUNT: ['المبلغ غير صحيح', 'Invalid amount'],
  SHOP_HAS_ORDERS: ['المحل ده عليه طلبات، فمينفعش يتمسح علشان سجل المبيعات والعمولات. تقدر توقفه نهائياً بدل الحذف.', 'This shop has orders and cannot be deleted (sales history). Suspend it instead.'],
  CONFIRM_NAME_MISMATCH: ['الاسم اللي كتبته مش مطابق لاسم المحل', 'The name does not match the shop name'],
};

export function errorMessage(e: unknown, tr: Tr) {
  const raw = e instanceof Error ? e.message : String(e);
  for (const key of Object.keys(ERRORS)) {
    if (raw.includes(key)) {
      const extra = raw.split(':').slice(1).join(':').trim();
      const base = tr(...ERRORS[key]);
      return key === 'ORDER_LOCKED_BY' || key === 'INSUFFICIENT_STOCK' || key === 'BELOW_MIN_ORDER' || key === 'PLAN_PRODUCT_LIMIT'
        ? `${base}${extra ? ` (${extra})` : ''}` : base;
    }
  }
  return raw;
}

export const uuid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
