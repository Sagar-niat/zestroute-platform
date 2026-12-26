import React, { useState } from 'react';
import { MenuItemSchema, type MenuItem, type Restaurant } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, VegIndicator, useToast } from '@zestroute/ui';
import { Plus, Trash2 } from 'lucide-react';
import { restaurantService, useRestaurantSnapshot } from '../services/restaurantApi';

export const MenuManagerPage: React.FC<{ restaurant: Restaurant }> = ({ restaurant }) => {
  const db = useRestaurantSnapshot();
  const { pushToast } = useToast();
  const categories = db.menu_categories.filter((c) => c.restaurant_id === restaurant.id);
  const items = db.menu_items.filter((m) => m.restaurant_id === restaurant.id);

  const [itemDialog, setItemDialog] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [catName, setCatName] = useState('');
  const [form, setForm] = useState({
    category_id: categories[0]?.id ?? '',
    name: '',
    description: '',
    image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
    price: 249,
    discounted_price: '',
    dietary_type: 'veg' as 'veg' | 'non_veg' | 'egg',
    is_bestseller: false,
    is_combo: false,
    prep_time_mins: 15,
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      category_id: categories[0]?.id ?? '',
      name: '',
      description: '',
      image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
      price: 249,
      discounted_price: '',
      dietary_type: 'veg',
      is_bestseller: false,
      is_combo: false,
      prep_time_mins: 15,
    });
    setItemDialog(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = MenuItemSchema.safeParse({
      ...form,
      price: Number(form.price),
      discounted_price: form.discounted_price ? Number(form.discounted_price) : null,
      prep_time_mins: Number(form.prep_time_mins),
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid dish fields', 'error');
      return;
    }
    await restaurantService.upsertMenuItem({
      id: editing?.id,
      restaurant_id: restaurant.id,
      category_id: parsed.data.category_id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      image_url: parsed.data.image_url ?? null,
      price: parsed.data.price,
      discounted_price: parsed.data.discounted_price ?? null,
      dietary_type: parsed.data.dietary_type,
      is_bestseller: parsed.data.is_bestseller,
      is_combo: parsed.data.is_combo,
      is_available: true,
      in_stock: editing ? editing.in_stock : true,
      prep_time_mins: parsed.data.prep_time_mins,
      spice_level: 'medium',
    });
    setItemDialog(false);
    pushToast(editing ? 'Dish updated' : 'Dish added to menu');
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await restaurantService.upsertMenuCategory({
      restaurant_id: restaurant.id,
      name: catName.trim(),
      description: null,
      sort_order: categories.length + 1,
      is_active: true,
    });
    setCatName('');
    pushToast('Category added');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold">Menu & Inventory</h1>
        <Button onClick={openAdd} disabled={categories.length === 0}>
          <Plus className="size-4" /> Add Dish
        </Button>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <form onSubmit={handleAddCategory} className="flex gap-2 flex-1 min-w-[240px]">
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="New menu category (e.g. Desserts)"
            className="flex-1 px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          />
          <Button type="submit" variant="secondary" size="sm">Add Category</Button>
        </form>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <Card key={item.id} className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <VegIndicator type={item.dietary_type} />
                <h3 className="font-bold text-sm truncate">{item.name}</h3>
              </div>
              <p className="text-xs font-extrabold tabular-nums">
                Rs.{item.discounted_price ?? item.price}
                {item.is_bestseller && <Badge tone="brand" className="ml-2">Bestseller</Badge>}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant={item.in_stock ? 'secondary' : 'danger'}
                  onClick={() => void restaurantService.upsertMenuItem({ ...item, in_stock: !item.in_stock })}
                >
                  {item.in_stock ? 'In Stock' : 'Out of Stock'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void restaurantService.deleteMenuItem(item.id)}
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 className="size-4 text-red-500" />
                </Button>
              </div>
            </div>
            {item.image_url && <img src={item.image_url} alt={item.name} className="size-20 rounded-xl object-cover shrink-0" />}
          </Card>
        ))}
      </div>

      <Dialog open={itemDialog} onClose={() => setItemDialog(false)} title={editing ? 'Edit Dish' : 'Add Menu Dish'}>
        <form onSubmit={handleSaveItem} className="space-y-3">
          <select
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          >
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required placeholder="Dish Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
          <textarea rows={2} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" required placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <input type="number" placeholder="Offer Price" value={form.discounted_price} onChange={(e) => setForm({ ...form, discounted_price: e.target.value })} className="px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <select value={form.dietary_type} onChange={(e) => setForm({ ...form, dietary_type: e.target.value as 'veg' | 'non_veg' | 'egg' })} className="px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm">
              <option value="veg">Veg</option>
              <option value="non_veg">Non-Veg</option>
              <option value="egg">Egg</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={form.is_bestseller} onChange={(e) => setForm({ ...form, is_bestseller: e.target.checked })} />
            Mark as Bestseller
          </label>
          <Button type="submit" className="w-full">Save Dish</Button>
        </form>
      </Dialog>
    </div>
  );
};
