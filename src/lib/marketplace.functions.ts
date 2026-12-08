import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createSession, destroySession, getCurrentUser, signIn } from "./auth.server";
import {
  addCategory,
  archiveProduct,
  createCustomerAccount,
  createEnquiry,
  createProduct,
  createVendorAccount,
  getAdminDashboardData,
  getMarketplaceData,
  getProductData,
  getStoreData,
  getVendorDashboardData,
  moderateProduct,
  setCategoryActive,
  updateEnquiryStatus,
  updateProduct,
  updateVendorProfile,
  updateVendorStatus,
} from "./marketplace.server";

const passwordSchema = z.string().min(12, "Use a password with at least 12 characters.").max(200);
const accountFields = {
  email: z.string().trim().email().max(254),
  password: passwordSchema,
};

export const getMarketplace = createServerFn({ method: "GET" }).handler(() => getMarketplaceData());
export const getCurrentUserFn = createServerFn({ method: "GET" }).handler(() => getCurrentUser());
export const getStore = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => z.object({ slug: z.string().min(1).max(100) }).parse(input))
  .handler(({ data }) => getStoreData(data.slug));
export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(({ data }) => getProductData(data.id));

export const registerCustomer = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({
    fullName: z.string().trim().min(2).max(100), ...accountFields,
  }).parse(input))
  .handler(async ({ data }) => {
    const user = await createCustomerAccount(data);
    await createSession(user.id);
    return user;
  });

export const registerVendor = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({
    ownerName: z.string().trim().min(2).max(100), ...accountFields,
    businessName: z.string().trim().min(2).max(120),
    categoryId: z.string().min(1),
    description: z.string().trim().min(10).max(1200),
    phone: z.string().trim().min(7).max(30),
    whatsapp: z.string().trim().max(30).default(""),
    address: z.string().trim().min(4).max(250),
    locality: z.string().trim().min(2).max(100),
    pincode: z.string().trim().min(3).max(16),
    openingHours: z.string().trim().max(300).default(""),
  }).parse(input))
  .handler(async ({ data }) => {
    const user = await createVendorAccount(data);
    await createSession(user.id);
    return user;
  });

export const login = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: accountFields.email, password: z.string().min(1).max(200) }).parse(input))
  .handler(({ data }) => signIn(data.email, data.password));

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true };
});

export const submitEnquiry = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({
    productId: z.string().uuid().nullable().default(null),
    vendorId: z.string().uuid().nullable().default(null),
    customerName: z.string().trim().min(2).max(100),
    customerPhone: z.string().trim().min(7).max(30),
    customerEmail: z.string().trim().email().max(254).or(z.literal("")).default(""),
    quantity: z.number().int().min(1).max(1000).default(1),
    message: z.string().trim().min(3).max(1000),
    fulfilmentType: z.enum(["pickup", "delivery", "unsure"]).default("pickup"),
  }).parse(input))
  .handler(({ data }) => createEnquiry(data));

export const getVendorDashboard = createServerFn({ method: "GET" }).handler(() => getVendorDashboardData());

export const saveVendorProfile = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({
    businessName: z.string().trim().min(2).max(120),
    description: z.string().trim().min(10).max(1200),
    categoryId: z.string().min(1),
    phone: z.string().trim().min(7).max(30),
    whatsapp: z.string().trim().max(30).default(""),
    address: z.string().trim().min(4).max(250),
    locality: z.string().trim().min(2).max(100),
    pincode: z.string().trim().min(3).max(16),
    openingHours: z.string().trim().max(300).default(""),
  }).parse(input))
  .handler(async ({ data }) => { await updateVendorProfile(data); return { ok: true }; });

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(3).max(1200),
  categoryId: z.string().min(1),
  price: z.number().finite().min(0),
  discountPrice: z.number().finite().min(0).nullable().default(null),
  stockQuantity: z.number().int().min(0).nullable().default(null),
  imageUrl: z.string().trim().max(500).nullable().default(null),
});

export const addProduct = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => productSchema.parse(input))
  .handler(({ data }) => createProduct(data));

export const editProduct = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => productSchema.extend({
    id: z.string().uuid(), availability: z.boolean(),
  }).parse(input))
  .handler(async ({ data }) => { await updateProduct(data); return { ok: true }; });

export const removeProduct = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => { await archiveProduct(data.id); return { ok: true }; });

export const changeEnquiryStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["new", "contacted", "accepted", "rejected", "completed", "cancelled"]) }).parse(input))
  .handler(async ({ data }) => { await updateEnquiryStatus(data.id, data.status); return { ok: true }; });

export const getAdminDashboard = createServerFn({ method: "GET" }).handler(() => getAdminDashboardData());

export const uploadProductImage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Select an image to upload.");
    const image = input.get("image");
    if (!(image instanceof File)) throw new Error("Select an image to upload.");
    return { image };
  })
  .handler(async ({ data }) => {
    const { saveProductImage } = await import("./media.server");
    return saveProductImage(data.image);
  });

export const setVendorStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({
    id: z.string().uuid(), status: z.enum(["pending", "approved", "rejected", "suspended"]),
    reason: z.string().trim().max(500).default(""),
  }).parse(input))
  .handler(async ({ data }) => { await updateVendorStatus(data.id, data.status, data.reason); return { ok: true }; });

export const setProductModeration = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["draft", "published", "unavailable", "archived"]) }).parse(input))
  .handler(async ({ data }) => { await moderateProduct(data.id, data.status); return { ok: true }; });

export const createCategory = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(300).default("") }).parse(input))
  .handler(async ({ data }) => { await addCategory(data.name, data.description); return { ok: true }; });

export const changeCategoryVisibility = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1), active: z.boolean() }).parse(input))
  .handler(async ({ data }) => { await setCategoryActive(data.id, data.active); return { ok: true }; });