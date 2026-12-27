import { useMemo, useState } from 'react';
import { ShoppingCart, LayoutDashboard, Package, Tags, Truck, Users, BarChart3, ScrollText, Search, Plus, Minus, Trash2, CreditCard, Banknote, Receipt, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import StoreScene from './scene';
import { departments, vendors, seedProducts, seedPromos, seedCustomers, seedLanes, seedPOs, priceCart, needsAgeCheck, fmt, margin, type Product, type CartLine, type Transaction, type Payment } from './domain';

const TABS = [['dashboard', 'Dashboard', LayoutDashboard], ['checkout', 'Checkout Lane', ShoppingCart], ['products', 'Products & Inventory', Package], ['promos', 'Promotions', Tags], ['orders', 'Purchase Orders', Truck], ['customers', 'Customers & Loyalty', Users], ['reports', 'Reports', BarChart3], ['audit', 'Audit & Roles', ScrollText]] as const;
type Tab = typeof TABS[number][0];

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [products, setProducts] = useState(seedProducts);
  const [promos, setPromos] = useState(seedPromos);
  const [customers, setCustomers] = useState(seedCustomers);
  const [lanes, setLanes] = useState(seedLanes);
  const [pos, setPos] = useState(seedPOs);
  const [cart, setCart] = useState<CartLine[]>([{ productId: 'p1', qty: 1, weightMilliLb: 2140 }, { productId: 'p2', qty: 3 }, { productId: 'p13', qty: 2 }, { productId: 'p7', qty: 1 }]);
  const [customerId, setCustomerId] = useState('c1');
  const [laneId, setLaneId] = useState(1);
  const [camera, setCamera] = useState('overview');
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [ageVerified, setAgeVerified] = useState(false);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [receipt, setReceipt] = useState<Transaction | null>(null);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [audit, setAudit] = useState<string[]>(['09:02 Lane 1 opened — Aisha K. (cashier)', '09:14 Price check override approved — Diego R. (manager)', '10:31 PO-1039 received — Heartland Wholesale', '11:05 Age verification passed Lane 2 — ID scanned']);
  const [role, setRole] = useState<'cashier' | 'manager' | 'owner'>('manager');
  const log = (s: string) => setAudit(a => [new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + s, ...a]);
  const customer = customers.find(c => c.id === customerId);
  const priced = useMemo(() => priceCart(cart, products, promos, !!customer), [cart, products, promos, customer]);
  const ageReq = needsAgeCheck(cart, products);
  const paid = payments.reduce((s, p) => s + p.amountCents, 0);
  const lowStock = products.filter(p => p.onHand <= p.reorderPoint);
  const expiring = products.filter(p => p.expiry && p.expiry <= '2026-12-28');
  const daySales = lanes.reduce((s, l) => s + l.salesCents, 0) + txns.filter(t => t.status === 'completed').reduce((s, t) => s + t.totalCents, 0);
  const dayTxns = lanes.reduce((s, l) => s + l.txns, 0) + txns.length;

  const addToCart = (p: Product) => {
    setAgeVerified(false);
    setCart(c => { const ex = c.find(l => l.productId === p.id); if (ex) return c.map(l => l.productId === p.id ? { ...l, qty: l.qty + 1, weightMilliLb: p.unit === 'lb' ? (l.weightMilliLb ?? 1000) + 500 : l.weightMilliLb } : l); return [...c, { productId: p.id, qty: 1, weightMilliLb: p.unit === 'lb' ? 1000 : undefined }]; });
  };
  const scan = () => { const q = query.trim().toLowerCase(); const p = products.find(x => x.barcode === q || x.plu === q || x.sku.toLowerCase() === q || x.name.toLowerCase().includes(q)); if (p) { addToCart(p); log(`Scanned ${p.name} (${p.plu ? 'PLU ' + p.plu : p.barcode}) Lane ${laneId}`); setQuery(''); } };
  const pay = (method: Payment['method'], amount: number) => { if (amount > 0) setPayments(p => [...p, { method, amountCents: amount }]); };
  const completeSale = () => {
    const txn: Transaction = { id: 'TXN-' + (10480 + txns.length), lane: laneId, cashier: lanes.find(l => l.id === laneId)?.cashier ?? 'Aisha K.', time: new Date().toLocaleTimeString(), lines: priced.lines.map(l => ({ name: l.product.name, qty: l.qty, weightMilliLb: l.weightMilliLb, amountCents: l.netCents })), subtotalCents: priced.subtotal, discountCents: priced.discount, taxCents: priced.tax, totalCents: priced.total, payments, customer: customer?.name, status: 'completed' };
    setTxns(t => [txn, ...t]); setReceipt(txn);
    setProducts(ps => ps.map(p => { const l = cart.find(c => c.productId === p.id); return l ? { ...p, onHand: Math.max(0, p.onHand - (p.unit === 'lb' ? Math.ceil((l.weightMilliLb ?? 1000) / 1000) : l.qty)) } : p; }));
    if (customer) setCustomers(cs => cs.map(c => c.id === customer.id ? { ...c, points: c.points + Math.floor(priced.total / 100) } : c));
    log(`Sale ${txn.id} ${fmt(txn.totalCents)} Lane ${laneId} (${payments.map(p => p.method).join(' + ')})`);
    setCart([]); setPayments([]); setAgeVerified(false);
  };
  const deptName = (id: string) => departments.find(d => d.id === id)?.name ?? id;
  const filtered = products.filter(p => (deptFilter === 'all' || p.deptId === deptFilter) && (p.name + p.sku + p.barcode + (p.plu ?? '')).toLowerCase().includes(query.toLowerCase()));
  const card = 'rounded-xl bg-white p-4 shadow-sm border border-slate-200';
  const btn = 'rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#0b1220] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 font-black">A</div>
          <div className="mr-auto"><h1 className="text-xl font-extrabold">AisleBay <span className="text-emerald-400">Grocery POS</span></h1><p className="text-xs text-slate-400">Demo store · Prairie Fresh Market, Waukee IA · seed data only · by IT247PRO</p></div>
          <label className="text-xs text-slate-400">Role <select value={role} onChange={e => setRole(e.target.value as never)} className="ml-1 rounded bg-slate-800 px-2 py-1 text-white"><option>cashier</option><option>manager</option><option>owner</option></select></label>
          <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">DEMO DATA</span>
        </div>
        <nav className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 pb-3">{TABS.map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${tab === id ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}><Icon size={15} />{label}</button>)}</nav>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 p-4">
        {tab === 'dashboard' && <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[['Today sales', fmt(daySales)], ['Transactions', String(dayTxns)], ['Avg basket', fmt(Math.round(daySales / Math.max(1, dayTxns)))], ['Low-stock alerts', String(lowStock.length)]].map(([k, v]) => <div key={k} className={card}><p className="text-xs font-bold uppercase text-slate-500">{k}</p><p className="mt-1 text-2xl font-extrabold">{v}</p></div>)}
          </div>
          <div className={card}>
            <div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="mr-auto font-bold">Store floor — aisles & checkout lanes (click a lane)</h2>{['overview', 'lanes', 'aisles'].map(c => <button key={c} onClick={() => setCamera(c)} className={`rounded-lg px-3 py-1 text-xs font-bold capitalize ${camera === c ? 'bg-emerald-600 text-white' : 'bg-slate-200'}`}>{c}</button>)}</div>
            <StoreScene lanes={lanes} selected={laneId} onSelect={setLaneId} camera={camera} />
            <div className="mt-3 grid gap-2 md:grid-cols-4">{lanes.map(l => <button key={l.id} onClick={() => setLaneId(l.id)} className={`rounded-lg border p-3 text-left ${laneId === l.id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}><b>Lane {l.id}</b> · {l.status}<br /><span className="text-xs text-slate-500">{l.cashier} · queue {l.queue} · {l.txns} txns · {fmt(l.salesCents)}</span></button>)}</div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className={card}><h3 className="mb-2 flex items-center gap-2 font-bold"><AlertTriangle size={16} className="text-amber-500" />Needs attention</h3>{lowStock.map(p => <p key={p.id} className="py-1 text-sm">Low stock: <b>{p.name}</b> — {p.onHand} left (reorder at {p.reorderPoint})</p>)}{expiring.map(p => <p key={p.id} className="py-1 text-sm">Expiring {p.expiry}: <b>{p.name}</b> lot {p.lot ?? '—'}</p>)}</div>
            <div className={card}><h3 className="mb-2 font-bold">Activity</h3>{audit.slice(0, 6).map((a, i) => <p key={i} className="py-1 text-sm text-slate-600">{a}</p>)}</div>
          </div>
        </>}
        {tab === 'checkout' && <div className="grid gap-4 lg:grid-cols-5">
          <div className={`${card} lg:col-span-3`}>
            <div className="mb-3 flex flex-wrap gap-2">
              <div className="flex flex-1 gap-2"><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && scan()} placeholder="Scan barcode / PLU (try 4011) / search…" className="w-full rounded-lg border px-3 py-2" /><button onClick={scan} className={btn}><Search size={15} /></button></div>
              <select value={laneId} onChange={e => setLaneId(+e.target.value)} className="rounded-lg border px-2">{lanes.map(l => <option key={l.id} value={l.id}>Lane {l.id} — {l.cashier}</option>)}</select>
              <select value={customerId} onChange={e => setCustomerId(e.target.value)} className="rounded-lg border px-2"><option value="">No loyalty</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.points} pts)</option>)}</select>
            </div>
            <div className="mb-3 flex flex-wrap gap-1"><button onClick={() => setDeptFilter('all')} className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold">All</button>{departments.map(d => <button key={d.id} onClick={() => setDeptFilter(d.id)} className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: d.color }}>{d.name}</button>)}</div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3">{filtered.map(p => <button key={p.id} onClick={() => addToCart(p)} className="rounded-lg border p-3 text-left hover:border-emerald-500"><b className="text-sm">{p.name}</b><br /><span className="text-xs text-slate-500">{p.plu ? 'PLU ' + p.plu + ' · ' : ''}{fmt(p.priceCents)}{p.unit === 'lb' ? '/lb' : ''}{p.ageRestricted ? ` · ${p.ageRestricted}+` : ''}{p.ebtEligible ? ' · EBT' : ''} · {p.onHand} on hand</span></button>)}</div>
          </div>
          <div className={`${card} lg:col-span-2`}>
            <h2 className="mb-2 font-bold">Basket — Lane {laneId}</h2>
            {priced.lines.length === 0 && <p className="text-sm text-slate-500">Scan or tap items to start a sale.</p>}
            {priced.lines.map(l => <div key={l.product.id} className="flex items-center gap-2 border-b py-2 text-sm">
              <div className="mr-auto"><b>{l.product.name}</b>{l.promoName && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">{l.promoName}</span>}<br /><span className="text-xs text-slate-500">{fmt(l.unitPriceCents)}{l.product.unit === 'lb' ? '/lb' : ''}{l.discountCents ? ` · saved ${fmt(l.discountCents)}` : ''}</span></div>
              {l.product.unit === 'lb'
                ? <input type="number" step="0.01" min="0.01" value={((l.weightMilliLb ?? 1000) / 1000).toFixed(2)} onChange={e => setCart(c => c.map(x => x.productId === l.product.id ? { ...x, weightMilliLb: Math.max(10, Math.round(parseFloat(e.target.value || '0') * 1000)) } : x))} className="w-20 rounded border px-2 py-1" aria-label="weight lb" />
                : <span className="flex items-center gap-1"><button onClick={() => setCart(c => c.map(x => x.productId === l.product.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))}><Minus size={14} /></button><b>{l.qty}</b><button onClick={() => addToCart(l.product)}><Plus size={14} /></button></span>}
              <b className="w-16 text-right">{fmt(l.netCents)}</b>
              <button onClick={() => setCart(c => c.filter(x => x.productId !== l.product.id))} className="text-red-500"><Trash2 size={15} /></button>
            </div>)}
            <div className="space-y-1 pt-3 text-sm">
              <p className="flex justify-between"><span>Subtotal</span><span>{fmt(priced.subtotal)}</span></p>
              <p className="flex justify-between text-emerald-700"><span>Promotions</span><span>-{fmt(priced.discount)}</span></p>
              <p className="flex justify-between"><span>Tax (by class)</span><span>{fmt(priced.tax)}</span></p>
              <p className="flex justify-between text-lg font-extrabold"><span>Total</span><span>{fmt(priced.total)}</span></p>
              <p className="flex justify-between rounded bg-sky-50 px-2 py-1 text-sky-800"><span>EBT-eligible portion</span><b>{fmt(priced.ebtEligible)}</b></p>
              <p className="flex justify-between px-2 text-slate-500"><span>Non-EBT remainder</span><span>{fmt(priced.nonEbt)}</span></p>
            </div>
            {ageReq > 0 && !ageVerified && <button onClick={() => { setAgeVerified(true); log(`Age verification passed Lane ${laneId} — ${ageReq}+ ID checked`); }} className="mt-3 w-full rounded-lg bg-red-600 py-2.5 font-bold text-white">⚠ Verify customer is {ageReq}+ — tap after ID check</button>}
            {ageReq > 0 && ageVerified && <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 p-2 text-sm font-bold text-emerald-700"><CheckCircle2 size={16} />Age verified</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button disabled={!cart.length} onClick={() => pay('EBT Food', Math.min(priced.ebtEligible, priced.total - paid))} className="rounded-lg bg-sky-600 py-2 font-bold text-white disabled:opacity-40">EBT Food {fmt(Math.min(priced.ebtEligible, Math.max(0, priced.total - paid)))}</button>
              <button disabled={!cart.length} onClick={() => pay('Card', priced.total - paid)} className="flex items-center justify-center gap-1 rounded-lg bg-slate-900 py-2 font-bold text-white disabled:opacity-40"><CreditCard size={15} />Card {fmt(Math.max(0, priced.total - paid))}</button>
              <button disabled={!cart.length} onClick={() => pay('Cash', priced.total - paid)} className="flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-2 font-bold text-white disabled:opacity-40"><Banknote size={15} />Cash exact</button>
              <button disabled={!cart.length} onClick={() => pay('Cash', Math.ceil((priced.total - paid) / 2000) * 2000)} className="rounded-lg bg-emerald-100 py-2 font-bold text-emerald-800 disabled:opacity-40">Cash $20s</button>
            </div>
            {payments.length > 0 && <div className="mt-2 text-sm">{payments.map((p, i) => <p key={i} className="flex justify-between"><span>{p.method}</span><span>{fmt(p.amountCents)}</span></p>)}<p className="flex justify-between font-bold"><span>{paid >= priced.total ? 'Change due' : 'Balance due'}</span><span>{fmt(Math.abs(priced.total - paid))}</span></p></div>}
            <button disabled={!cart.length || paid < priced.total || (ageReq > 0 && !ageVerified)} onClick={completeSale} className="mt-3 w-full rounded-lg bg-emerald-600 py-3 text-lg font-extrabold text-white disabled:opacity-40">Complete sale · {fmt(priced.total)}</button>
            {role !== 'cashier' && cart.length > 0 && <button onClick={() => { log(`Basket voided Lane ${laneId} by ${role}`); setCart([]); setPayments([]); }} className="mt-2 w-full rounded-lg bg-red-50 py-2 text-sm font-bold text-red-600">Void basket (manager)</button>}
          </div>
        </div>}
        {tab === 'products' && <div className={card}>
          <div className="mb-3 flex flex-wrap gap-2"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, SKU, barcode, PLU…" className="flex-1 rounded-lg border px-3 py-2" /><select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className="rounded-lg border px-2"><option value="all">All departments</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2">Product</th><th>Dept</th><th>Barcode / PLU</th><th>Cost</th><th>Price</th><th>Margin</th><th>Tax</th><th>EBT</th><th>On hand</th><th>Expiry / Lot</th></tr></thead>
            <tbody>{filtered.map(p => <tr key={p.id} className="border-b"><td className="py-2"><b>{p.name}</b><br /><span className="text-xs text-slate-500">{p.sku} · {p.category} · {vendors.find(v => v.id === p.vendorId)?.name}</span></td><td>{deptName(p.deptId)}</td><td className="font-mono text-xs">{p.barcode}{p.plu ? ` / PLU ${p.plu}` : ''}</td><td>{fmt(p.costCents)}</td><td><b>{fmt(p.priceCents)}{p.unit === 'lb' ? '/lb' : ''}</b></td><td>{margin(p)}%</td><td>{p.taxClass}{p.ageRestricted ? ` ${p.ageRestricted}+` : ''}</td><td>{p.ebtEligible ? '✓' : '—'}</td><td className={p.onHand <= p.reorderPoint ? 'font-bold text-red-600' : ''}>{p.onHand}{p.onHand <= p.reorderPoint ? ' ⚠' : ''}</td><td className="text-xs">{p.expiry ?? '—'}{p.lot ? ' · ' + p.lot : ''}</td></tr>)}</tbody></table></div>
        </div>}
        {tab === 'promos' && <div className="grid gap-3 md:grid-cols-2">{promos.map(pr => <div key={pr.id} className={card}><div className="flex items-center justify-between"><b>{pr.name}</b><button disabled={role === 'cashier'} onClick={() => { setPromos(ps => ps.map(x => x.id === pr.id ? { ...x, active: !x.active } : x)); log(`Promo ${pr.name} ${pr.active ? 'deactivated' : 'activated'} by ${role}`); }} className={`rounded-full px-3 py-1 text-xs font-bold text-white ${pr.active ? 'bg-emerald-600' : 'bg-slate-400'}`}>{pr.active ? 'Active' : 'Off'}</button></div><p className="mt-1 text-sm capitalize text-slate-500">{pr.kind} · {pr.productIds.map(id => products.find(p => p.id === id)?.name).join(', ')}{pr.loyaltyOnly ? ' · loyalty members only' : ''}</p></div>)}
          <div className={card}><b>Stacking rule</b><p className="mt-1 text-sm text-slate-600">Best single promotion per line wins — sale, BOGO, mix & match and loyalty prices never stack on the same item. EBT eligibility is calculated after discounts; tax applies by tax class on the discounted net.</p></div></div>}
        {tab === 'orders' && <div className="space-y-3">{pos.map(po => <div key={po.id} className={card}><div className="flex flex-wrap items-center gap-2"><b>{po.id}</b><span>{vendors.find(v => v.id === po.vendorId)?.name}</span><span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold capitalize">{po.status}</span><span className="text-sm text-slate-500">ETA {po.eta}</span><b className="ml-auto">{fmt(po.lines.reduce((s, l) => s + l.qty * l.costCents, 0))}</b>
          {po.status !== 'received' && <button onClick={() => { setPos(ps => ps.map(x => x.id === po.id ? { ...x, status: x.status === 'draft' ? 'sent' : 'received' } : x)); if (po.status === 'sent') setProducts(ps => ps.map(p => { const l = po.lines.find(x => x.productId === p.id); return l ? { ...p, onHand: p.onHand + l.qty } : p; })); log(`${po.id} ${po.status === 'draft' ? 'sent to vendor' : 'received into inventory'}`); }} className={btn}>{po.status === 'draft' ? 'Send to vendor' : 'Receive stock'}</button>}</div>
          {po.lines.map(l => <p key={l.productId} className="py-1 text-sm text-slate-600">{products.find(p => p.id === l.productId)?.name} × {l.qty} @ {fmt(l.costCents)}</p>)}</div>)}
          <button onClick={() => { const id = 'PO-' + (1044 + pos.length); setPos(ps => [{ id, vendorId: 'v2', status: 'draft', eta: '2026-12-30', lines: lowStock.slice(0, 3).map(p => ({ productId: p.id, qty: p.reorderPoint * 2, costCents: p.costCents })) }, ...ps]); log(`${id} auto-drafted from low-stock alerts`); }} className={btn}>Auto-draft PO from low stock</button></div>}
        {tab === 'customers' && <div className="grid gap-3 md:grid-cols-2">{customers.map(c => <div key={c.id} className={card}><b>{c.name}</b> <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{c.tier}</span><p className="text-sm text-slate-500">{c.phone} · {c.points} points ({fmt(c.points)} reward value) · earns 1 pt / $1</p></div>)}</div>}
        {tab === 'reports' && <div className="grid gap-3 md:grid-cols-2">
          <div className={card}><h3 className="mb-2 font-bold">Sales by department (today, demo)</h3>{departments.map((d, i) => { const v = [412, 388, 296, 154, 521, 188, 264, 97][i] * 100; return <div key={d.id} className="py-1"><div className="flex justify-between text-sm"><span>{d.name}</span><b>{fmt(v)}</b></div><div className="h-2 rounded bg-slate-200"><div className="h-2 rounded" style={{ width: (v / 521) + '%', background: d.color }} /></div></div>; })}</div>
          <div className="space-y-3"><div className={card}><h3 className="mb-2 font-bold">Z-report — Lane 1 shift</h3><p className="text-sm">Gross {fmt(lanes[0].salesCents)} · {lanes[0].txns} txns · Cash 38% / Card 47% / EBT 15% · Voids 2 · Returns 1 · Expected drawer {fmt(41230)}</p></div>
            <div className={card}><h3 className="mb-2 font-bold">Shrink & expiry watch</h3>{expiring.map(p => <p key={p.id} className="py-1 text-sm">{p.name}: {p.onHand} units expiring {p.expiry} — markdown or donate</p>)}<p className="py-1 text-sm">Fresh shrink this week: 1.8% of produce sales (demo)</p></div>
            <div className={card}><h3 className="mb-2 font-bold">Top sellers</h3>{['Bananas', 'Whole Milk 1 gal', 'Ground Beef 80/20', 'Basmati Rice 10 lb', 'Large Eggs 12 ct'].map((s, i) => <p key={s} className="py-1 text-sm">{i + 1}. {s}</p>)}</div></div>
        </div>}
        {tab === 'audit' && <div className="grid gap-3 md:grid-cols-2">
          <div className={card}><h3 className="mb-2 font-bold">Audit log</h3>{audit.map((a, i) => <p key={i} className="border-b py-1.5 text-sm text-slate-600">{a}</p>)}</div>
          <div className={card}><h3 className="mb-2 font-bold">Roles & permissions</h3>
            {[['Cashier', 'Ring sales, age check, split tender, receipt reprint'], ['Manager', '+ voids, returns, price overrides, promos, receive POs'], ['Owner', '+ cost/margin, vendors, tax classes, Z-report, user admin']].map(([r, d]) => <p key={r} className="py-1.5 text-sm"><b className="capitalize">{r}</b> — {d}</p>)}
            <h3 className="mb-2 mt-4 font-bold">Recent transactions</h3>{txns.length === 0 && <p className="text-sm text-slate-500">Complete a checkout sale to see it here.</p>}
            {txns.map(t => <div key={t.id} className="flex items-center gap-2 border-b py-1.5 text-sm"><span className="mr-auto">{t.id} · Lane {t.lane} · {fmt(t.totalCents)} · {t.status}</span>{t.status === 'completed' && role !== 'cashier' && <><button onClick={() => { setTxns(ts => ts.map(x => x.id === t.id ? { ...x, status: 'voided' } : x)); log(`${t.id} voided by ${role}`); }} className="font-bold text-red-600">Void</button><button onClick={() => { setTxns(ts => ts.map(x => x.id === t.id ? { ...x, status: 'returned' } : x)); log(`${t.id} returned by ${role}`); }} className="font-bold text-amber-600">Return</button></>}</div>)}
          </div></div>}
      </main>
      {receipt && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setReceipt(null)}>
        <div className="w-full max-w-sm rounded-xl bg-white p-5 font-mono text-sm shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex justify-between"><b className="flex items-center gap-2"><Receipt size={16} />Prairie Fresh Market</b><button onClick={() => setReceipt(null)}><X size={16} /></button></div>
          <p className="text-xs text-slate-500">Waukee, IA · {receipt.id} · Lane {receipt.lane} · {receipt.cashier}<br />{receipt.time}{receipt.customer ? ' · ' + receipt.customer : ''}</p>
          <div className="my-3 border-y border-dashed py-2">{receipt.lines.map((l, i) => <p key={i} className="flex justify-between"><span>{l.name} {l.weightMilliLb ? (l.weightMilliLb / 1000).toFixed(2) + ' lb' : '×' + l.qty}</span><span>{fmt(l.amountCents)}</span></p>)}</div>
          <p className="flex justify-between"><span>Subtotal</span><span>{fmt(receipt.subtotalCents)}</span></p>
          <p className="flex justify-between"><span>Discounts</span><span>-{fmt(receipt.discountCents)}</span></p>
          <p className="flex justify-between"><span>Tax</span><span>{fmt(receipt.taxCents)}</span></p>
          <p className="flex justify-between text-base font-bold"><span>TOTAL</span><span>{fmt(receipt.totalCents)}</span></p>
          {receipt.payments.map((p, i) => <p key={i} className="flex justify-between"><span>{p.method}</span><span>{fmt(p.amountCents)}</span></p>)}
          <p className="mt-3 text-center text-xs">Thank you! · Demo receipt — no real payment processed</p>
          <button onClick={() => window.print()} className="mt-3 w-full rounded-lg bg-slate-900 py-2 font-sans font-bold text-white">Print receipt</button>
        </div></div>}
      <footer className="mx-auto max-w-7xl p-4 text-center text-xs text-slate-500">AisleBay demo by <a className="font-bold text-emerald-700" href="https://it247pro.com/pos-grocery">IT247PRO</a> · Seed/demo data only · Custom grocery POS development — scales, EBT split tender, PLU weighed items, loyalty, perishables.</footer>
    </div>
  );
}
