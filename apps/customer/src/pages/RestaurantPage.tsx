import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { haversineKm, type CustomerAddress, type MenuItem, type Profile } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, EmptyState, VegIndicator, useToast } from '@zestroute/ui';
import { Clock, Heart, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';
import { useCartStore } from '../store/cartStore';

export const RestaurantPage: React.FC<{
  profile: Profile;
  selectedAddress: CustomerAddress | null;
}> = ({ profile, selectedAddress }) => {
  const { id } = useParams<{ id: string }>();
  const db = usePlatformSnapshot();
  const { pushToast } = useToast();
  const { items: cartItems, restaurantId: cartRestId, addItem, updateQty } = useCartStore();

  const [vegOnly, setVegOnly] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');

  const restaurant = db.restaurants.find((r) => r.id === id);
  const categories = db.menu_categories.filter((c) => c.restaurant_id === id && c.is_active).sort((a, b) => a.sort_order - b.sort_order);
  const menuItems = db.menu_items.filter((m) => m.restaurant_id === id && m.is_available);
  const reviews = db.reviews.filter((rv) => rv.restaurant_id === id);

  const isFav = db.favorites.some((f) => f.user_id === profile.id && f.restaurant_id === id);

  const distanceKm = useMemo(() => {
    if (!restaurant || !selectedAddress) return 2.1;
    return Number(haversineKm(restaurant.latitude, restaurant.longitude, selectedAddress.latitude, selectedAddress.longitude).toFixed(1));
  }, [restaurant, selectedAddress]);

  if (!restaurant) {
    return <EmptyState title="Restaurant not found" description="This kitchen may have been removed or is unavailable." />;
  }

  const openCustomize = (item: MenuItem) => {
    const variants = db.menu_variants.filter((v) => v.menu_item_id === item.id && v.is_available);
    const defaultVar = variants.find((v) => v.is_default) ?? variants[0] ?? null;
    setCustomizingItem(item);
    setSelectedVariantId(defaultVar?.id ?? null);
    setSelectedAddonIds([]);
    setQty(1);
    setNotes('');
  };

  const handleConfirmAdd = () => {
    if (!customizingItem) return;
    const variants = db.menu_variants.filter((v) => v.menu_item_id === customizingItem.id);
    const chosenVar = variants.find((v) => v.id === selectedVariantId) ?? null;
    const addons = db.menu_addons.filter((a) => selectedAddonIds.includes(a.id));
    const basePrice = customizingItem.discounted_price ?? customizingItem.price;
    const unitPrice = Number((basePrice + (chosenVar?.price_delta ?? 0)).toFixed(2));

    addItem(restaurant.id, restaurant.name, {
      menuItemId: customizingItem.id,
      name: customizingItem.name,
      imageUrl: customizingItem.image_url,
      dietaryType: customizingItem.dietary_type,
      variantId: chosenVar?.id ?? null,
      variantName: chosenVar?.name ?? null,
      unitPrice,
      addons: addons.map((a) => ({ id: a.id, name: a.name, price: a.price })),
      quantity: qty,
      specialInstructions: notes.trim() || null,
    });
    pushToast(`Added ${customizingItem.name} to cart`);
    setCustomizingItem(null);
  };

  const totalCartCount = cartRestId === restaurant.id ? cartItems.reduce((s, i) => s + i.quantity, 0) : 0;
  const totalCartAmount = cartRestId === restaurant.id
    ? cartItems.reduce((s, i) => s + (i.unitPrice + i.addons.reduce((a, ad) => a + ad.price, 0)) * i.quantity, 0)
    : 0;

  return (
    <div className="space-y-8 pb-28">
      {/* Restaurant Hero Card */}
      <Card className="overflow-hidden">
        <div className="relative h-52 sm:h-64">
          <img
            src={restaurant.cover_image_url ?? 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80'}
            alt={restaurant.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <div className="flex items-center gap-2 mb-1">
                {restaurant.is_pure_veg && <Badge tone="success">Pure Veg</Badge>}
                <Badge tone={restaurant.is_open ? 'success' : 'danger'}>
                  {restaurant.is_open ? 'Open Now' : 'Closed'}
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold">{restaurant.name}</h1>
              <p className="text-xs sm:text-sm text-white/85">{restaurant.cuisines.join(' · ')} · {restaurant.address_line1}</p>
            </div>
            <button
              type="button"
              onClick={() => void customerService.toggleFavorite(profile.id, restaurant.id, null)}
              className="px-3.5 py-2 rounded-xl bg-white/15 backdrop-blur-sm text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Heart className={`size-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
              {isFav ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-t border-[var(--zr-border)]">
          <div>
            <p className="text-[var(--zr-text-muted)]">Rating</p>
            <p className="font-bold text-sm flex items-center gap-1 mt-0.5">
              <Star className="size-4 text-emerald-600 fill-emerald-600" /> {restaurant.rating_avg.toFixed(1)} ({restaurant.rating_count})
            </p>
          </div>
          <div>
            <p className="text-[var(--zr-text-muted)]">Delivery Time</p>
            <p className="font-bold text-sm flex items-center gap-1 mt-0.5">
              <Clock className="size-4 text-[var(--zr-brand)]" /> {restaurant.avg_prep_time_mins + Math.ceil(distanceKm * 4)} mins ({distanceKm} km)
            </p>
          </div>
          <div>
            <p className="text-[var(--zr-text-muted)]">Minimum Order</p>
            <p className="font-bold text-sm mt-0.5 tabular-nums">Rs.{restaurant.min_order_amount}</p>
          </div>
          <div>
            <p className="text-[var(--zr-text-muted)]">Hours Today</p>
            <p className="font-bold text-sm mt-0.5">{restaurant.operating_hours?.mon ?? '10:00-23:00'}</p>
          </div>
        </div>
      </Card>

      {/* Menu Filter */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight">Menu</h2>
        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)]">
          <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
          Veg Only
        </label>
      </div>

      {/* Menu Categories */}
      <div className="space-y-8">
        {categories.map((cat) => {
          const catItems = menuItems.filter((m) => m.category_id === cat.id && (!vegOnly || m.dietary_type === 'veg'));
          if (catItems.length === 0) return null;
          return (
            <section key={cat.id} className="space-y-3">
              <div>
                <h3 className="text-lg font-extrabold">{cat.name}</h3>
                {cat.description && <p className="text-xs text-[var(--zr-text-muted)]">{cat.description}</p>}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {catItems.map((item) => {
                  const inCartEntry = cartRestId === restaurant.id ? cartItems.find((ci) => ci.menuItemId === item.id) : undefined;
                  const displayPrice = item.discounted_price ?? item.price;

                  return (
                    <Card key={item.id} className="p-4 flex gap-4 justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <VegIndicator type={item.dietary_type} />
                          {item.is_bestseller && <Badge tone="brand">Bestseller</Badge>}
                          {item.is_combo && <Badge tone="info">Combo</Badge>}
                        </div>
                        <h4 className="font-bold text-sm sm:text-base">{item.name}</h4>
                        <div className="flex items-center gap-2 text-sm font-extrabold tabular-nums">
                          <span>Rs.{displayPrice}</span>
                          {item.discounted_price && item.discounted_price < item.price && (
                            <span className="text-xs line-through text-[var(--zr-text-muted)]">Rs.{item.price}</span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-[var(--zr-text-muted)] line-clamp-2">{item.description}</p>
                        )}
                      </div>

                      <div className="flex flex-col items-center gap-2 shrink-0">
                        {item.image_url && (
                          <img src={item.image_url} alt={item.name} className="size-24 rounded-xl object-cover" />
                        )}
                        {!item.in_stock ? (
                          <Badge tone="neutral">Out of Stock</Badge>
                        ) : !restaurant.is_open ? (
                          <Badge tone="neutral">Closed</Badge>
                        ) : inCartEntry ? (
                          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--zr-brand)] bg-[var(--zr-surface)] px-2 py-1">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateQty(inCartEntry.cartItemId, -1)}
                              className="p-1 text-[var(--zr-brand)] cursor-pointer"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="text-xs font-extrabold tabular-nums">{inCartEntry.quantity}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateQty(inCartEntry.cartItemId, 1)}
                              className="p-1 text-[var(--zr-brand)] cursor-pointer"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => openCustomize(item)}>
                            Add +
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Customer Reviews */}
      <section className="space-y-3 pt-4 border-t border-[var(--zr-border)]">
        <h2 className="text-lg font-extrabold">Customer Reviews ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-[var(--zr-text-muted)]">No reviews yet. Be the first to rate after your order!</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {reviews.map((rv) => (
              <Card key={rv.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{rv.customer_name ?? 'Verified Customer'}</span>
                  <Badge tone="success">
                    <Star className="size-3 fill-current" /> {rv.food_rating}/5
                  </Badge>
                </div>
                {rv.comment && <p className="text-xs text-[var(--zr-text-muted)]">{rv.comment}</p>}
                {rv.restaurant_reply && (
                  <p className="text-xs p-2.5 rounded-lg bg-[var(--zr-surface-muted)]">
                    <strong>Kitchen reply:</strong> {rv.restaurant_reply}
                  </p>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Sticky Bottom Cart Bar */}
      {totalCartCount > 0 && (
        <div className="fixed bottom-18 sm:bottom-5 left-1/2 -translate-x-1/2 w-[min(94vw,640px)] z-30">
          <Link to="/checkout">
            <div className="flex items-center justify-between px-5 py-3.5 rounded-2xl bg-[var(--zr-brand)] text-white shadow-xl">
              <div>
                <p className="text-xs font-semibold opacity-90">{totalCartCount} item(s) in cart</p>
                <p className="text-base font-extrabold tabular-nums">Rs.{totalCartAmount.toFixed(2)}</p>
              </div>
              <span className="inline-flex items-center gap-2 font-bold text-sm">
                View Cart & Checkout <ShoppingBag className="size-4" />
              </span>
            </div>
          </Link>
        </div>
      )}

      {/* Dish Customization Dialog */}
      <Dialog
        open={Boolean(customizingItem)}
        onClose={() => setCustomizingItem(null)}
        title={customizingItem?.name ?? 'Customize Dish'}
        description={customizingItem?.description ?? undefined}
      >
        {customizingItem && (() => {
          const variants = db.menu_variants.filter((v) => v.menu_item_id === customizingItem.id && v.is_available);
          const addons = db.menu_addons.filter((a) => a.menu_item_id === customizingItem.id && a.is_available);
          const base = customizingItem.discounted_price ?? customizingItem.price;
          const vDelta = variants.find((v) => v.id === selectedVariantId)?.price_delta ?? 0;
          const aSum = addons.filter((a) => selectedAddonIds.includes(a.id)).reduce((s, a) => s + a.price, 0);
          const previewTotal = (base + vDelta + aSum) * qty;

          return (
            <div className="space-y-5">
              {variants.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--zr-text-muted)]">Choose Portion / Variant</p>
                  <div className="space-y-2">
                    {variants.map((v) => (
                      <label
                        key={v.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-[var(--zr-border)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <input
                            type="radio"
                            name="variant"
                            checked={selectedVariantId === v.id}
                            onChange={() => setSelectedVariantId(v.id)}
                          />
                          {v.name}
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                          {v.price_delta > 0 ? `+Rs.${v.price_delta}` : 'Included'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {addons.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--zr-text-muted)]">Add-ons & Extras</p>
                  <div className="space-y-2">
                    {addons.map((ad) => {
                      const checked = selectedAddonIds.includes(ad.id);
                      return (
                        <label
                          key={ad.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-[var(--zr-border)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedAddonIds((prev) =>
                                  e.target.checked ? [...prev, ad.id] : prev.filter((x) => x !== ad.id)
                                );
                              }}
                            />
                            <VegIndicator type={ad.dietary_type} />
                            {ad.name}
                          </span>
                          <span className="text-xs font-bold tabular-nums">+Rs.{ad.price}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1.5">Cooking / Packaging Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Less spicy, extra napkins"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--zr-border)]">
                <div className="inline-flex items-center gap-3 rounded-xl border border-[var(--zr-border)] px-3 py-1.5">
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">
                    <Minus className="size-4" />
                  </button>
                  <span className="font-extrabold tabular-nums">{qty}</span>
                  <button type="button" onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="Increase">
                    <Plus className="size-4" />
                  </button>
                </div>
                <Button onClick={handleConfirmAdd} className="flex-1">
                  Add Item · Rs.{previewTotal.toFixed(2)}
                </Button>
              </div>
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
};
