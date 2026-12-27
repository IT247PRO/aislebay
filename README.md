# AisleBay — Grocery POS Demo

Interactive grocery point-of-sale demo by [IT247PRO](https://it247pro.com/pos-grocery) (Waukee, Iowa). Seed/demo data only — no real payments.

## What it does
- **Checkout lane**: barcode/PLU scan (try PLU `4011`), weighed items priced per lb, age-verification prompt for 21+ items, EBT-eligible split tender, cash/card/EBT split payments, change due, printable receipt
- **Promotions engine**: sale price, BOGO, mix & match, loyalty-only pricing — best single promo per line, no stacking; tax by class on discounted net; all money in integer cents
- **3D store floor**: Three.js aisles + checkout lanes, click a lane, status beacons, queue carts, camera presets
- **Products & inventory**: SKU/barcode/PLU, department/category, cost/price/margin, tax class, EBT flag, vendor, on-hand, reorder point, lot/expiry (perishables)
- **Purchase orders**: draft → sent → received into inventory, auto-draft from low-stock alerts
- **Customers & loyalty**: points, tiers, loyalty pricing at lane
- **Reports**: sales by department, Z-report, shrink/expiry watch, top sellers
- **Roles & audit**: cashier/manager/owner permissions, voids/returns, full audit log

## Run
```bash
npm install
npm run dev
```

Built with Vite + React + TypeScript + Three.js. Custom grocery POS development: https://it247pro.com/pos-grocery

## Screenshot
![AisleBay demo render](docs/screenshot.svg)
