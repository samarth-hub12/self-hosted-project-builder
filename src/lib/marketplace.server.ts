import { randomUUID } from "node:crypto";
import { check, getDatabase } from "./database.server";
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

type CategoryRow = { id: string; name: string; slug: string; description: string; active: boolean };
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
  availability: boolean;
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
    availability: row.availability && row.status !== "unavailable",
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

const productColumns = "*, categories(id, name), vendors!inner(id, user_id, business_name, slug, locality, phone, whatsapp, status)";
const vendorColumns = "*, categories(name), products(status)";
const publicStatuses = ["published", "unavailable"];

function toProductRow(r: any): ProductRow {
  return {
    id: r.id, name: r.name, slug: r.slug, description: r.description,
    pricePaise: r.price_paise, discountPricePaise: r.discount_price_paise,
    stockQuantity: r.stock_quantity, imageUrl: r.image_url, availability: r.availability, status: r.status,
    categoryId: r.categories.id, categoryName: r.categories.name,
    vendorId: r.vendors.id, vendorName: r.vendors.business_name, vendorSlug: r.vendors.slug,
    locality: r.vendors.locality, phone: r.vendors.phone, whatsapp: r.vendors.whatsapp,
    vendorStatus: r.vendors.status, updatedAt: r.updated_at,
  };
}

function toVendorRow(r: any, countedStatuses = publicStatuses): VendorRow {
  return {
    id: r.id, businessName: r.business_name, slug: r.slug, description: r.description,
    categoryId: r.category_id, categoryName: r.categories.name, phone: r.phone, whatsapp: r.whatsapp,
    address: r.address, locality: r.locality, pincode: r.pincode, openingHours: r.opening_hours,
    status: r.status,
    productCount: r.products.filter((p: { status: string }) => countedStatuses.includes(p.status)).length,
  };
}

const notArchived = ["draft", "published", "unavailable"];

async function getVendorRow(vendorId: string): Promise<VendorRow | undefined> {
  const row = check(await getDatabase().from("vendors").select(vendorColumns).eq("id", vendorId).maybeSingle());
  return row ? toVendorRow(row, notArchived) : undefined;
}

async function getCategories(activeOnly: boolean): Promise<Category[]> {
  let query = getDatabase().from("categories").select("id, name, slug, description, active").order("name");
  if (activeOnly) query = query.eq("active", true);
  return check(await query) as CategoryRow[];
}

async function assertActiveCategory(id: string, message: string): Promise<void> {
  const category = check(await getDatabase().from("categories").select("id").eq("id", id).eq("active", true).maybeSingle());
  if (!category) throw new Error(message);
}

async function getProductOwner(id: string): Promise<{ ownerId: string; status: string } | null> {
  const row = check(await getDatabase().from("products").select("status, vendors(user_id)").eq("id", id).maybeSingle()) as any;
  return row ? { ownerId: row.vendors.user_id, status: row.status } : null;
}

async function currentVendor(): Promise<{ user: SessionUser; vendorId: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "vendor" || !user.vendorId) {
    throw new Error("Sign in with a vendor account to continue.");
  }
  return { user, vendorId: user.vendorId };
}

async function currentAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") throw new Error("Administrator access is required.");
  return user;
}

function toSlug(value: string): string {
  const slug = value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug.slice(0, 60) || "listing";
}

async function insertAudit(adminId: string, action: string, entityType: string, entityId: string, details = ""): Promise<void> {
  check(await getDatabase().from("admin_audit").insert({
    id: randomUUID(), admin_id: adminId, action, entity_type: entityType, entity_id: entityId, details,
  }));
}

function toPublicProducts(rows: any[]): PublicProduct[] {
  return rows.map((row) => productFromRow(toProductRow(row))).filter((product): product is PublicProduct => product !== null);
}

export async function getMarketplaceData(): Promise<MarketplaceData> {
  const db = getDatabase();
  const categories = await getCategories(true);
  const vendors = (check(await db.from("vendors").select(vendorColumns).eq("status", "approved").order("business_name")) as any[])
    .map((row) => vendorFromRow(toVendorRow(row)));
  const rows = check(await db.from("products").select(productColumns)
    .eq("vendors.status", "approved").in("status", publicStatuses)
    .order("updated_at", { ascending: false }).limit(500)) as any[];
  return { categories, vendors, products: toPublicProducts(rows) };
}

export async function getStoreData(slug: string): Promise<StoreData | null> {
  const db = getDatabase();
  const row = check(await db.from("vendors").select(vendorColumns).eq("slug", slug).eq("status", "approved").maybeSingle());
  if (!row) return null;
  const vendor = toVendorRow(row);
  const rows = check(await db.from("products").select(productColumns)
    .eq("vendor_id", vendor.id).in("status", publicStatuses).order("name")) as any[];
  return { vendor: vendorFromRow(vendor), products: toPublicProducts(rows) };
}

