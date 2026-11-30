import { randomUUID } from "node:crypto";
import { getDatabase } from "./database.server";
import { getCurrentUser, insertAccount } from "./auth.server";
import { assertValidPrice, canManageOwnedRecord, isLocalProductImageUrl, isPublicListing } from "./marketplace-rules";
import type {
  Category,
  MarketplaceData,
  PublicProduct,
  PublicVendor,
  SessionUser,
  StoreData,
  VendorDashboardData,
  VendorStatus,
} from "./marketplace.types";

type CategoryRow = { id: string; name: string; slug: string; description: string; active: number };
type VendorRow = {
  id: string;
  businessName: string;
  slug: string;
  description: string;
  categoryId: string;
  categoryName: string;
  phone: string;
  whatsapp: string;
  address: string;
  locality: string;
  pincode: string;
  openingHours: string;
  status: VendorStatus;
  productCount: number;
};
type ProductRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  pricePaise: number;
  discountPricePaise: number | null;
  stockQuantity: number | null;
  imageUrl: string | null;
  availability: number;
  status: string;
  categoryId: string;
  categoryName: string;
  vendorId: string;
  vendorName: string;
  vendorSlug: string;
  locality: string;
  phone: string;
  whatsapp: string;
  updatedAt: string;
  vendorStatus: VendorStatus;
};

function categoryFromRow(row: CategoryRow): Category {
  return { ...row, active: row.active === 1 };
}

function vendorFromRow(row: VendorRow): PublicVendor {
  return row;
}

function productFromRow(row: ProductRow): PublicProduct | null {
  if (!isPublicListing(row.vendorStatus, row.status)) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    price: row.pricePaise / 100,
    discountPrice: row.discountPricePaise === null ? null : row.discountPricePaise / 100,
    stockQuantity: row.stockQuantity,
    imageUrl: row.imageUrl,
    availability: row.availability === 1 && row.status !== "unavailable",
    status: row.status,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    vendorSlug: row.vendorSlug,
    locality: row.locality,
    phone: row.phone,
    whatsapp: row.whatsapp,
    updatedAt: row.updatedAt,
  };
}

const productSelect = `
  SELECT products.id AS id, products.name AS name, products.slug AS slug,
    products.description AS description, products.price_paise AS pricePaise,
    products.discount_price_paise AS discountPricePaise, products.stock_quantity AS stockQuantity,
    products.image_url AS imageUrl, products.availability AS availability, products.status AS status,
    categories.id AS categoryId, categories.name AS categoryName,
    vendors.id AS vendorId, vendors.business_name AS vendorName, vendors.slug AS vendorSlug,
    vendors.locality AS locality, vendors.phone AS phone, vendors.whatsapp AS whatsapp,
    vendors.status AS vendorStatus, products.updated_at AS updatedAt
  FROM products
  JOIN vendors ON vendors.id = products.vendor_id
  JOIN categories ON categories.id = products.category_id
`;

function getVendorRow(vendorId: string): VendorRow | undefined {
  return getDatabase().prepare(`
    SELECT vendors.id AS id, vendors.business_name AS businessName, vendors.slug AS slug,
      vendors.description AS description, vendors.category_id AS categoryId,
      categories.name AS categoryName, vendors.phone AS phone, vendors.whatsapp AS whatsapp,
      vendors.address AS address, vendors.locality AS locality, vendors.pincode AS pincode,
      vendors.opening_hours AS openingHours, vendors.status AS status,
      (SELECT COUNT(*) FROM products WHERE products.vendor_id = vendors.id AND products.status != 'archived') AS productCount
    FROM vendors JOIN categories ON categories.id = vendors.category_id
    WHERE vendors.id = ?
  `).get(vendorId) as VendorRow | undefined;
}

function currentVendor(): { user: SessionUser; vendorId: string } {
  const user = getCurrentUser();
  if (!user || user.role !== "vendor" || !user.vendorId) {
    throw new Error("Sign in with a vendor account to continue.");
  }
  return { user, vendorId: user.vendorId };
}

