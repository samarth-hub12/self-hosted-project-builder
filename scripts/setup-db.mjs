import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";

const databasePath = process.env["LOCAL_LOOP_DB_PATH"]
  ? resolve(process.env["LOCAL_LOOP_DB_PATH"])
  : resolve(homedir(), ".local/share/local-loop/local-loop.sqlite");

mkdirSync(dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_roles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('customer', 'vendor', 'admin')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    business_name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(id),
    phone TEXT NOT NULL,
    whatsapp TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL,
    locality TEXT NOT NULL,
    pincode TEXT NOT NULL,
    logo_url TEXT,
    cover_image_url TEXT,
    opening_hours TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    rejection_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    category_id TEXT NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT NOT NULL,
    price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
    discount_price_paise INTEGER CHECK (discount_price_paise IS NULL OR (discount_price_paise >= 0 AND discount_price_paise <= price_paise)),
    stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
    image_url TEXT,
    availability INTEGER NOT NULL DEFAULT 1 CHECK (availability IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'unavailable', 'archived')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (vendor_id, slug)
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id TEXT PRIMARY KEY,
    customer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    message TEXT NOT NULL,
    fulfilment_type TEXT NOT NULL DEFAULT 'pickup',
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'accepted', 'rejected', 'completed', 'cancelled')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_vendors_status ON vendors(status);
  CREATE INDEX IF NOT EXISTS idx_vendors_locality ON vendors(locality COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_products_vendor_status ON products(vendor_id, status);
  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
  CREATE INDEX IF NOT EXISTS idx_enquiries_vendor_status ON enquiries(vendor_id, status);
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
`);

const now = new Date().toISOString();
const categories = [
  ["groceries", "Groceries", "Everyday food and household essentials."],
  ["bakery", "Bakery", "Fresh bread, cakes, and baked goods."],
  ["fashion", "Fashion", "Clothing, accessories, and local labels."],
  ["home-living", "Home & Living", "Furniture, décor, and useful home goods."],
  ["stationery", "Stationery", "School, office, and art supplies."],
  ["electronics", "Electronics", "Devices, accessories, and repairs."],
  ["health-beauty", "Health & Beauty", "Personal care and wellness products."],
];
const insertCategory = db.prepare(
  "INSERT OR IGNORE INTO categories (id, name, slug, description, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
);
for (const [slug, name, description] of categories) {
  insertCategory.run(slug, name, slug, description, now);
}

db.close();
console.log(`Local Loop database is ready at ${databasePath}`);