export async function getProductData(id: string): Promise<PublicProduct | null> {
  const row = check(await getDatabase().from("products").select(productColumns)
    .eq("id", id).eq("vendors.status", "approved").in("status", publicStatuses).maybeSingle());
  return row ? productFromRow(toProductRow(row)) : null;
}

export async function createCustomerAccount(input: { fullName: string; email: string; password: string }): Promise<SessionUser> {
  const account = await insertAccount(input.fullName, input.email, input.password, "customer");
  return { id: account.id, fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), role: "customer", vendorId: null, vendorStatus: null };
}

export async function createVendorAccount(input: {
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
}): Promise<SessionUser> {
  const db = getDatabase();
  await assertActiveCategory(input.categoryId, "Choose an active business category.");
  const account = await insertAccount(input.ownerName, input.email, input.password, "vendor");
  const vendorId = randomUUID();
  const now = new Date().toISOString();
  const slug = `${toSlug(input.businessName)}-${vendorId.slice(0, 6)}`;
  const { error } = await db.from("vendors").insert({
    id: vendorId, user_id: account.id, business_name: input.businessName.trim(), slug,
    description: input.description.trim(), category_id: input.categoryId, phone: input.phone.trim(),
    whatsapp: input.whatsapp.trim(), address: input.address.trim(), locality: input.locality.trim(),
    pincode: input.pincode.trim(), opening_hours: input.openingHours.trim(), status: "pending",
    created_at: now, updated_at: now,
  });
  if (error) {
    await db.from("users").delete().eq("id", account.id);
    check({ data: null, error });
  }
  return {
    id: account.id,
    fullName: input.ownerName.trim(),
    email: input.email.trim().toLowerCase(),
    role: "vendor",
    vendorId,
    vendorStatus: "pending",
  };
}

export async function createProduct(input: {
  name: string; description: string; categoryId: string; price: number;
  discountPrice: number | null; stockQuantity: number | null; imageUrl: string | null;
}): Promise<PublicProduct> {
  const { vendorId } = await currentVendor();
  assertValidPrice(input.price);
  if (input.discountPrice !== null) {
    assertValidPrice(input.discountPrice);
    if (input.discountPrice > input.price) throw new Error("Discount price cannot be higher than the listed price.");
  }
  if (input.imageUrl !== null && !isLocalProductImageUrl(input.imageUrl)) throw new Error("Product photos must be uploaded to this server.");
  if (!Number.isInteger(input.stockQuantity) && input.stockQuantity !== null) throw new Error("Stock quantity must be a whole number.");
  if (input.stockQuantity !== null && input.stockQuantity < 0) throw new Error("Stock quantity cannot be negative.");
  await assertActiveCategory(input.categoryId, "Choose an active product category.");
  const vendor = await getVendorRow(vendorId);
  if (!vendor) throw new Error("Your business profile could not be found.");
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = `${toSlug(input.name)}-${id.slice(0, 6)}`;
  check(await getDatabase().from("products").insert({
    id, vendor_id: vendorId, category_id: input.categoryId, name: input.name.trim(), slug,
    description: input.description.trim(), price_paise: Math.round(input.price * 100),
    discount_price_paise: input.discountPrice === null ? null : Math.round(input.discountPrice * 100),
    stock_quantity: input.stockQuantity, image_url: input.imageUrl, availability: true,
    status: "published", created_at: now, updated_at: now,
  }));
  return (await getProductData(id)) ?? {
    id, name: input.name.trim(), slug, description: input.description.trim(), price: input.price,
    discountPrice: input.discountPrice, stockQuantity: input.stockQuantity, imageUrl: input.imageUrl,
    availability: true, status: "published", categoryId: input.categoryId, categoryName: "",
    vendorId, vendorName: vendor.businessName, vendorSlug: vendor.slug, locality: vendor.locality,
    phone: vendor.phone, whatsapp: vendor.whatsapp, updatedAt: now,
  };
}

