import { useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, ArrowLeft, Check, CircleAlert, PackagePlus, Save, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/site-header";
import {
  addProduct,
  changeEnquiryStatus,
  editProduct,
  getCurrentUserFn,
  getVendorDashboard,
  removeProduct,
  saveVendorProfile,
  uploadProductImage,
} from "@/lib/marketplace.functions";
import type { PublicProduct } from "@/lib/marketplace.types";

const dashboardQuery = queryOptions({ queryKey: ["vendor-dashboard"], queryFn: () => getVendorDashboard() });

export const Route = createFileRoute("/vendor")({
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (user?.role !== "vendor") throw redirect({ to: "/account" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  head: () => ({ meta: [
    { title: "Seller dashboard · Local Loop" },
    { name: "description", content: "Manage your Local Loop storefront, catalogue, availability, and customer enquiries." },
    { property: "og:title", content: "Seller dashboard · Local Loop" },
    { property: "og:description", content: "Manage your storefront and connect with nearby customers." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: VendorDashboard,
});

function VendorDashboard() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const addProductFn = useServerFn(addProduct);
  const editProductFn = useServerFn(editProduct);
  const removeProductFn = useServerFn(removeProduct);
  const saveProfileFn = useServerFn(saveVendorProfile);
  const updateEnquiryFn = useServerFn(changeEnquiryStatus);
  const uploadImageFn = useServerFn(uploadProductImage);

  async function refresh(message: string) {
    await queryClient.invalidateQueries({ queryKey: ["vendor-dashboard"] });
    await queryClient.invalidateQueries({ queryKey: ["marketplace"] });
    toast.success(message);
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      let imageUrl: string | null = null;
      const selectedImage = form.get("image");
      if (selectedImage instanceof File && selectedImage.size > 0) {
        const imageForm = new FormData();
        imageForm.set("image", selectedImage);
        imageUrl = (await uploadImageFn({ data: imageForm })).imageUrl;
      }
      await addProductFn({ data: {
        name: String(form.get("name") ?? ""),
        description: String(form.get("description") ?? ""),
        categoryId: String(form.get("categoryId") ?? ""),
        price: Number(form.get("price")),
        discountPrice: form.get("discountPrice") ? Number(form.get("discountPrice")) : null,
        stockQuantity: form.get("stockQuantity") ? Number(form.get("stockQuantity")) : null,
        imageUrl,
      } });
      formElement.reset();
      await refresh("Product added to your catalogue.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add that product.");
    } finally { setBusy(false); }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await saveProfileFn({ data: {
        businessName: String(form.get("businessName") ?? ""),
        description: String(form.get("description") ?? ""),
        categoryId: String(form.get("categoryId") ?? ""),
        phone: String(form.get("phone") ?? ""),
        whatsapp: String(form.get("whatsapp") ?? ""),
        address: String(form.get("address") ?? ""),
        locality: String(form.get("locality") ?? ""),
        pincode: String(form.get("pincode") ?? ""),
        openingHours: String(form.get("openingHours") ?? ""),
      } });
      await refresh("Store profile saved.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save your profile."); }
  }

  async function saveProduct(product: PublicProduct, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await editProductFn({ data: {
        id: product.id,
        name: String(form.get("name") ?? ""),
        description: String(form.get("description") ?? ""),
        categoryId: String(form.get("categoryId") ?? ""),
        price: Number(form.get("price")),
        discountPrice: form.get("discountPrice") ? Number(form.get("discountPrice")) : null,
        stockQuantity: form.get("stockQuantity") ? Number(form.get("stockQuantity")) : null,
        imageUrl: product.imageUrl,
        availability: form.get("availability") === "on",
      } });
      await refresh("Listing updated.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update that listing."); }
  }

  async function changeStatus(id: string, status: string) {
    try {
      await updateEnquiryFn({ data: { id, status: status as "new" | "contacted" | "accepted" | "rejected" | "completed" | "cancelled" } });
      await refresh("Enquiry status updated.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update the enquiry."); }
  }

  const vendor = data.vendor;
  if (!vendor) return <div className="min-h-screen bg-background"><SiteHeader /><p className="mx-auto max-w-3xl px-5 py-12 text-muted-foreground">Your shop profile could not be found.</p></div>;
  const availableCount = data.products.filter((item) => item.availability).length;
  const newEnquiries = data.enquiries.filter((item) => item.status === "new").length;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" /> Marketplace</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
          <div><p className="text-xs font-bold uppercase text-primary">Seller space</p><h1 className="marketplace-title mt-2 text-4xl font-semibold text-foreground">{vendor.businessName}</h1><p className="mt-2 text-sm text-muted-foreground">{vendor.locality} · {vendor.categoryName}</p></div>
          <div className={`flex items-center gap-2 rounded-sm px-3 py-2 text-sm font-medium ${vendor.status === "approved" ? "bg-secondary text-secondary-foreground" : "bg-accent text-accent-foreground"}`}>
            {vendor.status === "approved" ? <Check className="size-4" aria-hidden="true" /> : <CircleAlert className="size-4" aria-hidden="true" />}
            {vendor.status === "approved" ? "Store is public" : `Application ${vendor.status}`}
          </div>
        </div>
        {vendor.status !== "approved" && <p className="my-5 border-l-2 border-accent pl-4 text-sm leading-6 text-muted-foreground">Your shop and listings remain private until reviewed. You can finish setting up your catalogue while you wait.</p>}

        <section className="grid gap-4 border-b border-border py-6 sm:grid-cols-3">
          <Metric label="Total listings" value={String(data.products.length)} />
          <Metric label="Available" value={String(availableCount)} />
          <Metric label="New enquiries" value={String(newEnquiries)} />
        </section>

        <section className="grid gap-10 py-8 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <p className="text-xs font-bold uppercase text-primary">Store settings</p>
            <h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Your business details</h2>
            <form onSubmit={submitProfile} className="mt-5 space-y-4">
              <Field label="Business name" name="businessName" defaultValue={vendor.businessName} required />
              <div className="space-y-2"><Label htmlFor="profile-description">Description</Label><Textarea id="profile-description" name="description" defaultValue={vendor.description} required minLength={10} /></div>
              <div className="space-y-2"><Label htmlFor="profile-category">Category</Label><select id="profile-category" name="categoryId" defaultValue={vendor.categoryId} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Phone" name="phone" defaultValue={vendor.phone} required /><Field label="WhatsApp" name="whatsapp" defaultValue={vendor.whatsapp} /></div>
              <Field label="Street address" name="address" defaultValue={vendor.address} required />
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Area / locality" name="locality" defaultValue={vendor.locality} required /><Field label="Postal code" name="pincode" defaultValue={vendor.pincode} required /></div>
              <Field label="Opening hours" name="openingHours" defaultValue={vendor.openingHours} />
              <Button type="submit" variant="outline"><Save aria-hidden="true" /> Save profile</Button>
            </form>
          </div>

          <div>
            <p className="text-xs font-bold uppercase text-primary">Catalogue</p>
            <h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Add a product</h2>
            <form onSubmit={submitProduct} className="mt-5 grid gap-4 border-b border-border pb-7 sm:grid-cols-2">
              <Field label="Product name" name="name" required />
              <div className="space-y-2"><Label htmlFor="product-category">Category</Label><select id="product-category" name="categoryId" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" required defaultValue=""><option value="" disabled>Choose a category</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
              <Field label="Price (₹)" name="price" type="number" min="0" step="0.01" required />
              <Field label="Offer price (optional)" name="discountPrice" type="number" min="0" step="0.01" />
              <Field label="Quantity in stock (optional)" name="stockQuantity" type="number" min="0" step="1" />
              <div className="space-y-2"><Label htmlFor="product-image">Product image (JPEG, PNG, or WebP; up to 5 MB)</Label><Input id="product-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="product-description">Description</Label><Textarea id="product-description" name="description" required minLength={3} /></div>
              <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add product"}<PackagePlus aria-hidden="true" /></Button></div>
            </form>

            <div className="mt-6 flex items-end justify-between gap-3 border-b border-border pb-3"><h3 className="marketplace-title text-xl font-semibold text-foreground">Your listings</h3><span className="text-xs text-muted-foreground">{data.products.length} total</span></div>
            <div className="divide-y divide-border">
              {data.products.length ? data.products.map((product) => (
                <article key={product.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><h4 className="font-semibold text-foreground">{product.name}</h4><p className="mt-1 text-sm text-muted-foreground">₹{product.price.toFixed(2)} · {product.categoryName} · {product.availability ? "Available" : "Unavailable"}</p></div>
                    <Button type="button" size="sm" variant="ghost" onClick={async () => { try { await removeProductFn({ data: { id: product.id } }); await refresh("Listing archived."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not remove listing."); } }} aria-label={`Archive ${product.name}`}><Archive aria-hidden="true" /></Button>
                  </div>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium text-primary">Edit listing</summary>
                    <form onSubmit={(event) => saveProduct(product, event)} className="mt-4 grid gap-3 sm:grid-cols-2">
                      <Field label="Name" name="name" defaultValue={product.name} required />
                      <Field label="Price (₹)" name="price" type="number" min="0" step="0.01" defaultValue={String(product.price)} required />
                      <Field label="Offer price" name="discountPrice" type="number" min="0" step="0.01" defaultValue={product.discountPrice === null ? "" : String(product.discountPrice)} />
                      <Field label="Stock quantity" name="stockQuantity" type="number" min="0" defaultValue={product.stockQuantity === null ? "" : String(product.stockQuantity)} />
                      <div className="space-y-2"><Label htmlFor={`category-${product.id}`}>Category</Label><select id={`category-${product.id}`} name="categoryId" defaultValue={product.categoryId} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
                      <div className="flex items-center gap-2 self-end pb-2"><input id={`availability-${product.id}`} name="availability" type="checkbox" defaultChecked={product.availability} className="size-4 accent-primary" /><Label htmlFor={`availability-${product.id}`}>Available for enquiries</Label></div>
                      <div className="space-y-2 sm:col-span-2"><Label htmlFor={`description-${product.id}`}>Description</Label><Textarea id={`description-${product.id}`} name="description" defaultValue={product.description} required minLength={3} /></div>
                      <div className="sm:col-span-2"><Button type="submit" size="sm" variant="outline"><Save aria-hidden="true" /> Save changes</Button></div>
                    </form>
                  </details>
                </article>
              )) : <p className="py-7 text-sm text-muted-foreground">Your catalogue is empty. Add your first product above.</p>}
            </div>
          </div>
        </section>

        <section className="border-t border-border py-8">
          <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase text-primary">Customer messages</p><h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Enquiries</h2></div><span className="text-sm text-muted-foreground">{data.enquiries.length} received</span></div>
          {data.enquiries.length ? <div className="mt-4 divide-y divide-border">{data.enquiries.map((enquiry) => <article key={enquiry.id} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="font-semibold text-foreground">{enquiry.customerName} · {enquiry.productName}</p><p className="mt-1 text-sm text-muted-foreground">{enquiry.message}</p><a className="mt-1 inline-block text-sm text-primary hover:underline" href={`tel:${enquiry.customerPhone}`}>{enquiry.customerPhone}</a><p className="mt-1 text-xs text-muted-foreground">{new Date(enquiry.createdAt).toLocaleString()}</p></div><select aria-label={`Status for enquiry from ${enquiry.customerName}`} value={enquiry.status} onChange={(event) => void changeStatus(enquiry.id, event.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-40"><option value="new">New</option><option value="contacted">Contacted</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></article>)}</div> : <p className="py-7 text-sm text-muted-foreground">No enquiries yet. New customer messages will appear here.</p>}
        </section>
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="border-l-2 border-primary/30 pl-4"><p className="text-xs font-bold uppercase text-muted-foreground">{label}</p><p className="marketplace-title mt-1 text-3xl font-semibold text-foreground">{value}</p></div>;
}

function Field({ label, name, type = "text", defaultValue, required = false, min, step }: {
  label: string; name: string; type?: string; defaultValue?: string; required?: boolean; min?: string; step?: string;
}) {
  return <div className="space-y-2"><Label htmlFor={`${name}-${defaultValue ?? "new"}`}>{label}</Label><Input id={`${name}-${defaultValue ?? "new"}`} name={name} type={type} defaultValue={defaultValue} required={required} min={min} step={step} /></div>;
}