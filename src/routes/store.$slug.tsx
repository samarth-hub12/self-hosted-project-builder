import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, MapPin, Phone, Store as StoreIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductTile } from "@/components/product-tile";
import { SiteHeader } from "@/components/site-header";
import { getStore } from "@/lib/marketplace.functions";

const storeQuery = (slug: string) => queryOptions({
  queryKey: ["store", slug],
  queryFn: () => getStore({ data: { slug } }),
});

export const Route = createFileRoute("/store/$slug")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(storeQuery(params.slug));
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => ({ meta: [
    { title: loaderData ? `${loaderData.vendor.businessName} · Local Loop` : "Local shop · Local Loop" },
    { name: "description", content: loaderData?.vendor.description ?? "Browse a local business on Local Loop." },
    { property: "og:title", content: loaderData ? `${loaderData.vendor.businessName} · Local Loop` : "Local shop · Local Loop" },
    { property: "og:description", content: loaderData?.vendor.description ?? "Browse a local business on Local Loop." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: StorePage,
});

function StorePage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(storeQuery(slug));
  if (!data) return null;
  const { vendor, products } = data;
  const whatsapp = vendor.whatsapp.replace(/[^\d+]/g, "");
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" /> Marketplace</Link>
        <section className="mt-7 grid gap-6 border-b border-border pb-8 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="text-xs font-bold uppercase text-primary">{vendor.categoryName} · {vendor.locality}</p>
            <h1 className="marketplace-title mt-3 text-4xl font-semibold text-foreground">{vendor.businessName}</h1>
            <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">{vendor.description}</p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground"><span className="flex items-center gap-2"><MapPin className="size-4 text-primary" aria-hidden="true" />{vendor.address}, {vendor.locality} {vendor.pincode}</span>{vendor.openingHours && <span>{vendor.openingHours}</span>}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><a href={`tel:${vendor.phone}`}><Phone aria-hidden="true" /> Call shop</a></Button>
            {whatsapp && <Button asChild><a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">Message on WhatsApp <ArrowUpRight aria-hidden="true" /></a></Button>}
          </div>
        </section>
        <section className="py-8">
          <div className="mb-5 flex items-end justify-between border-b border-border pb-4"><div><p className="mb-1 text-xs font-bold uppercase text-primary">Store catalogue</p><h2 className="marketplace-title text-2xl font-semibold text-foreground">{products.length} {products.length === 1 ? "listing" : "listings"}</h2></div><span className="flex items-center gap-2 text-xs text-muted-foreground"><StoreIcon className="size-4" aria-hidden="true" /> Local pickup by arrangement</span></div>
          {products.length ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductTile key={product.id} product={product} />)}</div> : <p className="py-12 text-center text-muted-foreground">This shop has not added products yet.</p>}
        </section>
      </main>
    </div>
  );
}