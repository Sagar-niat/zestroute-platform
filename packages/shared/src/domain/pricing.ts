import type { Coupon, PlatformSettingsMap, Restaurant } from '../types/database.ts';
import { haversineKm } from './dispatch.ts';

export interface CartCalculationItem {
  unitPrice: number;
  addonsTotal: number;
  quantity: number;
}

export interface PriceBreakdown {
  itemSubtotal: number;
  packagingFee: number;
  deliveryFee: number;
  platformFee: number;
  taxAmount: number;
  discountAmount: number;
  tipAmount: number;
  walletUsed: number;
  totalAmount: number;
  distanceKm: number;
  platformCommissionAmount: number;
  restaurantNetEarning: number;
  partnerEarningAmount: number;
}

export function calculatePriceBreakdown(params: {
  items: CartCalculationItem[];
  restaurant: Pick<Restaurant, 'latitude' | 'longitude' | 'packaging_fee' | 'commission_rate'>;
  customerCoords: { latitude: number; longitude: number };
  settings: PlatformSettingsMap;
  coupon?: Coupon | null;
  tipAmount?: number;
  useWallet?: boolean;
  walletBalance?: number;
  hasActivePass?: boolean;
}): PriceBreakdown {
  const itemSubtotal = Number(
    params.items.reduce((acc, item) => acc + (item.unitPrice + item.addonsTotal) * item.quantity, 0).toFixed(2)
  );
  const distanceKm = Number(
    haversineKm(
      params.restaurant.latitude,
      params.restaurant.longitude,
      params.customerCoords.latitude,
      params.customerCoords.longitude
    ).toFixed(2)
  );

  const feeRules = params.settings.delivery_fee_rules;
  const platformCfg = params.settings.platform_fees;
  const partnerCfg = params.settings.partner_pay_rules;

  const freeByPass = params.hasActivePass && itemSubtotal >= 149;
  const freeByAmount = itemSubtotal >= feeRules.free_delivery_above;
  const surge = platformCfg.surge_active ? platformCfg.surge_multiplier : 1;
  const rawDelivery =
    freeByPass || freeByAmount
      ? 0
      : (feeRules.base_fee + Math.max(0, distanceKm - feeRules.base_distance_km) * feeRules.per_km_fee) * surge;

  const deliveryFee = Number(rawDelivery.toFixed(2));
  const packagingFee = Number((params.restaurant.packaging_fee ?? 0).toFixed(2));
  const platformFee = Number((platformCfg.customer_platform_fee ?? 7).toFixed(2));

  let discountAmount = 0;
  if (params.coupon && params.coupon.is_active && itemSubtotal >= params.coupon.min_order_amount) {
    discountAmount =
      params.coupon.discount_type === 'percentage'
        ? (itemSubtotal * params.coupon.discount_value) / 100
        : params.coupon.discount_value;
    if (params.coupon.max_discount) {
      discountAmount = Math.min(discountAmount, params.coupon.max_discount);
    }
    discountAmount = Number(Math.min(discountAmount, itemSubtotal).toFixed(2));
  }

  const taxableBase = Math.max(0, itemSubtotal - discountAmount + packagingFee);
  const taxAmount = Number(((taxableBase * platformCfg.gst_rate_pct) / 100).toFixed(2));
  const tipAmount = Number((params.tipAmount ?? 0).toFixed(2));

  const totalBeforeWallet = Number(
    (itemSubtotal - discountAmount + packagingFee + deliveryFee + platformFee + taxAmount + tipAmount).toFixed(2)
  );

  const walletUsed = params.useWallet
    ? Number(Math.min(params.walletBalance ?? 0, totalBeforeWallet).toFixed(2))
    : 0;

  const totalAmount = Number((totalBeforeWallet - walletUsed).toFixed(2));
  const commissionRate = params.restaurant.commission_rate ?? platformCfg.default_restaurant_commission_pct;
  const platformCommissionAmount = Number(((itemSubtotal * commissionRate) / 100).toFixed(2));
  const restaurantNetEarning = Number((itemSubtotal + packagingFee - platformCommissionAmount).toFixed(2));
  const partnerEarningAmount = Number(
    (partnerCfg.base_pickup_pay + distanceKm * partnerCfg.per_km_pay + tipAmount).toFixed(2)
  );

  return {
    itemSubtotal,
    packagingFee,
    deliveryFee,
    platformFee,
    taxAmount,
    discountAmount,
    tipAmount,
    walletUsed,
    totalAmount,
    distanceKm,
    platformCommissionAmount,
    restaurantNetEarning,
    partnerEarningAmount,
  };
}
