import { describe, expect, it } from "vitest";
import { assertValidPrice, canManageOwnedRecord, isLocalProductImageUrl, isPublicListing, isPublicVendor } from "@/lib/marketplace-rules";

describe("marketplace business rules", () => {
  it("rejects a negative product price", () => {
    expect(() => assertValidPrice(-1)).toThrow("Price must be a non-negative number.");
  });

  it("allows a zero product price", () => {
    expect(() => assertValidPrice(0)).not.toThrow();
  });

  it("publishes a storefront only after vendor approval", () => {
    expect(isPublicVendor("pending")).toBe(false);
    expect(isPublicVendor("approved")).toBe(true);
  });

  it("hides every listing belonging to an unapproved vendor", () => {
    expect(isPublicListing("pending", "published")).toBe(false);
    expect(isPublicListing("approved", "published")).toBe(true);
    expect(isPublicListing("approved", "archived")).toBe(false);
  });

  it("allows vendors to manage only their own records while admins can moderate all", () => {
    expect(canManageOwnedRecord("vendor", "vendor-a", "vendor-b")).toBe(false);
    expect(canManageOwnedRecord("vendor", "vendor-a", "vendor-a")).toBe(true);
    expect(canManageOwnedRecord("admin", "admin-a", "vendor-b")).toBe(true);
  });

  it("accepts only locally stored product images", () => {
    expect(isLocalProductImageUrl("/media/123e4567-e89b-12d3-a456-426614174000.jpg")).toBe(true);
    expect(isLocalProductImageUrl("https://images.example.com/product.jpg")).toBe(false);
  });
});