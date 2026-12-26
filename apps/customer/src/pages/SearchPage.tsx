import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, EmptyState, VegIndicator } from '@zestroute/ui';
import { Search, Star, X } from 'lucide-react';
import { usePlatformSnapshot } from '../services/customerApi';

export const SearchPage: React.FC = () => {
  const db = usePlatformSnapshot();
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(['Biryani', 'Ramen', 'Avocado Bowl']);
  const [vegOnly, setVegOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number>(600);
  const [minRating, setMinRating] = useState<number>(0);

  const normalized = query.trim().toLowerCase();

  const matchingRestaurants = useMemo(() => {
    return db.restaurants.filter((r) => {
      if (r.verification_status !== 'approved' || !r.is_active) return false;
      if (vegOnly && !r.is_pure_veg) return false;
      if (r.rating_avg < minRating) return false;
      if (!normalized) return true;
      return (
        r.name.toLowerCase().includes(normalized) ||
        r.cuisines.some((c) => c.toLowerCase().includes(normalized))
      );
    });
  }, [db.restaurants, normalized, vegOnly, minRating]);

  const matchingDishes = useMemo(() => {
    return db.menu_items.filter((m) => {
      const price = m.discounted_price ?? m.price;
      if (price > maxPrice) return false;
      if (vegOnly && m.dietary_type !== 'veg') return false;
      if (!normalized) return true;
      return (
        m.name.toLowerCase().includes(normalized) ||
        (m.description ?? '').toLowerCase().includes(normalized)
      );
    });
  }, [db.menu_items, normalized, vegOnly, maxPrice]);

  const handleSelectSuggestion = (term: string) => {
    setQuery(term);
    if (!recentSearches.includes(term)) {
      setRecentSearches((prev) => [term, ...prev].slice(0, 6));
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="relative">
        <Search className="size-5 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--zr-text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search restaurants, dishes, or cuisines..."
          className="w-full pl-12 pr-10 py-3.5 rounded-2xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm font-medium"
          autoFocus
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg hover:bg-[var(--zr-surface-muted)]"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Recent & Suggested */}
      {!normalized && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--zr-text-muted)]">Recent:</span>
          {recentSearches.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => handleSelectSuggestion(term)}
              className="px-3 py-1 rounded-full bg-[var(--zr-surface)] border border-[var(--zr-border)] text-xs font-medium hover:border-[var(--zr-brand)] cursor-pointer"
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
          Pure Veg Only
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-semibold">
          Max Dish Price: <span className="tabular-nums">Rs.{maxPrice}</span>
          <input
            type="range"
            min={150}
            max={800}
            step={50}
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
          />
        </label>
        <select
          aria-label="Minimum rating"
          value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          className="px-3 py-1.5 rounded-lg border border-[var(--zr-border)] bg-[var(--zr-surface)] text-xs font-semibold"
        >
          <option value={0}>Any Rating</option>
          <option value={4}>4.0+ Stars</option>
          <option value={4.5}>4.5+ Stars</option>
        </select>
      </Card>

      {/* Results */}
      <div className="space-y-6">
        <section className="space-y-3">
          <h2 className="text-base font-extrabold">Restaurants ({matchingRestaurants.length})</h2>
          {matchingRestaurants.length === 0 ? (
            <EmptyState title="No matching restaurants" description="Try another cuisine or relax your filters." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {matchingRestaurants.map((r) => (
                <Link key={r.id} to={`/restaurant/${r.id}`}>
                  <Card className="p-4 hover:border-[var(--zr-brand)] transition-colors space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm">{r.name}</h3>
                      <Badge tone="success">
                        <Star className="size-3 fill-current" /> {r.rating_avg.toFixed(1)}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--zr-text-muted)]">{r.cuisines.join(' · ')}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-extrabold">Dishes ({matchingDishes.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matchingDishes.map((d) => {
              const rest = db.restaurants.find((r) => r.id === d.restaurant_id);
              return (
                <Link key={d.id} to={`/restaurant/${d.restaurant_id}`}>
                  <Card className="p-3.5 flex items-center justify-between gap-3 hover:border-[var(--zr-brand)] transition-colors">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <VegIndicator type={d.dietary_type} />
                        <span className="font-bold text-sm truncate">{d.name}</span>
                      </div>
                      <p className="text-xs text-[var(--zr-text-muted)] truncate">{rest?.name}</p>
                      <p className="text-xs font-extrabold tabular-nums">Rs.{d.discounted_price ?? d.price}</p>
                    </div>
                    {d.image_url && <img src={d.image_url} alt={d.name} className="size-16 rounded-xl object-cover shrink-0" />}
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