function currentAdmin(): SessionUser {
  const user = getCurrentUser();
  if (!user || user.role !== "admin") throw new Error("Administrator access is required.");
  return user;
}

function toSlug(value: string): string {
  const slug = value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug.slice(0, 60) || "listing";
}

function insertAudit(adminId: string, action: string, entityType: string, entityId: string, details = ""): void {
  getDatabase().prepare(`
    INSERT INTO admin_audit (id, admin_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), adminId, action, entityType, entityId, details, new Date().toISOString());
}

export function getMarketplaceData(): MarketplaceData {
  const db = getDatabase();
  const categories = (db.prepare("SELECT id, name, slug, description, active FROM categories WHERE active = 1 ORDER BY name")
    .all() as CategoryRow[]).map(categoryFromRow);
  const vendors = (db.prepare(`
    SELECT vendors.id AS id, vendors.business_name AS businessName, vendors.slug AS slug,
      vendors.description AS description, vendors.category_id AS categoryId,
      categories.name AS categoryName, vendors.phone AS phone, vendors.whatsapp AS whatsapp,
      vendors.address AS address, vendors.locality AS locality, vendors.pincode AS pincode,
      vendors.opening_hours AS openingHours, vendors.status AS status,
      (SELECT COUNT(*) FROM products WHERE products.vendor_id = vendors.id AND products.status IN ('published', 'unavailable')) AS productCount
    FROM vendors JOIN categories ON categories.id = vendors.category_id
    WHERE vendors.status = 'approved'
    ORDER BY vendors.business_name COLLATE NOCASE
  `).all() as VendorRow[]).map(vendorFromRow);
  const rows = db.prepare(`${productSelect}
    WHERE vendors.status = 'approved' AND products.status IN ('published', 'unavailable')
    ORDER BY products.updated_at DESC LIMIT 500
  `).all() as ProductRow[];
  const products = rows.map(productFromRow).filter((product): product is PublicProduct => product !== null);
  return { categories, vendors, products };
}

export function getStoreData(slug: string): StoreData | null {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT vendors.id AS id, vendors.business_name AS businessName, vendors.slug AS slug,
      vendors.description AS description, vendors.category_id AS categoryId,
      categories.name AS categoryName, vendors.phone AS phone, vendors.whatsapp AS whatsapp,
      vendors.address AS address, vendors.locality AS locality, vendors.pincode AS pincode,
      vendors.opening_hours AS openingHours, vendors.status AS status,
      (SELECT COUNT(*) FROM products WHERE products.vendor_id = vendors.id AND products.status IN ('published', 'unavailable')) AS productCount
    FROM vendors JOIN categories ON categories.id = vendors.category_id
    WHERE vendors.slug = ? AND vendors.status = 'approved'
  `).get(slug) as VendorRow | undefined;
  if (!row) return null;
  const products = (db.prepare(`${productSelect}
    WHERE vendors.id = ? AND products.status IN ('published', 'unavailable')
    ORDER BY products.name COLLATE NOCASE
  `).all(row.id) as ProductRow[]).map(productFromRow).filter((product): product is PublicProduct => product !== null);
  return { vendor: vendorFromRow(row), products };
}

export function getProductData(id: string): PublicProduct | null {
  const row = getDatabase().prepare(`${productSelect}
    WHERE products.id = ? AND vendors.status = 'approved' AND products.status IN ('published', 'unavailable')
  `).get(id) as ProductRow | undefined;
  return row ? productFromRow(row) : null;
}

export function createCustomerAccount(input: { fullName: string; email: string; password: string }): SessionUser {
  const account = insertAccount(input.fullName, input.email, input.password, "customer");
  return { id: account.id, fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), role: "customer", vendorId: null, vendorStatus: null };
}

