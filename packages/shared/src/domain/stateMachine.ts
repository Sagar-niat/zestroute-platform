import type { OrderStatus } from '../types/database.ts';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['placed', 'payment_failed', 'cancelled'],
  payment_failed: ['placed', 'cancelled'],
  placed: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'ready_for_pickup', 'cancelled'],
  preparing: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['picked_up', 'cancelled'],
  picked_up: ['out_for_delivery', 'delivered', 'delivery_failed'],
  out_for_delivery: ['delivered', 'delivery_failed'],
  delivered: ['refund_requested'],
  delivery_failed: ['refund_requested', 'refunded'],
  cancelled: ['refund_requested', 'refunded'],
  rejected: ['refund_requested', 'refunded'],
  refund_requested: ['refunded'],
  refunded: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ORDER_TIMELINE_STEPS: Array<{ status: OrderStatus; label: string; description: string }> = [
  { status: 'placed', label: 'Order Placed', description: 'Waiting for restaurant confirmation' },
  { status: 'accepted', label: 'Confirmed', description: 'Restaurant accepted & dispatch notified' },
  { status: 'preparing', label: 'Preparing', description: 'Chef is preparing your fresh meal' },
  { status: 'ready_for_pickup', label: 'Ready for Pickup', description: 'Packed & awaiting delivery partner' },
  { status: 'picked_up', label: 'Picked Up', description: 'Delivery partner has collected your order' },
  { status: 'out_for_delivery', label: 'On the Way', description: 'Partner is heading to your doorstep' },
  { status: 'delivered', label: 'Delivered', description: 'Enjoy your meal!' },
];
