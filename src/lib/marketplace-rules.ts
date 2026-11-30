export type AccountRole = "customer" | "vendor" | "admin";
export type VendorStatus = "pending" | "approved" | "rejected" | "suspended";

export function assertValidPrice(price: number): void {
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Price must be a non-negative number.");
  }
}

export function isPublicVendor(status: VendorStatus): boolean {
  return status === "approved";
}

export function canManageOwnedRecord(role: AccountRole, userId: string, ownerId: string): boolean {
  return role === "admin" || (role === "vendor" && userId === ownerId);
}

export function isPublicListing(vendorStatus: VendorStatus, listingStatus: string): boolean {
  return isPublicVendor(vendorStatus) && (listingStatus === "published" || listingStatus === "unavailable");
}

export function isLocalProductImageUrl(value: string): boolean {
  return /^\/media\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(value);
}