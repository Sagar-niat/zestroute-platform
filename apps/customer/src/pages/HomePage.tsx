import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { haversineKm, type CustomerAddress, type Profile } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, EmptyState, VegIndicator } from '@zestroute/ui';
import { Clock, Flame, Heart, MapPin, Search, Sparkles, Star, Tag } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';

const CUISINE_TABS = ['All', 'North Indian', 'Biryani', 'Healthy', 'Japanese', 'Asian', 'Pure Veg'];

export const HomePage: React.FC<{
  profile: Profile;
  selectedAddress: CustomerAddress | null;
  onSelectAddress: (addr: CustomerAddress) => void;
}> = ({ profile, selectedAddress, onSelectAddress }) => {
  const db = usePlatformSnapshot();
  const [selectedCuisine, setSelectedCuisine] = useState('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'recommended' | 'rating' | 'delivery_time'>('recommended');
  const [addressDialogOpen, setAddressDialogOpen] = useState(false);

  const userAddresses = db.addresses.filter((a) => a.user_id === profile.id);
  const activeAddress = selectedAddress ?? userAddresses.find((a) => a.is_default) ?? userAddresses[0] ?? null;

  const approvedRestaurants = useMemo(() => {
    return db.restaurants
      .filter((r) => r.verification_status === 'approved' && r.is_active)
      .map((r) => {
        const dist = activeAddress
          ? Number(haversineKm(r.latitude, r.longitude, activeAddress.latitude, activeAddress.longitude).toFixed(1))
          : 2.1;
        const etaMins = r.avg_prep_time_mins + Math.ceil(dist * 4);
        return { ...r, distanceKm: dist, etaMins };
      })
      .filter((r) => {
        if (vegOnly && !r.is_pure_veg) return false;
        if (selectedCuisine === 'Pure Veg') return r.is_pure_veg;
        if (selectedCuisine !== 'All' && !r.cuisines.includes(selectedCuisine)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return b.rating_avg - a.rating_avg;
        if (sortBy === 'delivery_time') return a.etaMins - b.etaMins;
        return b.rating_count - a.rating_count;
      });
  }, [db.restaurants, activeAddress, vegOnly, selectedCuisine, sortBy]);

  const trendingDishes = useMemo(
    () =>
      db.menu_items
        .filter((m) => m.is_bestseller && m.is_available && m.in_stock)
        .filter((m) => (vegOnly ? m.dietary_type === 'veg' : true))
        .slice(0, 6),
    [db.menu_items, vegOnly]
  );

  const recentOrders = useMemo(
    () => db.orders.filter((o) => o.customer_id === profile.id).slice(0, 3),
    [db.orders, profile.id]
  );

  const favoriteRestIds = new Set(
    db.favorites.filter((f) => f.user_id === profile.id && f.restaurant_id).map((f) => f.restaurant_id!)
  );

  return (
    <div className="space-y-8 pb-24">
      {/* Location & Search Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setAddressDialogOpen(true)}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <span className="p-2.5 rounded-xl bg-[var(--zr-brand)]/12 text-[var(--zr-brand)]">
            <MapPin className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--zr-brand)]">
              Delivering to {activeAddress?.label ?? 'Set Location'}
            </p>
            <p className="text-sm font-semibold truncate max-w-[260px] sm:max-w-md group-hover:underline">
              {activeAddress ? `${activeAddress.address_line1}, ${activeAddress.city}` : 'Choose delivery address'}
            </p>
          </div>
        </button>

        <Link
          to="/search"
          className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm text-[var(--zr-text-muted)] hover:border-[var(--zr-brand)] transition-colors sm:w-80"
        >
          <Search className="size-4" aria-hidden="true" />
          <span>Search restaurants, biryani, ramen...</span>
        </Link>
      </section>

      {/* Promotional Banners */}
      {db.banners.length > 0 && (
        <section aria-label="Featured offers" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {db.banners.filter((b) => b.is_active).map((banner) => (
            <motion.div
              key={banner.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden rounded-2xl min-h-[168px] flex items-end p-5 text-white shadow-sm"
            >
              <img
                src={banner.image_url}
                alt={banner.title}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
              <div className="relative z-10 space-y-1.5">
                {banner.coupon_code && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--zr-brand)] text-xs font-bold">
                    <Tag className="size-3" /> {banner.coupon_code}
                  </span>
                )}
                <h2 className="text-lg sm:text-xl font-extrabold">{banner.title}</h2>
                {banner.subtitle && <p className="text-xs sm:text-sm text-white/85">{banner.subtitle}</p>}
              </div>
            </motion.div>
          ))}
        </section>
      )}

      {/* Recently Ordered Quick Reorder */}
      {recentOrders.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold tracking-tight">Recently Ordered</h2>
            <Link to="/orders" className="text-xs font-bold text-[var(--zr-brand)] hover:underline">
              View all orders
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {recentOrders.map((ord) => (
              <Link key={ord.id} to={`/orders/${ord.id}`}>
                <Card className="p-4 hover:border-[var(--zr-brand)] transition-colors space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold truncate">{ord.restaurant_name}</span>
                    <Badge tone="brand">{ord.status.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="text-xs text-[var(--zr-text-muted)] truncate">
                    {(ord.items ?? []).map((i) => `${i.quantity}x ${i.item_name}`).join(', ')}
                  </p>
                  <p className="text-xs font-bold tabular-nums">Rs.{ord.total_amount}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Cuisine & Dietary Filter Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {CUISINE_TABS.map((cuisine) => (
              <button
                key={cuisine}
                type="button"
                onClick={() => setSelectedCuisine(cuisine)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                  selectedCuisine === cuisine
                    ? 'bg-[var(--zr-brand)] text-white border-[var(--zr-brand)]'
                    : 'bg-[var(--zr-surface)] border-[var(--zr-border)] hover:bg-[var(--zr-surface-muted)]'
                }`}
              >
                {cuisine}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              aria-pressed={vegOnly}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                vegOnly
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-[var(--zr-surface)] border-[var(--zr-border)]'
              }`}
            >
              Pure Veg Only
            </button>
            <select
              aria-label="Sort restaurants"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--zr-border)] bg-[var(--zr-surface)]"
            >
              <option value="recommended">Recommended</option>
              <option value="rating">Top Rated</option>
              <option value="delivery_time">Fastest Delivery</option>
            </select>
          </div>
        </div>
      </section>

      {/* Trending Dishes */}
      {trendingDishes.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Flame className="size-5 text-[var(--zr-brand)]" aria-hidden="true" />
            <h2 className="text-lg font-extrabold tracking-tight">Trending Dishes Nearby</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trendingDishes.map((dish) => {
              const rest = db.restaurants.find((r) => r.id === dish.restaurant_id);
              return (
                <Link key={dish.id} to={`/restaurant/${dish.restaurant_id}`}>
                  <Card className="p-3.5 flex items-center gap-3.5 hover:border-[var(--zr-brand)] transition-colors">
                    <img
                      src={dish.image_url ?? 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80'}
                      alt={dish.name}
                      className="size-20 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <VegIndicator type={dish.dietary_type} />
                        <span className="text-xs font-semibold text-[var(--zr-text-muted)] truncate">{rest?.name}</span>
                      </div>
                      <p className="text-sm font-bold truncate">{dish.name}</p>
                      <p className="text-xs font-extrabold tabular-nums">Rs.{dish.discounted_price ?? dish.price}</p>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Restaurant Discovery Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
            <Sparkles className="size-5 text-[var(--zr-brand)]" aria-hidden="true" />
            Popular & Nearby Restaurants ({approvedRestaurants.length})
          </h2>
        </div>

        {approvedRestaurants.length === 0 ? (
          <EmptyState
            title="No restaurants match these filters"
            description="Try clearing your dietary or cuisine filter to explore all nearby kitchens."
            actionLabel="Reset Filters"
            onAction={() => {
              setSelectedCuisine('All');
              setVegOnly(false);
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {approvedRestaurants.map((rest) => {
              const isFav = favoriteRestIds.has(rest.id);
              return (
                <Card key={rest.id} className="overflow-hidden flex flex-col group">
                  <div className="relative h-44 overflow-hidden">
                    <Link to={`/restaurant/${rest.id}`}>
                      <img
                        src={rest.cover_image_url ?? 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80'}
                        alt={rest.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void customerService.toggleFavorite(profile.id, rest.id, null)}
                      aria-label={isFav ? `Remove ${rest.name} from favorites` : `Save ${rest.name} to favorites`}
                      className="absolute top-3 right-3 p-2 rounded-full bg-black/55 text-white hover:bg-black/75 cursor-pointer"
                    >
                      <Heart className={`size-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
                    </button>
                    {!rest.is_open && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <Badge tone="danger">Currently Closed</Badge>
                      </div>
                    )}
                    <div className="absolute bottom-3 left-3 flex gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-bold flex items-center gap-1">
                        <Clock className="size-3" /> {rest.etaMins} mins
                      </span>
                      {rest.is_pure_veg && <Badge tone="success">Pure Veg</Badge>}
                    </div>
                  </div>

                  <Link to={`/restaurant/${rest.id}`} className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-extrabold text-base leading-snug">{rest.name}</h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold shrink-0">
                          <Star className="size-3 fill-current" /> {rest.rating_avg.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--zr-text-muted)] mt-1 truncate">
                        {rest.cuisines.join(' · ')}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--zr-border)] flex items-center justify-between text-xs text-[var(--zr-text-muted)]">
                      <span>{rest.distanceKm} km away</span>
                      <span>Min order Rs.{rest.min_order_amount}</span>
                    </div>
                  </Link>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Addresses Switcher Dialog */}
      <Dialog open={addressDialogOpen} onClose={() => setAddressDialogOpen(false)} title="Choose Delivery Location">
        <div className="space-y-3">
          {userAddresses.map((addr) => (
            <button
              key={addr.id}
              type="button"
              onClick={() => {
                onSelectAddress(addr);
                setAddressDialogOpen(false);
              }}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                activeAddress?.id === addr.id
                  ? 'border-[var(--zr-brand)] bg-[var(--zr-brand)]/8'
                  : 'border-[var(--zr-border)] hover:bg-[var(--zr-surface-muted)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">{addr.label}</span>
                {addr.is_default && <Badge tone="brand">Default</Badge>}
              </div>
              <p className="text-xs text-[var(--zr-text-muted)] mt-1">
                {addr.address_line1}, {addr.city} - {addr.postal_code}
              </p>
            </button>
          ))}
          <Link to="/profile" onClick={() => setAddressDialogOpen(false)} className="block">
            <Button variant="outline" className="w-full">
              Manage or Add New Address
            </Button>
          </Link>
        </div>
      </Dialog>
    </div>
  );
};
