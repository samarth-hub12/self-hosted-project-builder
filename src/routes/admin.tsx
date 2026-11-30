import { useState, type FormEvent } from "react";
import type { ReactNode } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, ShieldCheck, Store, Tag, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/site-header";
import {
  changeCategoryVisibility,
  createCategory,
  getAdminDashboard,
  getCurrentUserFn,
  setProductModeration,
  setVendorStatus,
} from "@/lib/marketplace.functions";

const adminQuery = queryOptions({ queryKey: ["admin-dashboard"], queryFn: () => getAdminDashboard() });

export const Route = createFileRoute("/admin")({
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (user?.role !== "admin") throw redirect({ to: "/account" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminQuery),
  head: () => ({ meta: [
    { title: "Marketplace administration · Local Loop" },
    { name: "description", content: "Review local seller applications, moderate marketplace listings, and manage categories." },
    { property: "og:title", content: "Marketplace administration · Local Loop" },
    { property: "og:description", content: "Review sellers, moderate listings, and manage the marketplace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: AdminDashboard,
});

function AdminDashboard() {
  const { data } = useSuspenseQuery(adminQuery);
  const queryClient = useQueryClient();
  const [reasonByVendor, setReasonByVendor] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const setVendorStatusFn = useServerFn(setVendorStatus);
  const setProductModerationFn = useServerFn(setProductModeration);
  const createCategoryFn = useServerFn(createCategory);
  const changeCategoryVisibilityFn = useServerFn(changeCategoryVisibility);

  async function refresh(message: string) {
    await queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    await queryClient.invalidateQueries({ queryKey: ["marketplace"] });
    toast.success(message);
  }

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    try {
      await createCategoryFn({ data: { name: String(form.get("name") ?? ""), description: String(form.get("description") ?? "") } });
      formElement.reset();
      await refresh("Category added.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not add category."); }
    finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" /> Marketplace</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6"><div><p className="text-xs font-bold uppercase text-primary">Control room</p><h1 className="marketplace-title mt-2 text-4xl font-semibold text-foreground">Marketplace overview</h1></div><p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Signed in as {data.admin.fullName}</p></div>

        <section className="grid gap-5 border-b border-border py-7 sm:grid-cols-2 lg:grid-cols-5">
          <Metric label="Vendors" value={data.counts.vendors} icon={<Users aria-hidden="true" />} />
          <Metric label="Approved" value={data.counts.approvedVendors} icon={<Check aria-hidden="true" />} />
          <Metric label="Awaiting review" value={data.counts.pendingVendors} icon={<TriangleAlert aria-hidden="true" />} />
          <Metric label="Listings" value={data.counts.products} icon={<Tag aria-hidden="true" />} />
          <Metric label="Enquiries" value={data.counts.enquiries} icon={<Store aria-hidden="true" />} />
        </section>

        <section className="grid gap-10 py-8 lg:grid-cols-[1.05fr_.95fr]">
          <div>
            <div className="flex items-end justify-between gap-3 border-b border-border pb-4"><div><p className="text-xs font-bold uppercase text-primary">Trust and safety</p><h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Seller applications</h2></div><span className="text-sm text-muted-foreground">{data.vendors.filter((item) => item.status === "pending").length} pending</span></div>
            <div className="divide-y divide-border">
              {data.vendors.length ? data.vendors.map((vendor) => <article key={vendor.id} className="py-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-foreground">{vendor.businessName}</h3><p className="mt-1 text-sm text-muted-foreground">{vendor.ownerName} · {vendor.ownerEmail}</p><p className="mt-1 text-sm text-muted-foreground">{vendor.categoryName} · {vendor.locality} · {vendor.phone}</p><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{vendor.description}</p></div><span className="rounded-sm bg-secondary px-2 py-1 text-xs font-semibold capitalize text-secondary-foreground">{vendor.status}</span></div>
                {vendor.status === "pending" || vendor.status === "rejected" ? <div className="mt-3 flex flex-wrap items-center gap-2">
                  {vendor.status === "pending" && <Button size="sm" onClick={async () => { try { await setVendorStatusFn({ data: { id: vendor.id, status: "approved", reason: "" } }); await refresh("Seller approved and storefront published."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not approve seller."); } }}>Approve</Button>}
                  <Input value={reasonByVendor[vendor.id] ?? ""} onChange={(event) => setReasonByVendor((current) => ({ ...current, [vendor.id]: event.target.value }))} placeholder="Reason for rejection" aria-label={`Rejection reason for ${vendor.businessName}`} className="h-9 max-w-sm" />
                  <Button size="sm" variant="outline" onClick={async () => { try { await setVendorStatusFn({ data: { id: vendor.id, status: "rejected", reason: reasonByVendor[vendor.id] ?? "Please update your business information." } }); await refresh("Application rejected."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not reject seller."); } }}>Reject</Button>
                </div> : <div className="mt-3 flex gap-2">{vendor.status === "approved" ? <Button size="sm" variant="outline" onClick={async () => { try { await setVendorStatusFn({ data: { id: vendor.id, status: "suspended", reason: "" } }); await refresh("Storefront suspended."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not suspend seller."); } }}>Suspend storefront</Button> : vendor.status === "suspended" ? <Button size="sm" variant="outline" onClick={async () => { try { await setVendorStatusFn({ data: { id: vendor.id, status: "approved", reason: "" } }); await refresh("Storefront restored."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not restore seller."); } }}>Restore storefront</Button> : null}</div>}
              </article>) : <p className="py-8 text-sm text-muted-foreground">No seller applications yet.</p>}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase text-primary">Catalogue review</p><h2 className="marketplace-title mt-2 border-b border-border pb-4 text-2xl font-semibold text-foreground">Product listings</h2>
            <div className="divide-y divide-border">{data.products.length ? data.products.map((product) => <article key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-medium text-foreground">{product.name}</h3><p className="mt-1 text-xs text-muted-foreground">{product.vendorName} · {product.categoryName} · ₹{product.price.toFixed(2)}</p></div><select aria-label={`Moderation status for ${product.name}`} value={product.status} onChange={async (event) => { try { await setProductModerationFn({ data: { id: product.id, status: event.target.value as "draft" | "published" | "unavailable" | "archived" } }); await refresh("Listing moderation updated."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update listing."); } }} className="h-9 rounded-md border border-input bg-background px-2 text-sm"><option value="published">Published</option><option value="unavailable">Unavailable</option><option value="draft">Draft</option><option value="archived">Archived</option></select></article>) : <p className="py-8 text-sm text-muted-foreground">No products to review yet.</p>}</div>
          </div>
        </section>

        <section className="grid gap-8 border-t border-border py-8 md:grid-cols-[.75fr_1.25fr]">
          <div><p className="text-xs font-bold uppercase text-primary">Browse structure</p><h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Categories</h2><form onSubmit={submitCategory} className="mt-4 space-y-3"><div className="space-y-2"><Label htmlFor="category-name">Category name</Label><Input id="category-name" name="name" minLength={2} maxLength={80} required /></div><div className="space-y-2"><Label htmlFor="category-description">Description (optional)</Label><Textarea id="category-description" name="description" maxLength={300} /></div><Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add category"}</Button></form></div>
          <div className="divide-y divide-border">{data.categories.map((category) => <div key={category.id} className="flex items-center justify-between gap-4 py-3"><div><p className="font-medium text-foreground">{category.name}</p><p className="text-xs text-muted-foreground">{category.description || "No description"}</p></div><Button size="sm" variant="outline" onClick={async () => { try { await changeCategoryVisibilityFn({ data: { id: category.id, active: !category.active } }); await refresh(category.active ? "Category hidden from browsing." : "Category made visible."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update category."); } }}>{category.active ? "Hide" : "Show"}</Button></div>)}</div>
        </section>
      </main>
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return <div className="border-l-2 border-primary/30 pl-4"><span className="text-primary">{icon}</span><p className="mt-2 text-xs font-bold uppercase text-muted-foreground">{label}</p><p className="marketplace-title text-3xl font-semibold text-foreground">{value}</p></div>;
}