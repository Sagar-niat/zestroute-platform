import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const RegisterSchema = z.object({
  full_name: z.string().min(2, 'Full name is required').max(120),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().regex(/^\+?[0-9]{10,14}$/, 'Enter a valid 10-14 digit phone number'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  referral_code: z.string().max(16).optional(),
});

export const AddressSchema = z.object({
  label: z.string().min(1, 'Label is required').max(40),
  address_line1: z.string().min(4, 'Street address is required').max(200),
  address_line2: z.string().max(120).optional().nullable(),
  landmark: z.string().max(120).optional().nullable(),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  postal_code: z.string().regex(/^[0-9A-Za-z -]{4,10}$/, 'Enter a valid postal code'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  delivery_instructions: z.string().max(250).optional().nullable(),
  is_default: z.boolean().default(false),
});

export const RestaurantOnboardingSchema = z.object({
  name: z.string().min(2, 'Restaurant name is required').max(140),
  description: z.string().min(10, 'Add a brief description').max(500),
  cuisines: z.array(z.string().min(1)).min(1, 'Select at least one cuisine'),
  phone: z.string().min(10).max(15),
  email: z.string().email(),
  address_line1: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  postal_code: z.string().min(4),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  fssai_license_number: z.string().regex(/^[0-9]{14}$/, 'FSSAI license must be 14 digits'),
  pan_number: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter valid 10-char PAN (e.g. ABCDE1234F)'),
  gst_number: z.string().max(20).optional().nullable(),
  bank_account_holder: z.string().min(2),
  bank_account_number_last4: z.string().regex(/^[0-9]{4}$/, 'Provide last 4 digits'),
  bank_ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter valid IFSC code'),
  is_pure_veg: z.boolean().default(false),
});

export const MenuItemSchema = z.object({
  category_id: z.string().uuid(),
  name: z.string().min(2).max(120),
  description: z.string().max(400).optional().nullable(),
  image_url: z.string().url().optional().nullable(),
  price: z.number().min(1, 'Price must be greater than 0'),
  discounted_price: z.number().min(0).optional().nullable(),
  dietary_type: z.enum(['veg', 'non_veg', 'egg']),
  is_bestseller: z.boolean().default(false),
  is_combo: z.boolean().default(false),
  prep_time_mins: z.number().int().min(5).max(120).default(15),
});

export const PartnerOnboardingSchema = z.object({
  vehicle_type: z.enum(['bicycle', 'scooter', 'motorcycle', 'ev_bike']),
  vehicle_number: z.string().min(4, 'Vehicle registration required').max(20),
  driving_license_number: z.string().min(6, 'Driving license number required').max(30),
  bank_account_holder: z.string().min(2),
  bank_account_number_last4: z.string().regex(/^[0-9]{4}$/, 'Last 4 digits required'),
  bank_ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter valid IFSC code'),
});

export const CouponSchema = z.object({
  code: z.string().min(3).max(24).transform((s) => s.toUpperCase().trim()),
  title: z.string().min(3).max(80),
  description: z.string().max(240).optional(),
  discount_type: z.enum(['percentage', 'flat']),
  discount_value: z.number().positive(),
  max_discount: z.number().positive().optional().nullable(),
  min_order_amount: z.number().min(0).default(0),
  first_order_only: z.boolean().default(false),
  valid_until: z.string().min(1),
});

export const SupportTicketSchema = z.object({
  order_id: z.string().uuid().optional().nullable(),
  category: z.string().min(2),
  subject: z.string().min(4).max(120),
  description: z.string().min(10).max(1000),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
});
