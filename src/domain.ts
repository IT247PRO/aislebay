// AisleBay domain model — all money in integer cents, weights in milli-pounds.
export type TaxClass = 'exempt' | 'grocery' | 'general' | 'alcohol';
export const TAX_RATES: Record<TaxClass, number> = { exempt: 0, grocery: 0, general: 700, alcohol: 700 }; // basis points, Iowa-style demo
export interface Department { id: string; name: string; color: string }
export interface Product { id: string; sku: string; barcode: string; plu?: string; name: string; deptId: string; category: string; unit: 'each' | 'lb'; costCents: number; priceCents: number; taxClass: TaxClass; ageRestricted?: number; ebtEligible: boolean; vendorId: string; onHand: number; reorderPoint: number; expiry?: string; lot?: string }
export interface Vendor { id: string; name: string; leadDays: number }
export interface Promo { id: string; name: string; kind: 'sale' | 'bogo' | 'mixmatch' | 'loyalty'; productIds: string[]; salePriceCents?: number; buyQty?: number; getQty?: number; groupPriceCents?: number; loyaltyOnly?: boolean; active: boolean }
export interface Customer { id: string; name: string; phone: string; points: number; tier: 'Standard' | 'Gold' }
export interface Lane { id: number; cashier: string; status: 'open' | 'busy' | 'closed' | 'self-checkout'; queue: number; salesCents: number; txns: number }
export interface CartLine { productId: string; qty: number; weightMilliLb?: number }
export interface Payment { method: 'Cash' | 'Card' | 'EBT Food' | 'EBT Cash'; amountCents: number }
export interface Transaction { id: string; lane: number; cashier: string; time: string; lines: { name: string; qty: number; weightMilliLb?: number; amountCents: number }[]; subtotalCents: number; discountCents: number; taxCents: number; totalCents: number; payments: Payment[]; customer?: string; status: 'completed' | 'voided' | 'returned' }
export interface PurchaseOrder { id: string; vendorId: string; status: 'draft' | 'sent' | 'received'; lines: { productId: string; qty: number; costCents: number }[]; eta: string }
export const fmt = (c: number) => (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(2);
export const margin = (p: Product) => Math.round(((p.priceCents - p.costCents) / p.priceCents) * 100);

export const departments: Department[] = [
  { id: 'produce', name: 'Produce', color: '#22c55e' }, { id: 'meat', name: 'Meat & Deli', color: '#ef4444' },
  { id: 'dairy', name: 'Dairy & Eggs', color: '#38bdf8' }, { id: 'bakery', name: 'Bakery', color: '#f59e0b' },
  { id: 'grocery', name: 'Center Store', color: '#a78bfa' }, { id: 'frozen', name: 'Frozen', color: '#67e8f9' },
  { id: 'beverage', name: 'Beverage & Alcohol', color: '#fb7185' }, { id: 'household', name: 'Household', color: '#94a3b8' },
];
export const vendors: Vendor[] = [
  { id: 'v1', name: 'Heartland Wholesale Foods', leadDays: 2 }, { id: 'v2', name: 'Iowa Fresh Produce Co.', leadDays: 1 },
  { id: 'v3', name: 'Prairie Dairy Farms', leadDays: 2 }, { id: 'v4', name: 'Midwest Beverage Distributors', leadDays: 3 },
];
let n = 0; const P = (p: Partial<Product> & Pick<Product, 'name' | 'deptId' | 'priceCents' | 'costCents'>): Product => ({
  id: 'p' + (++n), sku: 'SKU-' + (1000 + n), barcode: '0' + (40000000000 + n * 137), category: 'General', unit: 'each',
  taxClass: 'grocery', ebtEligible: true, vendorId: 'v1', onHand: 40, reorderPoint: 12, ...p,
});
export const seedProducts: Product[] = [
  P({ name: 'Bananas', deptId: 'produce', category: 'Fruit', unit: 'lb', plu: '4011', priceCents: 69, costCents: 38, vendorId: 'v2', onHand: 180, reorderPoint: 60 }),
  P({ name: 'Hass Avocado', deptId: 'produce', category: 'Fruit', plu: '4225', priceCents: 148, costCents: 82, vendorId: 'v2', onHand: 96 }),
  P({ name: 'Roma Tomatoes', deptId: 'produce', category: 'Vegetables', unit: 'lb', plu: '4087', priceCents: 129, costCents: 71, vendorId: 'v2', onHand: 8, reorderPoint: 30 }),
  P({ name: 'Ground Beef 80/20', deptId: 'meat', category: 'Beef', unit: 'lb', plu: '20101', priceCents: 549, costCents: 412, onHand: 64, expiry: '2026-12-28', lot: 'L-8841' }),
  P({ name: 'Chicken Breast', deptId: 'meat', category: 'Poultry', unit: 'lb', plu: '20155', priceCents: 429, costCents: 301, onHand: 52, expiry: '2026-12-29', lot: 'L-8842' }),
  P({ name: 'Sliced Turkey Deli', deptId: 'meat', category: 'Deli', unit: 'lb', plu: '20210', priceCents: 899, costCents: 612, onHand: 18, expiry: '2026-12-27', lot: 'L-8790' }),
  P({ name: 'Whole Milk 1 gal', deptId: 'dairy', category: 'Milk', priceCents: 389, costCents: 298, vendorId: 'v3', onHand: 74, expiry: '2027-01-06' }),
  P({ name: 'Large Eggs 12 ct', deptId: 'dairy', category: 'Eggs', priceCents: 349, costCents: 241, vendorId: 'v3', onHand: 11, reorderPoint: 24, expiry: '2027-01-12' }),
  P({ name: 'Shredded Cheddar 8 oz', deptId: 'dairy', category: 'Cheese', priceCents: 229, costCents: 149, vendorId: 'v3', onHand: 58 }),
  P({ name: 'White Sandwich Bread', deptId: 'bakery', category: 'Bread', priceCents: 199, costCents: 118, onHand: 43, expiry: '2026-12-30' }),
  P({ name: 'Glazed Donuts 6 ct', deptId: 'bakery', category: 'Sweet', priceCents: 499, costCents: 286, onHand: 16, expiry: '2026-12-27' }),
  P({ name: 'Basmati Rice 10 lb', deptId: 'grocery', category: 'Rice & Grains', priceCents: 1299, costCents: 914, onHand: 37 }),
  P({ name: 'Pasta Spaghetti 16 oz', deptId: 'grocery', category: 'Pasta', priceCents: 149, costCents: 86, onHand: 120 }),
  P({ name: 'Canned Tomatoes 14.5 oz', deptId: 'grocery', category: 'Canned', priceCents: 119, costCents: 68, onHand: 88 }),
  P({ name: 'Peanut Butter 28 oz', deptId: 'grocery', category: 'Spreads', priceCents: 549, costCents: 389, onHand: 29 }),
  P({ name: 'Frozen Mixed Vegetables', deptId: 'frozen', category: 'Vegetables', priceCents: 179, costCents: 104, onHand: 66 }),
  P({ name: 'Vanilla Ice Cream 1.5 qt', deptId: 'frozen', category: 'Dessert', priceCents: 449, costCents: 297, onHand: 34 }),
  P({ name: 'Cola 12 pk', deptId: 'beverage', category: 'Soda', priceCents: 699, costCents: 472, taxClass: 'general', ebtEligible: true, vendorId: 'v4', onHand: 48 }),
  P({ name: 'Orange Juice 52 oz', deptId: 'beverage', category: 'Juice', priceCents: 379, costCents: 251, vendorId: 'v4', onHand: 41 }),
  P({ name: 'Craft IPA 6 pk', deptId: 'beverage', category: 'Beer', priceCents: 1099, costCents: 764, taxClass: 'alcohol', ageRestricted: 21, ebtEligible: false, vendorId: 'v4', onHand: 26 }),
  P({ name: 'Red Wine 750 ml', deptId: 'beverage', category: 'Wine', priceCents: 1399, costCents: 921, taxClass: 'alcohol', ageRestricted: 21, ebtEligible: false, vendorId: 'v4', onHand: 19 }),
  P({ name: 'Paper Towels 6 rolls', deptId: 'household', category: 'Paper', priceCents: 899, costCents: 603, taxClass: 'general', ebtEligible: false, onHand: 31 }),
  P({ name: 'Laundry Detergent 100 oz', deptId: 'household', category: 'Cleaning', priceCents: 1199, costCents: 842, taxClass: 'general', ebtEligible: false, onHand: 9, reorderPoint: 10 }),
  P({ name: 'Rotisserie Chicken', deptId: 'meat', category: 'Hot Deli', priceCents: 799, costCents: 498, taxClass: 'general', ebtEligible: false, onHand: 14, expiry: '2026-12-26' }),
];
export const seedPromos: Promo[] = [
  { id: 'pr1', name: 'Avocado Sale $1.00', kind: 'sale', productIds: ['p2'], salePriceCents: 100, active: true },
  { id: 'pr2', name: 'Pasta BOGO Free', kind: 'bogo', productIds: ['p13'], buyQty: 1, getQty: 1, active: true },
  { id: 'pr3', name: 'Canned Goods Mix & Match 4/$4', kind: 'mixmatch', productIds: ['p14'], buyQty: 4, groupPriceCents: 400, active: true },
  { id: 'pr4', name: 'Loyalty Milk $3.49', kind: 'loyalty', productIds: ['p7'], salePriceCents: 349, loyaltyOnly: true, active: true },
];
export const seedCustomers: Customer[] = [
  { id: 'c1', name: 'Maria Gonzalez', phone: '515-555-0142', points: 1240, tier: 'Gold' },
  { id: 'c2', name: 'James Carter', phone: '515-555-0187', points: 386, tier: 'Standard' },
  { id: 'c3', name: 'Priya Nair', phone: '515-555-0119', points: 862, tier: 'Gold' },
  { id: 'c4', name: 'Tom Becker', phone: '515-555-0163', points: 95, tier: 'Standard' },
];
export const seedLanes: Lane[] = [
  { id: 1, cashier: 'Aisha K.', status: 'busy', queue: 3, salesCents: 184230, txns: 96 },
  { id: 2, cashier: 'Diego R.', status: 'open', queue: 1, salesCents: 151884, txns: 81 },
  { id: 3, cashier: '—', status: 'closed', queue: 0, salesCents: 96410, txns: 52 },
  { id: 4, cashier: 'Self-checkout', status: 'self-checkout', queue: 2, salesCents: 74322, txns: 118 },
];
export const seedPOs: PurchaseOrder[] = [
  { id: 'PO-1042', vendorId: 'v2', status: 'sent', eta: '2026-12-27', lines: [{ productId: 'p3', qty: 60, costCents: 71 }, { productId: 'p1', qty: 120, costCents: 38 }] },
  { id: 'PO-1043', vendorId: 'v3', status: 'draft', eta: '2026-12-29', lines: [{ productId: 'p8', qty: 48, costCents: 241 }] },
  { id: 'PO-1039', vendorId: 'v1', status: 'received', eta: '2026-12-24', lines: [{ productId: 'p12', qty: 40, costCents: 914 }] },
];

// ---- Pricing engine (integer cents) ----
export interface PricedLine { product: Product; qty: number; weightMilliLb?: number; unitPriceCents: number; grossCents: number; discountCents: number; netCents: number; taxCents: number; promoName?: string }
export function priceCart(cart: CartLine[], products: Product[], promos: Promo[], hasLoyalty: boolean) {
  const lines: PricedLine[] = cart.map(cl => {
    const product = products.find(p => p.id === cl.productId)!;
    const gross = product.unit === 'lb' ? Math.round(product.priceCents * (cl.weightMilliLb ?? 1000) / 1000) : product.priceCents * cl.qty;
    let discount = 0, promoName: string | undefined;
    for (const pr of promos.filter(x => x.active && x.productIds.includes(product.id))) {
      if (pr.loyaltyOnly && !hasLoyalty) continue;
      if ((pr.kind === 'sale' || pr.kind === 'loyalty') && pr.salePriceCents != null) {
        const units = product.unit === 'lb' ? (cl.weightMilliLb ?? 1000) / 1000 : cl.qty;
        const d = Math.round((product.priceCents - pr.salePriceCents) * units);
        if (d > discount) { discount = d; promoName = pr.name; }
      } else if (pr.kind === 'bogo' && pr.buyQty && pr.getQty) {
        const free = Math.floor(cl.qty / (pr.buyQty + pr.getQty)) * pr.getQty;
        const d = free * product.priceCents;
        if (d > discount) { discount = d; promoName = pr.name; }
      } else if (pr.kind === 'mixmatch' && pr.buyQty && pr.groupPriceCents != null) {
        const groups = Math.floor(cl.qty / pr.buyQty);
        const d = groups * (pr.buyQty * product.priceCents - pr.groupPriceCents);
        if (d > 0 && d > discount) { discount = d; promoName = pr.name; }
      }
    }
    const net = gross - discount;
    const tax = Math.round(net * TAX_RATES[product.taxClass] / 10000);
    return { product, qty: cl.qty, weightMilliLb: cl.weightMilliLb, unitPriceCents: product.priceCents, grossCents: gross, discountCents: discount, netCents: net, taxCents: tax, promoName };
  });
  const subtotal = lines.reduce((s, l) => s + l.grossCents, 0);
  const discount = lines.reduce((s, l) => s + l.discountCents, 0);
  const tax = lines.reduce((s, l) => s + l.taxCents, 0);
  const total = subtotal - discount + tax;
  const ebtEligible = lines.filter(l => l.product.ebtEligible).reduce((s, l) => s + l.netCents, 0); // EBT pays no tax on food
  return { lines, subtotal, discount, tax, total, ebtEligible, nonEbt: total - ebtEligible };
}
export const needsAgeCheck = (cart: CartLine[], products: Product[]) =>
  Math.max(0, ...cart.map(c => products.find(p => p.id === c.productId)?.ageRestricted ?? 0));
