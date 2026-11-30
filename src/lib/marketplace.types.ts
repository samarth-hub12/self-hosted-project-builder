export type AccountRole = "customer" | "vendor" | "admin";
export type VendorStatus = "pending" | "approved" | "rejected" | "suspended";

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: AccountRole;
  vendorId: string | null;
  vendorStatus: VendorStatus | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  active: boolean;
}

export interface PublicVendor {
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
}

export interface PublicProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  discountPrice: number | null;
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
}

export interface MarketplaceData {
  categories: Category[];
  vendors: PublicVendor[];
  products: PublicProduct[];
}

export interface StoreData {
  vendor: PublicVendor;
  products: PublicProduct[];
}

export interface VendorDashboardData {
  user: SessionUser;
  vendor: PublicVendor | null;
  products: PublicProduct[];
  enquiries: Array<{
    id: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    productName: string;
    quantity: number;
    message: string;
    status: string;
    createdAt: string;
  }>;
  categories: Category[];
}