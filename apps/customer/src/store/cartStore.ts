import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DietaryType } from '@zestroute/shared';

export interface CartItemEntry {
  cartItemId: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  dietaryType: DietaryType;
  variantId: string | null;
  variantName: string | null;
  unitPrice: number;
  addons: Array<{ id: string; name: string; price: number }>;
  quantity: number;
  specialInstructions: string | null;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartItemEntry[];
  couponCode: string | null;
  tipAmount: number;
  useWallet: boolean;
  contactlessDelivery: boolean;
  deliveryInstructions: string;
  addItem: (restaurantId: string, restaurantName: string, entry: Omit<CartItemEntry, 'cartItemId'>) => void;
  updateQty: (cartItemId: string, delta: number) => void;
  clearCart: () => void;
  setCouponCode: (code: string | null) => void;
  setTipAmount: (amount: number) => void;
  setUseWallet: (use: boolean) => void;
  setContactless: (val: boolean) => void;
  setInstructions: (val: string) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      restaurantId: null,
      restaurantName: null,
      items: [],
      couponCode: null,
      tipAmount: 0,
      useWallet: false,
      contactlessDelivery: false,
      deliveryInstructions: '',
      addItem: (restaurantId, restaurantName, entry) => {
        const state = get();
        const isDifferentRestaurant = state.restaurantId && state.restaurantId !== restaurantId;
        const baseItems = isDifferentRestaurant ? [] : [...state.items];
        const addonSig = entry.addons.map((a) => a.id).sort().join(',');
        const key = `${entry.menuItemId}::${entry.variantId ?? 'base'}::${addonSig}`;
        const existingIdx = baseItems.findIndex((i) => i.cartItemId === key);

        if (existingIdx >= 0) {
          const existing = baseItems[existingIdx]!;
          baseItems[existingIdx] = { ...existing, quantity: existing.quantity + entry.quantity };
        } else {
          baseItems.push({ ...entry, cartItemId: key });
        }

        set({
          restaurantId,
          restaurantName,
          items: baseItems,
          couponCode: isDifferentRestaurant ? null : state.couponCode,
        });
      },
      updateQty: (cartItemId, delta) => {
        const next = get()
          .items.map((item) =>
            item.cartItemId === cartItemId ? { ...item, quantity: item.quantity + delta } : item
          )
          .filter((item) => item.quantity > 0);
        set({
          items: next,
          restaurantId: next.length === 0 ? null : get().restaurantId,
          restaurantName: next.length === 0 ? null : get().restaurantName,
        });
      },
      clearCart: () =>
        set({
          restaurantId: null,
          restaurantName: null,
          items: [],
          couponCode: null,
          tipAmount: 0,
        }),
      setCouponCode: (couponCode) => set({ couponCode }),
      setTipAmount: (tipAmount) => set({ tipAmount }),
      setUseWallet: (useWallet) => set({ useWallet }),
      setContactless: (contactlessDelivery) => set({ contactlessDelivery }),
      setInstructions: (deliveryInstructions) => set({ deliveryInstructions }),
    }),
    { name: 'zestroute-customer-cart' }
  )
);