export async function updateProduct(input: {
  id: string; name: string; description: string; categoryId: string; price: number;
  discountPrice: number | null; stockQuantity: number | null; imageUrl: string | null; availability: boolean;
}): Promise<void> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const product = await getProductOwner(input.id);
  if (!product || product.status === "archived" || !canManageOwnedRecord(user.role, user.id, product.ownerId)) {
    throw new Error("You cannot edit this product.");
  }
  assertValidPrice(input.price);
  if (input.discountPrice !== null && (input.discountPrice < 0 || input.discountPrice > input.price)) throw new Error("Enter a valid discount price.");
  if (input.imageUrl !== null && !isLocalProductImageUrl(input.imageUrl)) throw new Error("Product photos must be uploaded to this server.");
  if (input.stockQuantity !== null && (!Number.isInteger(input.stockQuantity) || input.stockQuantity < 0)) throw new Error("Enter a valid stock quantity.");
  await assertActiveCategory(input.categoryId, "Choose an active product category.");
  check(await getDatabase().from("products").update({
    name: input.name.trim(), description: input.description.trim(), category_id: input.categoryId,
    price_paise: Math.round(input.price * 100),
    discount_price_paise: input.discountPrice === null ? null : Math.round(input.discountPrice * 100),
    stock_quantity: input.stockQuantity, image_url: input.imageUrl, availability: input.availability,
    status: input.availability ? "published" : "unavailable", updated_at: new Date().toISOString(),
  }).eq("id", input.id));
}

export async function archiveProduct(id: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const product = await getProductOwner(id);
  if (!product || !canManageOwnedRecord(user.role, user.id, product.ownerId)) throw new Error("You cannot remove this product.");
  check(await getDatabase().from("products").update({ status: "archived", updated_at: new Date().toISOString() }).eq("id", id));
}

export async function updateVendorProfile(input: {
  businessName: string; description: string; categoryId: string; phone: string; whatsapp: string;
  address: string; locality: string; pincode: string; openingHours: string;
}): Promise<void> {
  const { vendorId } = await currentVendor();
  await assertActiveCategory(input.categoryId, "Choose an active business category.");
  check(await getDatabase().from("vendors").update({
    business_name: input.businessName.trim(), description: input.description.trim(), category_id: input.categoryId,
    phone: input.phone.trim(), whatsapp: input.whatsapp.trim(), address: input.address.trim(),
    locality: input.locality.trim(), pincode: input.pincode.trim(), opening_hours: input.openingHours.trim(),
    updated_at: new Date().toISOString(),
  }).eq("id", vendorId));
}

export async function createEnquiry(input: {
  productId: string | null; vendorId: string | null; customerName: string; customerPhone: string;
  customerEmail: string; quantity: number; message: string; fulfilmentType: string;
}): Promise<{ id: string }> {
  const db = getDatabase();
  const productId = input.productId;
  let vendorId = input.vendorId;
  if (productId) {
    const product = await getProductData(productId);
    if (!product || product.status !== "published" || !product.availability) {
      throw new Error("This product is no longer available for enquiries.");
    }
    vendorId = product.vendorId;
  }
  const shop = vendorId
    ? check(await db.from("vendors").select("id").eq("id", vendorId).eq("status", "approved").maybeSingle())
    : null;
  if (!shop) throw new Error("This shop is not currently accepting enquiries.");
  const user = await getCurrentUser();
  const { count, error } = await db.from("enquiries").select("id", { count: "exact", head: true })
    .eq("customer_phone", input.customerPhone.trim())
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  check({ data: null, error });
  if ((count ?? 0) >= 10) throw new Error("Too many enquiries from this phone number. Try again later.");
  const id = randomUUID();
  const now = new Date().toISOString();
  check(await db.from("enquiries").insert({
    id, customer_id: user?.role === "customer" ? user.id : null, vendor_id: vendorId, product_id: productId,
    customer_name: input.customerName.trim(), customer_phone: input.customerPhone.trim(),
    customer_email: input.customerEmail.trim(), quantity: input.quantity, message: input.message.trim(),
    fulfilment_type: input.fulfilmentType, status: "new", created_at: now, updated_at: now,
  }));
  return { id };
}

export async function getVendorDashboardData(): Promise<VendorDashboardData> {
  const { user, vendorId } = await currentVendor();
  const db = getDatabase();
  const vendorRow = await getVendorRow(vendorId);
  const rows = check(await db.from("products").select(productColumns)
    .eq("vendor_id", vendorId).neq("status", "archived").order("updated_at", { ascending: false })) as any[];
  const products = rows.map(toProductRow).map((row) => {
    const visible = productFromRow(row);
    if (visible) return visible;
    return {
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      price: row.pricePaise / 100, discountPrice: row.discountPricePaise === null ? null : row.discountPricePaise / 100,
      stockQuantity: row.stockQuantity, imageUrl: row.imageUrl, availability: row.availability,
      status: row.status, categoryId: row.categoryId, categoryName: row.categoryName,
      vendorId: row.vendorId, vendorName: row.vendorName, vendorSlug: row.vendorSlug,
      locality: row.locality, phone: row.phone, whatsapp: row.whatsapp, updatedAt: row.updatedAt,
    };
  });
  const enquiries = (check(await db.from("enquiries").select("*, products(name)")
    .eq("vendor_id", vendorId).order("created_at", { ascending: false }).limit(200)) as any[]).map((e) => ({
      id: e.id, customerName: e.customer_name, customerPhone: e.customer_phone, customerEmail: e.customer_email,
      productName: e.products?.name ?? "Store enquiry", quantity: e.quantity, message: e.message,
      status: e.status, createdAt: e.created_at,
    })) as VendorDashboardData["enquiries"];
  const categories = await getCategories(true);
  return { user, vendor: vendorRow ? vendorFromRow(vendorRow) : null, products, enquiries, categories };
}