export function createVendorAccount(input: {
  ownerName: string;
  email: string;
  password: string;
  businessName: string;
  categoryId: string;
  description: string;
  phone: string;
  whatsapp: string;
  address: string;
  locality: string;
  pincode: string;
  openingHours: string;
}): SessionUser {
  const db = getDatabase();
  const category = db.prepare("SELECT id FROM categories WHERE id = ? AND active = 1").get(input.categoryId);
  if (!category) throw new Error("Choose an active business category.");
  const account = db.transaction(() => {
    const user = insertAccount(input.ownerName, input.email, input.password, "vendor");
    const vendorId = randomUUID();
    const now = new Date().toISOString();
    const slug = `${toSlug(input.businessName)}-${vendorId.slice(0, 6)}`;
    db.prepare(`
      INSERT INTO vendors (id, user_id, business_name, slug, description, category_id, phone, whatsapp,
        address, locality, pincode, opening_hours, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(vendorId, user.id, input.businessName.trim(), slug, input.description.trim(), input.categoryId,
      input.phone.trim(), input.whatsapp.trim(), input.address.trim(), input.locality.trim(), input.pincode.trim(),
      input.openingHours.trim(), now, now);
    return { ...user, vendorId };
  })();
  return {
    id: account.id,
    fullName: input.ownerName.trim(),
    email: input.email.trim().toLowerCase(),
    role: "vendor",
    vendorId: account.vendorId,
    vendorStatus: "pending",
  };
}

export function createProduct(input: {
  name: string; description: string; categoryId: string; price: number;
  discountPrice: number | null; stockQuantity: number | null; imageUrl: string | null;
}): PublicProduct {
  const { vendorId } = currentVendor();
  assertValidPrice(input.price);
  if (input.discountPrice !== null) {
    assertValidPrice(input.discountPrice);
    if (input.discountPrice > input.price) throw new Error("Discount price cannot be higher than the listed price.");
  }
  if (input.imageUrl !== null && !isLocalProductImageUrl(input.imageUrl)) throw new Error("Product photos must be uploaded to this server.");
  if (!Number.isInteger(input.stockQuantity) && input.stockQuantity !== null) throw new Error("Stock quantity must be a whole number.");
  if (input.stockQuantity !== null && input.stockQuantity < 0) throw new Error("Stock quantity cannot be negative.");
  const db = getDatabase();
  const category = db.prepare("SELECT id FROM categories WHERE id = ? AND active = 1").get(input.categoryId);
  if (!category) throw new Error("Choose an active product category.");
  const vendor = getVendorRow(vendorId);
  if (!vendor) throw new Error("Your business profile could not be found.");
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = `${toSlug(input.name)}-${id.slice(0, 6)}`;
  db.prepare(`
    INSERT INTO products (id, vendor_id, category_id, name, slug, description, price_paise,
      discount_price_paise, stock_quantity, image_url, availability, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'published', ?, ?)
  `).run(id, vendorId, input.categoryId, input.name.trim(), slug, input.description.trim(),
    Math.round(input.price * 100), input.discountPrice === null ? null : Math.round(input.discountPrice * 100),
    input.stockQuantity, input.imageUrl, now, now);
  return getProductData(id) ?? {
    id, name: input.name.trim(), slug, description: input.description.trim(), price: input.price,
    discountPrice: input.discountPrice, stockQuantity: input.stockQuantity, imageUrl: input.imageUrl,
    availability: true, status: "published", categoryId: input.categoryId, categoryName: "",
    vendorId, vendorName: vendor.businessName, vendorSlug: vendor.slug, locality: vendor.locality,
    phone: vendor.phone, whatsapp: vendor.whatsapp, updatedAt: now,
  };
}

export function updateProduct(input: {
  id: string; name: string; description: string; categoryId: string; price: number;
  discountPrice: number | null; stockQuantity: number | null; imageUrl: string | null; availability: boolean;
}): void {
  const user = getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const db = getDatabase();
  const product = db.prepare("SELECT id, vendor_id AS vendorId FROM products WHERE id = ? AND status != 'archived'").get(input.id) as { id: string; vendorId: string } | undefined;
  if (!product || !canManageOwnedRecord(user.role, user.id, (db.prepare("SELECT user_id FROM vendors WHERE id = ?").get(product.vendorId) as { user_id: string } | undefined)?.user_id ?? "")) {
    throw new Error("You cannot edit this product.");
  }
  assertValidPrice(input.price);
  if (input.discountPrice !== null && (input.discountPrice < 0 || input.discountPrice > input.price)) throw new Error("Enter a valid discount price.");
  if (input.imageUrl !== null && !isLocalProductImageUrl(input.imageUrl)) throw new Error("Product photos must be uploaded to this server.");
  if (input.stockQuantity !== null && (!Number.isInteger(input.stockQuantity) || input.stockQuantity < 0)) throw new Error("Enter a valid stock quantity.");
  const category = db.prepare("SELECT id FROM categories WHERE id = ? AND active = 1").get(input.categoryId);
  if (!category) throw new Error("Choose an active product category.");
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE products SET name = ?, description = ?, category_id = ?, price_paise = ?,
      discount_price_paise = ?, stock_quantity = ?, image_url = ?, availability = ?,
      status = ?, updated_at = ? WHERE id = ?
  `).run(input.name.trim(), input.description.trim(), input.categoryId, Math.round(input.price * 100),
    input.discountPrice === null ? null : Math.round(input.discountPrice * 100), input.stockQuantity,
    input.imageUrl, input.availability ? 1 : 0, input.availability ? "published" : "unavailable", now, input.id);
}

export function archiveProduct(id: string): void {
  const user = getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const db = getDatabase();
  const product = db.prepare("SELECT vendor_id AS vendorId FROM products WHERE id = ?").get(id) as { vendorId: string } | undefined;
  const owner = product ? db.prepare("SELECT user_id FROM vendors WHERE id = ?").get(product.vendorId) as { user_id: string } | undefined : undefined;
  if (!product || !owner || !canManageOwnedRecord(user.role, user.id, owner.user_id)) throw new Error("You cannot remove this product.");
  db.prepare("UPDATE products SET status = 'archived', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
}

export function updateVendorProfile(input: {
  businessName: string; description: string; categoryId: string; phone: string; whatsapp: string;
  address: string; locality: string; pincode: string; openingHours: string;
}): void {
  const { vendorId } = currentVendor();
  const db = getDatabase();
  if (!db.prepare("SELECT id FROM categories WHERE id = ? AND active = 1").get(input.categoryId)) throw new Error("Choose an active business category.");
  db.prepare(`
    UPDATE vendors SET business_name = ?, description = ?, category_id = ?, phone = ?, whatsapp = ?,
      address = ?, locality = ?, pincode = ?, opening_hours = ?, updated_at = ? WHERE id = ?
  `).run(input.businessName.trim(), input.description.trim(), input.categoryId, input.phone.trim(),
    input.whatsapp.trim(), input.address.trim(), input.locality.trim(), input.pincode.trim(),
    input.openingHours.trim(), new Date().toISOString(), vendorId);
}

export function createEnquiry(input: {
  productId: string | null; vendorId: string | null; customerName: string; customerPhone: string;
  customerEmail: string; quantity: number; message: string; fulfilmentType: string;
}): { id: string } {
  const db = getDatabase();
  let productId = input.productId;
  let vendorId = input.vendorId;
  if (productId) {
    const product = db.prepare(`${productSelect}
      WHERE products.id = ? AND vendors.status = 'approved' AND products.status = 'published' AND products.availability = 1
    `).get(productId) as ProductRow | undefined;
    if (!product || !productFromRow(product)) throw new Error("This product is no longer available for enquiries.");
    vendorId = product.vendorId;
  }
  if (!vendorId || !db.prepare("SELECT id FROM vendors WHERE id = ? AND status = 'approved'").get(vendorId)) {
    throw new Error("This shop is not currently accepting enquiries.");
  }
  const recent = db.prepare(`
    SELECT COUNT(*) AS count FROM enquiries
    WHERE customer_phone = ? AND created_at >= ?
  `).get(input.customerPhone.trim(), new Date(Date.now() - 60 * 60 * 1000).toISOString()) as { count: number };
  if (recent.count >= 10) throw new Error("Too many enquiries from this phone number. Try again later.");
  const user = getCurrentUser();
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO enquiries (id, customer_id, vendor_id, product_id, customer_name, customer_phone,
      customer_email, quantity, message, fulfilment_type, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
  `).run(id, user?.role === "customer" ? user.id : null, vendorId, productId,
    input.customerName.trim(), input.customerPhone.trim(), input.customerEmail.trim(), input.quantity,
    input.message.trim(), input.fulfilmentType, now, now);
  return { id };
}

export function getVendorDashboardData(): VendorDashboardData {
  const { user, vendorId } = currentVendor();
  const db = getDatabase();
  const vendorRow = getVendorRow(vendorId);
  const products = (db.prepare(`${productSelect.replace("FROM products", "FROM products")}
    WHERE products.vendor_id = ? AND products.status != 'archived' ORDER BY products.updated_at DESC
  `).all(vendorId) as ProductRow[]).map((row) => {
    const visible = productFromRow(row);
    if (visible) return visible;
    return {
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      price: row.pricePaise / 100, discountPrice: row.discountPricePaise === null ? null : row.discountPricePaise / 100,
      stockQuantity: row.stockQuantity, imageUrl: row.imageUrl, availability: row.availability === 1,
      status: row.status, categoryId: row.categoryId, categoryName: row.categoryName,
      vendorId: row.vendorId, vendorName: row.vendorName, vendorSlug: row.vendorSlug,
      locality: row.locality, phone: row.phone, whatsapp: row.whatsapp, updatedAt: row.updatedAt,
    };
  });
  const enquiries = db.prepare(`
    SELECT enquiries.id AS id, enquiries.customer_name AS customerName,
      enquiries.customer_phone AS customerPhone, enquiries.customer_email AS customerEmail,
      COALESCE(products.name, 'Store enquiry') AS productName, enquiries.quantity AS quantity,
      enquiries.message AS message, enquiries.status AS status, enquiries.created_at AS createdAt
    FROM enquiries LEFT JOIN products ON products.id = enquiries.product_id
    WHERE enquiries.vendor_id = ? ORDER BY enquiries.created_at DESC LIMIT 200
  `).all(vendorId) as VendorDashboardData["enquiries"];
  const categories = (db.prepare("SELECT id, name, slug, description, active FROM categories WHERE active = 1 ORDER BY name")
    .all() as CategoryRow[]).map(categoryFromRow);
  return { user, vendor: vendorRow ? vendorFromRow(vendorRow) : null, products, enquiries, categories };
}

export function updateEnquiryStatus(id: string, status: string): void {
  const user = getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const db = getDatabase();
  const enquiry = db.prepare(`
    SELECT enquiries.id AS id, vendors.user_id AS ownerId
    FROM enquiries JOIN vendors ON vendors.id = enquiries.vendor_id WHERE enquiries.id = ?
  `).get(id) as { id: string; ownerId: string } | undefined;
  if (!enquiry || !canManageOwnedRecord(user.role, user.id, enquiry.ownerId)) throw new Error("You cannot update this enquiry.");
  if (!["new", "contacted", "accepted", "rejected", "completed", "cancelled"].includes(status)) throw new Error("Choose a valid enquiry status.");
  db.prepare("UPDATE enquiries SET status = ?, updated_at = ? WHERE id = ?").run(status, new Date().toISOString(), id);
}

export function getAdminDashboardData() {
  const admin = currentAdmin();
  const db = getDatabase();
  const counts = db.prepare(`
    SELECT (SELECT COUNT(*) FROM vendors) AS vendors,
      (SELECT COUNT(*) FROM vendors WHERE status = 'approved') AS approvedVendors,
      (SELECT COUNT(*) FROM vendors WHERE status = 'pending') AS pendingVendors,
      (SELECT COUNT(*) FROM products WHERE status IN ('published', 'unavailable')) AS products,
      (SELECT COUNT(*) FROM enquiries) AS enquiries
  `).get() as { vendors: number; approvedVendors: number; pendingVendors: number; products: number; enquiries: number };
  const vendors = db.prepare(`
    SELECT vendors.id AS id, vendors.business_name AS businessName, vendors.slug AS slug,
      vendors.description AS description, vendors.category_id AS categoryId,
      categories.name AS categoryName, vendors.phone AS phone, vendors.whatsapp AS whatsapp,
      vendors.address AS address, vendors.locality AS locality, vendors.pincode AS pincode,
      vendors.opening_hours AS openingHours, vendors.status AS status,
      (SELECT COUNT(*) FROM products WHERE products.vendor_id = vendors.id AND products.status != 'archived') AS productCount,
      users.full_name AS ownerName, users.email AS ownerEmail, vendors.rejection_reason AS rejectionReason
    FROM vendors JOIN categories ON categories.id = vendors.category_id
    JOIN users ON users.id = vendors.user_id ORDER BY vendors.created_at DESC
  `).all() as Array<VendorRow & { ownerName: string; ownerEmail: string; rejectionReason: string }>;
  const products = db.prepare(`${productSelect}
    WHERE products.status != 'archived' ORDER BY products.updated_at DESC LIMIT 300
  `).all() as ProductRow[];
  const categories = (db.prepare("SELECT id, name, slug, description, active FROM categories ORDER BY name")
    .all() as CategoryRow[]).map(categoryFromRow);
  const audit = db.prepare("SELECT action, entity_type AS entityType, entity_id AS entityId, details, created_at AS createdAt FROM admin_audit ORDER BY created_at DESC LIMIT 40")
    .all() as Array<{ action: string; entityType: string; entityId: string; details: string; createdAt: string }>;
  return {
    counts,
    vendors,
    products: products.map((row) => ({
      id: row.id, name: row.name, price: row.pricePaise / 100, status: row.status,
      vendorName: row.vendorName, vendorStatus: row.vendorStatus, categoryName: row.categoryName,
    })),
    categories,
    audit,
    admin,
  };
}

export function updateVendorStatus(id: string, status: VendorStatus, reason: string): void {
  const admin = currentAdmin();
  if (!["pending", "approved", "rejected", "suspended"].includes(status)) throw new Error("Choose a valid vendor status.");
  const db = getDatabase();
  const result = db.prepare("UPDATE vendors SET status = ?, rejection_reason = ?, updated_at = ? WHERE id = ?")
    .run(status, status === "rejected" ? reason.trim() : "", new Date().toISOString(), id);
  if (result.changes === 0) throw new Error("That business could not be found.");
  insertAudit(admin.id, `vendor_${status}`, "vendor", id, reason.trim());
}

export function moderateProduct(id: string, status: string): void {
  const admin = currentAdmin();
  if (!["draft", "published", "unavailable", "archived"].includes(status)) throw new Error("Choose a valid listing status.");
  const result = getDatabase().prepare("UPDATE products SET status = ?, availability = ?, updated_at = ? WHERE id = ?")
    .run(status, status === "unavailable" ? 0 : 1, new Date().toISOString(), id);
  if (result.changes === 0) throw new Error("That product could not be found.");
  insertAudit(admin.id, `product_${status}`, "product", id);
}

export function addCategory(name: string, description: string): void {
  const admin = currentAdmin();
  const id = randomUUID();
  const slug = `${toSlug(name)}-${id.slice(0, 5)}`;
  getDatabase().prepare("INSERT INTO categories (id, name, slug, description, active, created_at) VALUES (?, ?, ?, ?, 1, ?)")
    .run(id, name.trim(), slug, description.trim(), new Date().toISOString());
  insertAudit(admin.id, "category_created", "category", id, name.trim());
}

export function setCategoryActive(id: string, active: boolean): void {
  const admin = currentAdmin();
  const result = getDatabase().prepare("UPDATE categories SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  if (result.changes === 0) throw new Error("That category could not be found.");
  insertAudit(admin.id, active ? "category_activated" : "category_hidden", "category", id);
}