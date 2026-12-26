import type {
  AppRole,
  AuditLog,
  Coupon,
  CustomerAddress,
  DeliveryAssignment,
  DeliveryLocation,
  DeliveryPartner,
  DeliveryPartnerDocument,
  LedgerTransaction,
  MenuAddon,
  MenuCategory,
  MenuItem,
  MenuItemVariant,
  NotificationItem,
  Order,
  OrderStatus,
  PartnerPayout,
  PaymentMethod,
  PaymentRecord,
  PlatformSettingsMap,
  Profile,
  PromotionalBanner,
  RefundRecord,
  Restaurant,
  RestaurantBranch,
  RestaurantDocument,
  RestaurantSettlement,
  RestaurantStaff,
  Review,
  SubscriptionPlan,
  SupportTicket,
  UserRoleRow,
} from '../types/database.ts';
import { calculatePriceBreakdown } from '../domain/pricing.ts';
import { canTransitionOrder } from '../domain/stateMachine.ts';
import { selectDispatchCandidate } from '../domain/dispatch.ts';

const STORAGE_KEY = 'zestroute_platform_db_v1';
const CHANNEL_NAME = 'zestroute_realtime_sync_v1';

export interface LocalDatabaseState {
  profiles: Profile[];
  user_roles: UserRoleRow[];
  addresses: CustomerAddress[];
  restaurants: Restaurant[];
  branches: RestaurantBranch[];
  restaurant_documents: RestaurantDocument[];
  restaurant_staff: RestaurantStaff[];
  menu_categories: MenuCategory[];
  menu_items: MenuItem[];
  menu_variants: MenuItemVariant[];
  menu_addons: MenuAddon[];
  orders: Order[];
  delivery_partners: DeliveryPartner[];
  partner_documents: DeliveryPartnerDocument[];
  delivery_assignments: DeliveryAssignment[];
  delivery_locations: DeliveryLocation[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  transactions: LedgerTransaction[];
  restaurant_settlements: RestaurantSettlement[];
  partner_payouts: PartnerPayout[];
  coupons: Coupon[];
  reviews: Review[];
  favorites: Array<{ id: string; user_id: string; restaurant_id: string | null; menu_item_id: string | null }>;
  notifications: NotificationItem[];
  support_tickets: SupportTicket[];
  subscriptions: SubscriptionPlan[];
  banners: PromotionalBanner[];
  settings: PlatformSettingsMap;
  audit_logs: AuditLog[];
  passwords: Record<string, string>;
}

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'zr-' + Math.random().toString(36).slice(2, 11) + '-' + Date.now().toString(36);

function nowIso(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString();
}

export function createSeedState(): LocalDatabaseState {
  const custId = '00000000-0000-4000-8000-000000000101';
  const restOwnerId = '00000000-0000-4000-8000-000000000201';
  const partnerUserId = '00000000-0000-4000-8000-000000000301';
  const adminId = '00000000-0000-4000-8000-000000000401';

  const rest1Id = '11111111-1111-4111-8111-111111111101';
  const rest2Id = '11111111-1111-4111-8111-111111111102';
  const rest3Id = '11111111-1111-4111-8111-111111111103';
  const partner1Id = '22222222-2222-4222-8222-222222222201';

  const cat1 = '33333333-3333-4333-8333-333333333301';
  const cat2 = '33333333-3333-4333-8333-333333333302';
  const cat3 = '33333333-3333-4333-8333-333333333303';
  const cat4 = '33333333-3333-4333-8333-333333333304';

  const item1 = '44444444-4444-4444-8444-444444444401';
  const item2 = '44444444-4444-4444-8444-444444444402';
  const item3 = '44444444-4444-4444-8444-444444444403';
  const item4 = '44444444-4444-4444-8444-444444444404';
  const item5 = '44444444-4444-4444-8444-444444444405';
  const item6 = '44444444-4444-4444-8444-444444444406';

  return {
    profiles: [
      {
        id: custId,
        full_name: 'Aarav Mehta',
        email: 'customer@zestroute.in',
        phone: '+919876543210',
        avatar_url: null,
        status: 'active',
        wallet_balance: 250,
        reward_points: 420,
        referral_code: 'AARAV50',
        referred_by: null,
        notification_preferences: { push: true, sms: true, email: true, marketing: false },
        created_at: nowIso(-86400000 * 30),
        updated_at: nowIso(),
      },
      {
        id: restOwnerId,
        full_name: 'Kavya Nair',
        email: 'owner@zestroute.in',
        phone: '+919876543220',
        avatar_url: null,
        status: 'active',
        wallet_balance: 0,
        reward_points: 0,
        referral_code: 'KAVYA99',
        referred_by: null,
        notification_preferences: { push: true, sms: true, email: true, marketing: false },
        created_at: nowIso(-86400000 * 45),
        updated_at: nowIso(),
      },
      {
        id: partnerUserId,
        full_name: 'Rohan Kulkarni',
        email: 'partner@zestroute.in',
        phone: '+919876543230',
        avatar_url: null,
        status: 'active',
        wallet_balance: 0,
        reward_points: 0,
        referral_code: 'ROHAN10',
        referred_by: null,
        notification_preferences: { push: true, sms: true, email: true, marketing: false },
        created_at: nowIso(-86400000 * 20),
        updated_at: nowIso(),
      },
      {
        id: adminId,
        full_name: 'Siddharth Rao',
        email: 'admin@zestroute.in',
        phone: '+919876543240',
        avatar_url: null,
        status: 'active',
        wallet_balance: 0,
        reward_points: 0,
        referral_code: 'ZRADMIN',
        referred_by: null,
        notification_preferences: { push: true, sms: true, email: true, marketing: false },
        created_at: nowIso(-86400000 * 90),
        updated_at: nowIso(),
      },
    ],
    passwords: {
      'customer@zestroute.in': 'ZestCustomer#2026',
      'owner@zestroute.in': 'ZestOwner#2026',
      'partner@zestroute.in': 'ZestPartner#2026',
      'admin@zestroute.in': 'ZestAdmin#2026',
    },
    user_roles: [
      { id: uid(), user_id: custId, role: 'customer', is_active: true, created_at: nowIso() },
      { id: uid(), user_id: restOwnerId, role: 'restaurant_owner', is_active: true, created_at: nowIso() },
      { id: uid(), user_id: partnerUserId, role: 'delivery_partner', is_active: true, created_at: nowIso() },
      { id: uid(), user_id: adminId, role: 'super_admin', is_active: true, created_at: nowIso() },
    ],
    addresses: [
      {
        id: '55555555-5555-4555-8555-555555555501',
        user_id: custId,
        label: 'Home',
        address_line1: '42, 12th Main Road, Indiranagar',
        address_line2: 'Apt 3B, Banyan Courtyard',
        landmark: 'Near Metro Station',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        latitude: 12.9784,
        longitude: 77.6408,
        delivery_instructions: 'Ring bell once, leave at door if contactless',
        is_default: true,
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        user_id: custId,
        label: 'Work',
        address_line1: '90 Feet Road, Koramangala 4th Block',
        address_line2: 'Tower B, Floor 5',
        landmark: 'Opposite BDA Complex',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560034',
        latitude: 12.9352,
        longitude: 77.6245,
        delivery_instructions: 'Call on arrival at reception',
        is_default: false,
      },
    ],
    restaurants: [
      {
        id: rest1Id,
        owner_id: restOwnerId,
        name: 'Saffron Ember Kitchen',
        slug: 'saffron-ember-kitchen',
        description: 'Slow-cooked North Indian curries, charcoal kebabs, and artisanal dum biryanis.',
        cuisines: ['North Indian', 'Biryani', 'Kebabs', 'Mughlai'],
        phone: '+918041234567',
        email: 'kitchen@saffronember.in',
        cover_image_url: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1000&q=80',
        logo_url: null,
        address_line1: '100 Feet Road, HAL 2nd Stage, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        latitude: 12.9716,
        longitude: 77.6412,
        fssai_license_number: '11223344556677',
        pan_number: 'ABCDE1234F',
        gst_number: '29ABCDE1234F1Z5',
        bank_account_holder: 'Saffron Ember Hospitality LLP',
        bank_account_number_last4: '8842',
        bank_ifsc: 'HDFC0000123',
        commission_rate: 18,
        min_order_amount: 149,
        avg_prep_time_mins: 22,
        packaging_fee: 18,
        is_pure_veg: false,
        is_open: true,
        is_temporarily_closed: false,
        is_active: true,
        verification_status: 'approved',
        rejection_reason: null,
        rating_avg: 4.6,
        rating_count: 1420,
        operating_hours: { mon: '11:00-23:30', tue: '11:00-23:30', wed: '11:00-23:30', thu: '11:00-23:30', fri: '11:00-23:59', sat: '11:00-23:59', sun: '11:00-23:30' },
        created_at: nowIso(-86400000 * 40),
      },
      {
        id: rest2Id,
        owner_id: restOwnerId,
        name: 'Verdant Bowl Co.',
        slug: 'verdant-bowl-co',
        description: 'Wholesome grain bowls, cold-pressed smoothies, and wood-fired sourdough flatbreads.',
        cuisines: ['Healthy', 'Salads', 'Continental', 'Pure Veg'],
        phone: '+918041234888',
        email: 'hello@verdantbowl.in',
        cover_image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=80',
        logo_url: null,
        address_line1: '80 Feet Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        latitude: 12.9752,
        longitude: 77.6485,
        fssai_license_number: '22334455667788',
        pan_number: 'FGHIJ5678K',
        gst_number: '29FGHIJ5678K1Z2',
        bank_account_holder: 'Verdant Foods Pvt Ltd',
        bank_account_number_last4: '4419',
        bank_ifsc: 'ICIC0000456',
        commission_rate: 16,
        min_order_amount: 129,
        avg_prep_time_mins: 18,
        packaging_fee: 15,
        is_pure_veg: true,
        is_open: true,
        is_temporarily_closed: false,
        is_active: true,
        verification_status: 'approved',
        rejection_reason: null,
        rating_avg: 4.8,
        rating_count: 890,
        operating_hours: { mon: '08:30-22:30', tue: '08:30-22:30', wed: '08:30-22:30', thu: '08:30-22:30', fri: '08:30-23:00', sat: '08:30-23:00', sun: '09:00-22:30' },
        created_at: nowIso(-86400000 * 35),
      },
      {
        id: rest3Id,
        owner_id: restOwnerId,
        name: 'Osaka Ramen & Bao',
        slug: 'osaka-ramen-bao',
        description: '18-hour slow-simmered tonkotsu & miso ramen, steamed baos, and crispy gyoza.',
        cuisines: ['Japanese', 'Asian', 'Ramen', 'Sushi'],
        phone: '+918041234999',
        email: 'orders@osakaramen.in',
        cover_image_url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1000&q=80',
        logo_url: null,
        address_line1: '1st Cross, Koramangala 5th Block',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560095',
        latitude: 12.9344,
        longitude: 77.6192,
        fssai_license_number: '33445566778899',
        pan_number: 'LMNOP9012Q',
        gst_number: null,
        bank_account_holder: 'Osaka Culinary Ventures',
        bank_account_number_last4: '7710',
        bank_ifsc: 'SBIN0000789',
        commission_rate: 20,
        min_order_amount: 199,
        avg_prep_time_mins: 26,
        packaging_fee: 20,
        is_pure_veg: false,
        is_open: true,
        is_temporarily_closed: false,
        is_active: true,
        verification_status: 'approved',
        rejection_reason: null,
        rating_avg: 4.5,
        rating_count: 640,
        operating_hours: { mon: '12:00-23:00', tue: '12:00-23:00', wed: '12:00-23:00', thu: '12:00-23:00', fri: '12:00-23:30', sat: '12:00-23:30', sun: '12:00-23:00' },
        created_at: nowIso(-86400000 * 25),
      },
    ],
    branches: [
      {
        id: uid(),
        restaurant_id: rest1Id,
        branch_name: 'Indiranagar Flagship',
        phone: '+918041234567',
        address_line1: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        latitude: 12.9716,
        longitude: 77.6412,
        delivery_radius_km: 8,
        is_open: true,
        holiday_dates: [],
      },
    ],
    restaurant_documents: [
      {
        id: uid(),
        restaurant_id: rest1Id,
        document_type: 'fssai',
        document_number: '11223344556677',
        file_path: 'kyc/saffron-fssai.pdf',
        verification_status: 'approved',
        reviewer_notes: 'Verified against FSSAI registry',
        created_at: nowIso(-86400000 * 39),
      },
    ],
    restaurant_staff: [
      {
        id: uid(),
        restaurant_id: rest1Id,
        branch_id: null,
        user_id: restOwnerId,
        staff_name: 'Kavya Nair',
        staff_email: 'owner@zestroute.in',
        staff_role: 'manager',
        permissions: { manage_orders: true, manage_menu: true, view_earnings: true },
        is_active: true,
      },
    ],
    menu_categories: [
      { id: cat1, restaurant_id: rest1Id, name: 'Signature Biryanis', description: 'Cooked on slow dum with aged basmati', sort_order: 1, is_active: true },
      { id: cat2, restaurant_id: rest1Id, name: 'Charcoal Kebabs & Curries', description: 'Tandoor grilled & rich gravies', sort_order: 2, is_active: true },
      { id: cat3, restaurant_id: rest2Id, name: 'Harvest Bowls', description: 'Balanced macro bowls', sort_order: 1, is_active: true },
      { id: cat4, restaurant_id: rest3Id, name: 'Artisan Ramen', description: 'Hand-pulled noodles & rich broth', sort_order: 1, is_active: true },
    ],
    menu_items: [
      {
        id: item1,
        restaurant_id: rest1Id,
        category_id: cat1,
        name: 'Royal Hyderabadi Chicken Dum Biryani',
        description: 'Saffron-infused basmati rice layered with spiced chicken, caramelized onions, and mint raita.',
        image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80',
        price: 349,
        discounted_price: 299,
        dietary_type: 'non_veg',
        is_bestseller: true,
        is_combo: false,
        is_available: true,
        in_stock: true,
        prep_time_mins: 20,
        spice_level: 'medium',
      },
      {
        id: item2,
        restaurant_id: rest1Id,
        category_id: cat1,
        name: 'Subz Zafrani Paneer Biryani',
        description: 'Chargrilled malai paneer cubes & seasonal vegetables steamed with saffron basmati.',
        image_url: 'https://images.unsplash.com/photo-1642821373181-696a54913e93?auto=format&fit=crop&w=800&q=80',
        price: 289,
        discounted_price: null,
        dietary_type: 'veg',
        is_bestseller: true,
        is_combo: false,
        is_available: true,
        in_stock: true,
        prep_time_mins: 18,
        spice_level: 'mild',
      },
      {
        id: item3,
        restaurant_id: rest1Id,
        category_id: cat2,
        name: 'Smoked Butter Chicken & Garlic Naan Combo',
        description: 'Velvety tomato makhani gravy with charcoal tikka & two buttered garlic naans.',
        image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80',
        price: 389,
        discounted_price: 349,
        dietary_type: 'non_veg',
        is_bestseller: false,
        is_combo: true,
        is_available: true,
        in_stock: true,
        prep_time_mins: 22,
        spice_level: 'mild',
      },
      {
        id: item4,
        restaurant_id: rest2Id,
        category_id: cat3,
        name: 'Mediterranean Quinoa & Avocado Bowl',
        description: 'Herbed quinoa, charred broccoli, hummus, avocado slices & tahini citrus dressing.',
        image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
        price: 295,
        discounted_price: 259,
        dietary_type: 'veg',
        is_bestseller: true,
        is_combo: false,
        is_available: true,
        in_stock: true,
        prep_time_mins: 15,
        spice_level: 'mild',
      },
      {
        id: item5,
        restaurant_id: rest2Id,
        category_id: cat3,
        name: 'Truffle Mushroom Sourdough Flatbread',
        description: 'Crisp wood-fired sourdough topped with roasted cremini, mozzarella & truffle oil.',
        image_url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80',
        price: 325,
        discounted_price: null,
        dietary_type: 'veg',
        is_bestseller: false,
        is_combo: false,
        is_available: true,
        in_stock: true,
        prep_time_mins: 18,
        spice_level: 'mild',
      },
      {
        id: item6,
        restaurant_id: rest3Id,
        category_id: cat4,
        name: 'Spicy Miso Chashu Ramen',
        description: 'Rich red miso broth, ajitama egg, bamboo shoots, nori & flame-seared chashu.',
        image_url: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?auto=format&fit=crop&w=800&q=80',
        price: 420,
        discounted_price: 379,
        dietary_type: 'non_veg',
        is_bestseller: true,
        is_combo: false,
        is_available: true,
        in_stock: true,
        prep_time_mins: 24,
        spice_level: 'hot',
      },
    ],
    menu_variants: [
      { id: '66666666-6666-4666-8666-666666666601', menu_item_id: item1, name: 'Regular (Serves 1)', price_delta: 0, is_default: true, is_available: true },
      { id: '66666666-6666-4666-8666-666666666602', menu_item_id: item1, name: 'Handi Jumbo (Serves 2)', price_delta: 220, is_default: false, is_available: true },
      { id: '66666666-6666-4666-8666-666666666603', menu_item_id: item4, name: 'Regular Bowl', price_delta: 0, is_default: true, is_available: true },
      { id: '66666666-6666-4666-8666-666666666604', menu_item_id: item4, name: 'Protein Boost (+Tofu)', price_delta: 75, is_default: false, is_available: true },
    ],
    menu_addons: [
      { id: '77777777-7777-4777-8777-777777777701', menu_item_id: item1, name: 'Extra Burani Raita', price: 35, dietary_type: 'veg', max_quantity: 2, is_available: true },
      { id: '77777777-7777-4777-8777-777777777702', menu_item_id: item1, name: 'Double Boiled Egg', price: 45, dietary_type: 'egg', max_quantity: 2, is_available: true },
      { id: '77777777-7777-4777-8777-777777777703', menu_item_id: item4, name: 'Extra Hass Avocado', price: 65, dietary_type: 'veg', max_quantity: 1, is_available: true },
    ],
    orders: [], // NEVER seed fake orders! All orders are created through real checkout.
    delivery_partners: [
      {
        id: partner1Id,
        user_id: partnerUserId,
        full_name: 'Rohan Kulkarni',
        phone: '+919876543230',
        vehicle_type: 'ev_bike',
        vehicle_number: 'KA-03-EV-4821',
        driving_license_number: 'KA0320200019283',
        bank_account_holder: 'Rohan Kulkarni',
        bank_account_number_last4: '5512',
        bank_ifsc: 'HDFC0000456',
        verification_status: 'approved',
        rejection_reason: null,
        is_online: true,
        is_suspended: false,
        max_concurrent_orders: 2,
        active_orders_count: 0,
        rating_avg: 4.9,
        rating_count: 312,
        total_deliveries: 312,
        acceptance_rate: 96.5,
        created_at: nowIso(-86400000 * 20),
      },
    ],
    partner_documents: [
      {
        id: uid(),
        partner_id: partner1Id,
        document_type: 'driving_license',
        document_number: 'KA0320200019283',
        file_path: 'kyc/rohan-dl.jpg',
        verification_status: 'approved',
        reviewer_notes: 'Valid until 2038',
        expires_at: '2038-05-10',
        created_at: nowIso(-86400000 * 19),
      },
    ],
    delivery_assignments: [],
    delivery_locations: [
      {
        id: uid(),
        partner_id: partner1Id,
        order_id: null,
        latitude: 12.9738,
        longitude: 77.6382,
        heading: 45,
        speed_kmh: 0,
        recorded_at: nowIso(),
      },
    ],
    payments: [],
    refunds: [],
    transactions: [],
    restaurant_settlements: [],
    partner_payouts: [],
    coupons: [
      {
        id: uid(),
        code: 'WELCOME50',
        title: '50% Off First Order',
        description: 'Get 50% off up to Rs.120 on your first ZestRoute order',
        discount_type: 'percentage',
        discount_value: 50,
        max_discount: 120,
        min_order_amount: 199,
        restaurant_id: null,
        first_order_only: true,
        usage_limit_per_user: 1,
        used_count: 0,
        valid_from: nowIso(-86400000),
        valid_until: nowIso(86400000 * 180),
        is_active: true,
      },
      {
        id: uid(),
        code: 'ZEST75',
        title: 'Flat Rs.75 Off',
        description: 'Save Rs.75 on orders above Rs.349',
        discount_type: 'flat',
        discount_value: 75,
        max_discount: 75,
        min_order_amount: 349,
        restaurant_id: null,
        first_order_only: false,
        usage_limit_per_user: 5,
        used_count: 0,
        valid_from: nowIso(-86400000),
        valid_until: nowIso(86400000 * 180),
        is_active: true,
      },
    ],
    reviews: [
      {
        id: uid(),
        order_id: '00000000-0000-4000-8000-000000009991',
        customer_id: custId,
        customer_name: 'Neha S.',
        restaurant_id: rest1Id,
        partner_id: partner1Id,
        food_rating: 5,
        delivery_rating: 5,
        comment: 'Aromatic dum biryani arrived piping hot in spill-proof packaging.',
        photo_urls: [],
        restaurant_reply: 'Thank you Neha! Looking forward to serving you again.',
        created_at: nowIso(-86400000 * 2),
      },
    ],
    favorites: [
      { id: uid(), user_id: custId, restaurant_id: rest1Id, menu_item_id: null },
    ],
    notifications: [],
    support_tickets: [],
    subscriptions: [],
    banners: [
      {
        id: uid(),
        title: 'Chef-Crafted Cravings, Delivered Hot',
        subtitle: 'Flat Rs.75 off above Rs.349 with code ZEST75',
        image_url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
        cta_text: 'Use ZEST75',
        coupon_code: 'ZEST75',
        sort_order: 1,
        is_active: true,
      },
      {
        id: uid(),
        title: 'Fresh Harvest Bowls under 20 Mins',
        subtitle: 'Zero delivery fee on orders above Rs.499',
        image_url: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80',
        cta_text: 'Explore Bowls',
        coupon_code: 'WELCOME50',
        sort_order: 2,
        is_active: true,
      },
    ],
    settings: {
      delivery_fee_rules: {
        base_fee: 29,
        base_distance_km: 3,
        per_km_fee: 9,
        free_delivery_above: 499,
        max_delivery_radius_km: 12,
      },
      platform_fees: {
        customer_platform_fee: 7,
        gst_rate_pct: 5,
        default_restaurant_commission_pct: 18,
        surge_multiplier: 1.0,
        surge_active: false,
      },
      dispatch_config: {
        offer_timeout_seconds: 45,
        max_radius_km: 10,
        max_concurrent_orders: 2,
        fresh_location_minutes: 60,
        auto_dispatch_enabled: true,
      },
      payment_methods: {
        upi: true,
        card: true,
        netbanking: true,
        wallet: true,
        cod: true,
        zest_wallet: true,
      },
      partner_pay_rules: {
        base_pickup_pay: 22,
        per_km_pay: 8,
        rain_incentive: 15,
        peak_hour_bonus: 20,
      },
      cancellation_policy: {
        free_cancel_window_seconds: 60,
        post_accept_fee_pct: 50,
      },
      serviceable_cities: ['Bengaluru', 'Mumbai', 'Hyderabad', 'Pune', 'Delhi NCR'],
    },
    audit_logs: [],
  };
}

class LocalSyncStore {
  private memoryFallback: LocalDatabaseState | null = null;
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      (this.channel as unknown as { unref?: () => void }).unref?.();
      this.channel.onmessage = () => {
        this.notifyLocalListeners();
      };
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) this.notifyLocalListeners();
      });
    }
  }

  private notifyLocalListeners() {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  read(): LocalDatabaseState {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          return JSON.parse(raw) as LocalDatabaseState;
        }
        const seeded = createSeedState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      } catch {
        // Fallback for restricted storage contexts
      }
    }
    if (!this.memoryFallback) {
      this.memoryFallback = createSeedState();
    }
    return this.memoryFallback;
  }

  write(next: LocalDatabaseState) {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
    this.memoryFallback = next;
    this.channel?.postMessage({ updatedAt: Date.now() });
    this.notifyLocalListeners();
  }

  update(mutator: (draft: LocalDatabaseState) => void): LocalDatabaseState {
    const state = this.read();
    const cloned = structuredClone(state);
    mutator(cloned);
    this.write(cloned);
    return cloned;
  }

  reset() {
    const fresh = createSeedState();
    this.write(fresh);
    return fresh;
  }

  createOrder(params: {
    idempotency_key: string;
    customer_id: string;
    restaurant_id: string;
    address_id: string;
    payment_method: PaymentMethod;
    coupon_code?: string | null;
    tip_amount?: number;
    use_wallet?: boolean;
    delivery_instructions?: string | null;
    contactless_delivery?: boolean;
    is_scheduled?: boolean;
    scheduled_for?: string | null;
    items: Array<{
      menu_item_id: string;
      variant_id?: string | null;
      addon_ids: string[];
      quantity: number;
      special_instructions?: string | null;
    }>;
  }) {
    const db = this.read();
    const replay = db.orders.find((o) => o.idempotency_key === params.idempotency_key);
    if (replay) return { order: replay, idempotent_replay: true };

    const restaurant = db.restaurants.find((r) => r.id === params.restaurant_id);
    if (!restaurant || restaurant.verification_status !== 'approved' || !restaurant.is_active) {
      throw new Error('Restaurant is unavailable');
    }
    if (!restaurant.is_open || restaurant.is_temporarily_closed) {
      throw new Error('Restaurant is currently closed');
    }
    const address = db.addresses.find((a) => a.id === params.address_id && a.user_id === params.customer_id);
    if (!address) throw new Error('Delivery address not found');

    const profile = db.profiles.find((p) => p.id === params.customer_id);
    if (!profile || profile.status === 'suspended') throw new Error('Account unavailable');

    const calcItems: Array<{ unitPrice: number; addonsTotal: number; quantity: number }> = [];
    const orderItems: NonNullable<Order['items']> = [];
    const orderId = uid();

    for (const reqItem of params.items) {
      const mi = db.menu_items.find((m) => m.id === reqItem.menu_item_id && m.restaurant_id === restaurant.id);
      if (!mi || !mi.is_available || !mi.in_stock) throw new Error('Selected dish is out of stock');

      const base = mi.discounted_price ?? mi.price;
      let variantDelta = 0;
      let variantName: string | null = null;
      if (reqItem.variant_id) {
        const v = db.menu_variants.find((mv) => mv.id === reqItem.variant_id && mv.menu_item_id === mi.id);
        if (!v) throw new Error('Invalid dish variant');
        variantDelta = v.price_delta;
        variantName = v.name;
      }

      const addonsSnap: Array<{ id: string; name: string; price: number }> = [];
      let addonsTotal = 0;
      for (const aid of reqItem.addon_ids) {
        const ad = db.menu_addons.find((ma) => ma.id === aid && ma.menu_item_id === mi.id);
        if (!ad) throw new Error('Invalid add-on');
        addonsTotal += ad.price;
        addonsSnap.push({ id: ad.id, name: ad.name, price: ad.price });
      }

      const unitPrice = Number((base + variantDelta).toFixed(2));
      const lineTotal = Number(((unitPrice + addonsTotal) * reqItem.quantity).toFixed(2));
      calcItems.push({ unitPrice, addonsTotal, quantity: reqItem.quantity });
      orderItems.push({
        id: uid(),
        order_id: orderId,
        menu_item_id: mi.id,
        item_name: mi.name,
        dietary_type: mi.dietary_type,
        variant_name: variantName,
        addons_snapshot: addonsSnap,
        unit_price: unitPrice,
        addons_total: addonsTotal,
        quantity: reqItem.quantity,
        line_total: lineTotal,
        special_instructions: reqItem.special_instructions ?? null,
      });
    }

    const coupon = params.coupon_code
      ? db.coupons.find((c) => c.code.toUpperCase() === params.coupon_code!.trim().toUpperCase() && c.is_active) ?? null
      : null;

    if (params.coupon_code && !coupon) throw new Error('Invalid or inactive coupon code');

    const hasActivePass = db.subscriptions.some((s) => s.user_id === profile.id && s.status === 'active');

    const breakdown = calculatePriceBreakdown({
      items: calcItems,
      restaurant,
      customerCoords: { latitude: address.latitude, longitude: address.longitude },
      settings: db.settings,
      coupon,
      tipAmount: params.tip_amount ?? 0,
      useWallet: params.use_wallet ?? false,
      walletBalance: profile.wallet_balance,
      hasActivePass,
    });

    if (breakdown.itemSubtotal < restaurant.min_order_amount) {
      throw new Error(`Minimum order amount is Rs.${restaurant.min_order_amount}`);
    }
    if (breakdown.distanceKm > db.settings.delivery_fee_rules.max_delivery_radius_km) {
      throw new Error(`Outside ${db.settings.delivery_fee_rules.max_delivery_radius_km} km delivery radius`);
    }

    const isCodOrZero = params.payment_method === 'cod' || breakdown.totalAmount === 0;
    const initialStatus: OrderStatus = isCodOrZero ? 'placed' : 'pending_payment';
    const orderNumber = 'ZR-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

    const newOrder: Order = {
      id: orderId,
      order_number: orderNumber,
      idempotency_key: params.idempotency_key,
      customer_id: profile.id,
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      branch_id: null,
      delivery_partner_id: null,
      status: initialStatus,
      payment_method: params.payment_method,
      is_paid: breakdown.totalAmount === 0,
      is_scheduled: params.is_scheduled ?? false,
      scheduled_for: params.scheduled_for ?? null,
      is_group_order: false,
      delivery_address_snapshot: address,
      delivery_instructions: params.delivery_instructions ?? address.delivery_instructions,
      contactless_delivery: params.contactless_delivery ?? false,
      coupon_code: coupon?.code ?? null,
      item_subtotal: breakdown.itemSubtotal,
      packaging_fee: breakdown.packagingFee,
      delivery_fee: breakdown.deliveryFee,
      platform_fee: breakdown.platformFee,
      tax_amount: breakdown.taxAmount,
      discount_amount: breakdown.discountAmount,
      tip_amount: breakdown.tipAmount,
      wallet_used: breakdown.walletUsed,
      total_amount: breakdown.totalAmount,
      commission_rate_snapshot: restaurant.commission_rate,
      platform_commission_amount: breakdown.platformCommissionAmount,
      restaurant_net_earning: breakdown.restaurantNetEarning,
      partner_earning_amount: breakdown.partnerEarningAmount,
      distance_km: breakdown.distanceKm,
      estimated_prep_mins: restaurant.avg_prep_time_mins,
      estimated_delivery_at: nowIso((restaurant.avg_prep_time_mins + Math.ceil(breakdown.distanceKm * 4)) * 60000),
      pickup_otp: String(Math.floor(1000 + Math.random() * 9000)),
      delivery_otp: String(Math.floor(1000 + Math.random() * 9000)),
      rejection_reason: null,
      cancellation_reason: null,
      placed_at: isCodOrZero ? nowIso() : null,
      accepted_at: null,
      ready_at: null,
      picked_up_at: null,
      delivered_at: null,
      created_at: nowIso(),
      items: orderItems,
      history: [
        {
          id: uid(),
          order_id: orderId,
          from_status: null,
          to_status: initialStatus,
          changed_by: profile.id,
          actor_role: 'customer',
          note: isCodOrZero ? 'Order placed (COD / Wallet)' : 'Awaiting payment verification',
          created_at: nowIso(),
        },
      ],
    };

    this.update((draft) => {
      if (breakdown.walletUsed > 0) {
        const prof = draft.profiles.find((p) => p.id === profile.id);
        if (prof) prof.wallet_balance = Number((prof.wallet_balance - breakdown.walletUsed).toFixed(2));
        draft.transactions.unshift({
          id: uid(),
          order_id: orderId,
          user_id: profile.id,
          restaurant_id: null,
          partner_id: null,
          tx_type: 'wallet_debit',
          direction: 'debit',
          amount: breakdown.walletUsed,
          currency: 'INR',
          reference_id: orderNumber,
          description: `Wallet balance applied to ${orderNumber}`,
          created_at: nowIso(),
        });
      }
      if (coupon) {
        const c = draft.coupons.find((cp) => cp.id === coupon.id);
        if (c) c.used_count += 1;
      }
      draft.orders.unshift(newOrder);
      draft.payments.unshift({
        id: uid(),
        order_id: orderId,
        customer_id: profile.id,
        gateway: isCodOrZero ? 'cod' : 'razorpay',
        gateway_order_id: isCodOrZero ? null : 'order_local_' + uid().slice(0, 8),
        gateway_payment_id: null,
        method: params.payment_method,
        amount: breakdown.totalAmount,
        currency: 'INR',
        status: breakdown.totalAmount === 0 ? 'captured' : 'created',
        failure_reason: null,
        verified_at: breakdown.totalAmount === 0 ? nowIso() : null,
        created_at: nowIso(),
      });
      if (isCodOrZero) {
        draft.notifications.unshift({
          id: uid(),
          user_id: restaurant.owner_id,
          title: `New Order ${orderNumber}`,
          body: `Rs.${breakdown.totalAmount} · ${orderItems.length} item(s) waiting for acceptance`,
          category: 'order',
          action_url: '/orders',
          is_read: false,
          created_at: nowIso(),
        });
      }
    });

    return { order: newOrder, idempotent_replay: false };
  }

  verifyPayment(params: { order_id: string; simulate_outcome: 'captured' | 'failed'; failure_reason?: string }) {
    let updatedOrder: Order | undefined;
    this.update((draft) => {
      const order = draft.orders.find((o) => o.id === params.order_id);
      const payment = draft.payments.find((p) => p.order_id === params.order_id);
      if (!order || !payment) throw new Error('Order or payment not found');

      if (params.simulate_outcome === 'failed') {
        payment.status = 'failed';
        payment.failure_reason = params.failure_reason ?? 'Payment declined by issuing bank';
        order.status = 'payment_failed';
        order.history?.push({
          id: uid(),
          order_id: order.id,
          from_status: 'pending_payment',
          to_status: 'payment_failed',
          changed_by: order.customer_id,
          actor_role: 'customer',
          note: payment.failure_reason,
          created_at: nowIso(),
        });
        updatedOrder = order;
        return;
      }

      if (order.is_paid) {
        updatedOrder = order;
        return;
      }

      const gatewayPaymentId = 'pay_zr_' + uid().slice(0, 10);
      payment.status = 'captured';
      payment.gateway_payment_id = gatewayPaymentId;
      payment.verified_at = nowIso();

      order.is_paid = true;
      order.status = 'placed';
      order.placed_at = nowIso();
      order.history?.push({
        id: uid(),
        order_id: order.id,
        from_status: 'pending_payment',
        to_status: 'placed',
        changed_by: order.customer_id,
        actor_role: 'customer',
        note: 'Backend payment verification succeeded',
        created_at: nowIso(),
      });

      draft.transactions.unshift({
        id: uid(),
        order_id: order.id,
        user_id: order.customer_id,
        restaurant_id: null,
        partner_id: null,
        tx_type: 'order_payment',
        direction: 'credit',
        amount: order.total_amount,
        currency: 'INR',
        reference_id: gatewayPaymentId,
        description: `Payment captured for ${order.order_number}`,
        created_at: nowIso(),
      });

      const rest = draft.restaurants.find((r) => r.id === order.restaurant_id);
      if (rest) {
        draft.notifications.unshift({
          id: uid(),
          user_id: rest.owner_id,
          title: `New Paid Order ${order.order_number}`,
          body: `Rs.${order.total_amount} · Tap to accept and start preparing`,
          category: 'order',
          action_url: '/orders',
          is_read: false,
          created_at: nowIso(),
        });
      }
      updatedOrder = order;
    });
    return updatedOrder!;
  }

  dispatchOrder(orderId: string, manualPartnerId?: string) {
    let assignment: DeliveryAssignment | null = null;
    this.update((draft) => {
      const order = draft.orders.find((o) => o.id === orderId);
      const rest = draft.restaurants.find((r) => r.id === order?.restaurant_id);
      if (!order || !rest) throw new Error('Order not found');

      // Expire timed out offers
      for (const a of draft.delivery_assignments) {
        if (a.order_id === orderId && a.status === 'offered' && new Date(a.expires_at).getTime() < Date.now()) {
          a.status = 'timed_out';
        }
      }

      const latestLocations = new Map<string, DeliveryLocation>();
      for (const loc of draft.delivery_locations) {
        const existing = latestLocations.get(loc.partner_id);
        if (!existing || new Date(loc.recorded_at).getTime() > new Date(existing.recorded_at).getTime()) {
          latestLocations.set(loc.partner_id, loc);
        }
      }

      let partnerId = manualPartnerId;
      let distKm = 0;

      if (!partnerId) {
        const candidate = selectDispatchCandidate({
          restaurant: rest,
          partners: draft.delivery_partners,
          latestLocations,
          priorAssignments: draft.delivery_assignments.filter((a) => a.order_id === orderId),
          maxRadiusKm: draft.settings.dispatch_config.max_radius_km,
          freshMinutes: draft.settings.dispatch_config.fresh_location_minutes,
        });
        if (!candidate) return;
        partnerId = candidate.partner.id;
        distKm = candidate.distanceToRestaurantKm;
      }

      const partner = draft.delivery_partners.find((p) => p.id === partnerId);
      if (!partner) throw new Error('Selected delivery partner not found');

      assignment = {
        id: uid(),
        order_id: orderId,
        partner_id: partner.id,
        status: 'offered',
        distance_to_restaurant_km: distKm,
        estimated_earning: order.partner_earning_amount,
        assigned_by: manualPartnerId ? 'admin_manual' : 'auto_dispatch',
        rejection_reason: null,
        offered_at: nowIso(),
        expires_at: nowIso(draft.settings.dispatch_config.offer_timeout_seconds * 1000),
        responded_at: null,
        completed_at: null,
      };
      draft.delivery_assignments.unshift(assignment);

      draft.notifications.unshift({
        id: uid(),
        user_id: partner.user_id,
        title: `Delivery Offer · ${order.order_number}`,
        body: `Pickup at ${rest.name} · Earn Rs.${order.partner_earning_amount}`,
        category: 'dispatch',
        action_url: '/',
        is_read: false,
        created_at: nowIso(),
      });
    });

    return { dispatched: Boolean(assignment), assignment, unassigned_alert: !assignment };
  }

  respondDispatch(assignmentId: string, partnerId: string, action: 'accept' | 'reject' | 'timeout', reason?: string) {
    let orderId = '';
    this.update((draft) => {
      const assignment = draft.delivery_assignments.find((a) => a.id === assignmentId && a.partner_id === partnerId);
      if (!assignment) throw new Error('Assignment not found');
      if (assignment.status !== 'offered') throw new Error(`Assignment already ${assignment.status}`);

      orderId = assignment.order_id;
      const partner = draft.delivery_partners.find((p) => p.id === partnerId);
      const order = draft.orders.find((o) => o.id === assignment.order_id);
      if (!partner || !order) throw new Error('Partner or order missing');

      if (action === 'accept') {
        assignment.status = 'accepted';
        assignment.responded_at = nowIso();
        order.delivery_partner_id = partner.id;
        partner.active_orders_count += 1;
        draft.notifications.unshift({
          id: uid(),
          user_id: order.customer_id,
          title: `Delivery Partner Assigned`,
          body: `${partner.full_name ?? 'Partner'} is heading to pick up your order ${order.order_number}`,
          category: 'order',
          action_url: `/orders/${order.id}`,
          is_read: false,
          created_at: nowIso(),
        });
      } else {
        assignment.status = action === 'timeout' ? 'timed_out' : 'rejected';
        assignment.rejection_reason = reason ?? (action === 'timeout' ? 'Offer timed out' : 'Partner declined');
        assignment.responded_at = nowIso();
      }
    });

    if (action !== 'accept' && orderId) {
      this.dispatchOrder(orderId);
    }
  }

  updateOrderStatus(params: {
    order_id: string;
    to_status: OrderStatus;
    actor_id: string;
    actor_role: AppRole;
    otp?: string;
    reason?: string;
    estimated_prep_mins?: number;
  }) {
    let resultOrder: Order | undefined;
    this.update((draft) => {
      const order = draft.orders.find((o) => o.id === params.order_id);
      if (!order) throw new Error('Order not found');
      if (!canTransitionOrder(order.status, params.to_status)) {
        throw new Error(`Cannot transition order from ${order.status} to ${params.to_status}`);
      }

      const isAdmin = params.actor_role === 'admin' || params.actor_role === 'super_admin';
      if (params.to_status === 'picked_up' && !isAdmin && params.otp !== order.pickup_otp) {
        throw new Error('Invalid pickup OTP. Check with the restaurant.');
      }
      if (params.to_status === 'delivered' && !isAdmin && params.otp !== order.delivery_otp) {
        throw new Error('Invalid customer delivery OTP.');
      }

      const prev = order.status;
      order.status = params.to_status;

      if (params.to_status === 'accepted') {
        order.accepted_at = nowIso();
        if (params.estimated_prep_mins) order.estimated_prep_mins = params.estimated_prep_mins;
      }
      if (params.to_status === 'rejected') order.rejection_reason = params.reason ?? 'Unable to fulfill';
      if (params.to_status === 'ready_for_pickup') order.ready_at = nowIso();
      if (params.to_status === 'picked_up') order.picked_up_at = nowIso();
      if (params.to_status === 'cancelled') {
        order.cancellation_reason = params.reason ?? 'Cancelled';
      }
      if (params.to_status === 'delivered') {
        order.delivered_at = nowIso();
        order.is_paid = true;

        draft.transactions.unshift(
          {
            id: uid(),
            order_id: order.id,
            user_id: null,
            restaurant_id: order.restaurant_id,
            partner_id: null,
            tx_type: 'platform_commission',
            direction: 'credit',
            amount: order.platform_commission_amount,
            currency: 'INR',
            reference_id: order.order_number,
            description: `Platform commission (${order.commission_rate_snapshot}%) for ${order.order_number}`,
            created_at: nowIso(),
          },
          {
            id: uid(),
            order_id: order.id,
            user_id: null,
            restaurant_id: order.restaurant_id,
            partner_id: null,
            tx_type: 'restaurant_earning',
            direction: 'credit',
            amount: order.restaurant_net_earning,
            currency: 'INR',
            reference_id: order.order_number,
            description: `Net restaurant earnings for ${order.order_number}`,
            created_at: nowIso(),
          }
        );

        if (order.delivery_partner_id) {
          draft.transactions.unshift({
            id: uid(),
            order_id: order.id,
            user_id: null,
            restaurant_id: null,
            partner_id: order.delivery_partner_id,
            tx_type: 'delivery_earning',
            direction: 'credit',
            amount: order.partner_earning_amount,
            currency: 'INR',
            reference_id: order.order_number,
            description: `Delivery pay + tip for ${order.order_number}`,
            created_at: nowIso(),
          });

          const partner = draft.delivery_partners.find((p) => p.id === order.delivery_partner_id);
          if (partner) {
            partner.active_orders_count = Math.max(0, partner.active_orders_count - 1);
            partner.total_deliveries += 1;
          }
          const activeAssign = draft.delivery_assignments.find(
            (a) => a.order_id === order.id && a.partner_id === order.delivery_partner_id && a.status === 'accepted'
          );
          if (activeAssign) {
            activeAssign.status = 'completed';
            activeAssign.completed_at = nowIso();
          }
        }

        const cust = draft.profiles.find((p) => p.id === order.customer_id);
        if (cust) cust.reward_points += Math.max(5, Math.floor(order.total_amount / 20));
      }

      order.history?.push({
        id: uid(),
        order_id: order.id,
        from_status: prev,
        to_status: params.to_status,
        changed_by: params.actor_id,
        actor_role: params.actor_role,
        note: params.reason ?? `Status updated to ${params.to_status.replace(/_/g, ' ')}`,
        created_at: nowIso(),
      });

      draft.notifications.unshift({
        id: uid(),
        user_id: order.customer_id,
        title: `Order ${order.order_number} · ${params.to_status.replace(/_/g, ' ').toUpperCase()}`,
        body: params.reason ?? `Your order is now ${params.to_status.replace(/_/g, ' ')}`,
        category: 'order',
        action_url: `/orders/${order.id}`,
        is_read: false,
        created_at: nowIso(),
      });

      resultOrder = order;
    });

    if (params.to_status === 'accepted' && resultOrder && !resultOrder.delivery_partner_id) {
      const db = this.read();
      if (db.settings.dispatch_config.auto_dispatch_enabled) {
        this.dispatchOrder(resultOrder.id);
      }
    }

    return resultOrder!;
  }

  processRefund(params: { order_id: string; amount: number; reason: string; admin_id: string }) {
    let refund: RefundRecord | undefined;
    this.update((draft) => {
      const order = draft.orders.find((o) => o.id === params.order_id);
      const payment = draft.payments.find((p) => p.order_id === params.order_id);
      if (!order || !payment) throw new Error('Order or payment not found');
      if (params.amount <= 0 || params.amount > order.total_amount) {
        throw new Error('Invalid refund amount');
      }

      refund = {
        id: uid(),
        payment_id: payment.id,
        order_id: order.id,
        requested_by: order.customer_id,
        approved_by: params.admin_id,
        amount: params.amount,
        reason: params.reason,
        status: 'processed',
        processed_at: nowIso(),
        created_at: nowIso(),
      };
      draft.refunds.unshift(refund);
      order.status = 'refunded';
      payment.status = params.amount < payment.amount ? 'partially_refunded' : 'refunded';

      // Credit to customer wallet for instant local verification if online payment
      const cust = draft.profiles.find((p) => p.id === order.customer_id);
      if (cust) cust.wallet_balance = Number((cust.wallet_balance + params.amount).toFixed(2));

      draft.transactions.unshift({
        id: uid(),
        order_id: order.id,
        user_id: order.customer_id,
        restaurant_id: null,
        partner_id: null,
        tx_type: 'refund_debit',
        direction: 'debit',
        amount: params.amount,
        currency: 'INR',
        reference_id: order.order_number,
        description: `Refund issued: ${params.reason}`,
        created_at: nowIso(),
      });

      order.history?.push({
        id: uid(),
        order_id: order.id,
        from_status: 'refund_requested',
        to_status: 'refunded',
        changed_by: params.admin_id,
        actor_role: 'super_admin',
        note: `Refund of Rs.${params.amount} processed`,
        created_at: nowIso(),
      });

      draft.audit_logs.unshift({
        id: uid(),
        actor_id: params.admin_id,
        actor_role: 'super_admin',
        action: 'refund_processed',
        entity_type: 'order',
        entity_id: order.id,
        before_state: null,
        after_state: refund,
        created_at: nowIso(),
      });
    });
    return refund!;
  }
}

export const localSyncStore = new LocalSyncStore();