export async function updateEnquiryStatus(id: string, status: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "vendor" && user.role !== "admin")) throw new Error("Vendor access is required.");
  const db = getDatabase();
  const enquiry = check(await db.from("enquiries").select("id, vendors(user_id)").eq("id", id).maybeSingle()) as any;
  if (!enquiry || !canManageOwnedRecord(user.role, user.id, enquiry.vendors.user_id)) throw new Error("You cannot update this enquiry.");
  if (!["new", "contacted", "accepted", "rejected", "completed", "cancelled"].includes(status)) throw new Error("Choose a valid enquiry status.");
  check(await db.from("enquiries").update({ status, updated_at: new Date().toISOString() }).eq("id", id));
}

async function countRows(table: string, statuses?: string[]): Promise<number> {
  let query = getDatabase().from(table).select("id", { count: "exact", head: true });
  if (statuses) query = query.in("status", statuses);
  const { count, error } = await query;
  check({ data: null, error });
  return count ?? 0;
}

export async function getAdminDashboardData() {
  const admin = await currentAdmin();
  const db = getDatabase();
  const counts = {
    vendors: await countRows("vendors"),
    approvedVendors: await countRows("vendors", ["approved"]),
    pendingVendors: await countRows("vendors", ["pending"]),
    products: await countRows("products", publicStatuses),
    enquiries: await countRows("enquiries"),
  };
  const vendors = (check(await db.from("vendors").select("*, categories(name), products(status), users(full_name, email)")
    .order("created_at", { ascending: false })) as any[]).map((row) => ({
      ...toVendorRow(row, notArchived),
      ownerName: row.users.full_name as string, ownerEmail: row.users.email as string,
      rejectionReason: row.rejection_reason as string,
    }));
  const products = (check(await db.from("products").select(productColumns)
    .neq("status", "archived").order("updated_at", { ascending: false }).limit(300)) as any[]).map(toProductRow);
  const categories = await getCategories(false);
  const audit = (check(await db.from("admin_audit").select("*").order("created_at", { ascending: false }).limit(40)) as any[])
    .map((a) => ({
      action: a.action as string, entityType: a.entity_type as string, entityId: a.entity_id as string,
      details: a.details as string, createdAt: a.created_at as string,
    }));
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

export async function updateVendorStatus(id: string, status: VendorStatus, reason: string): Promise<void> {
  const admin = await currentAdmin();
  if (!["pending", "approved", "rejected", "suspended"].includes(status)) throw new Error("Choose a valid vendor status.");
  const changed = check(await getDatabase().from("vendors").update({
    status, rejection_reason: status === "rejected" ? reason.trim() : "", updated_at: new Date().toISOString(),
  }).eq("id", id).select("id"));
  if (!changed?.length) throw new Error("That business could not be found.");
  await insertAudit(admin.id, `vendor_${status}`, "vendor", id, reason.trim());
}

export async function moderateProduct(id: string, status: string): Promise<void> {
  const admin = await currentAdmin();
  if (!["draft", "published", "unavailable", "archived"].includes(status)) throw new Error("Choose a valid listing status.");
  const changed = check(await getDatabase().from("products").update({
    status, availability: status !== "unavailable", updated_at: new Date().toISOString(),
  }).eq("id", id).select("id"));
  if (!changed?.length) throw new Error("That product could not be found.");
  await insertAudit(admin.id, `product_${status}`, "product", id);
}

export async function addCategory(name: string, description: string): Promise<void> {
  const admin = await currentAdmin();
  const id = randomUUID();
  const slug = `${toSlug(name)}-${id.slice(0, 5)}`;
  check(await getDatabase().from("categories").insert({ id, name: name.trim(), slug, description: description.trim(), active: true }));
  await insertAudit(admin.id, "category_created", "category", id, name.trim());
}

export async function setCategoryActive(id: string, active: boolean): Promise<void> {
  const admin = await currentAdmin();
  const changed = check(await getDatabase().from("categories").update({ active }).eq("id", id).select("id"));
  if (!changed?.length) throw new Error("That category could not be found.");
  await insertAudit(admin.id, active ? "category_activated" : "category_hidden", "category", id);
}
