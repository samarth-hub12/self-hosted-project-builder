import { useState, type FormEvent } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowUpRight, MapPin, Phone, Send, Tag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/site-header";
import { getProduct, submitEnquiry } from "@/lib/marketplace.functions";

const productQuery = (id: string) => queryOptions({ queryKey: ["product", id], queryFn: () => getProduct({ data: { id } }) });

export const Route = createFileRoute("/product/$id")({
  loader: async ({ context, params }) => {
    const product = await context.queryClient.ensureQueryData(productQuery(params.id));
    if (!product) throw notFound();
    return product;
  },
  head: ({ loaderData }) => ({ meta: [
    { title: loaderData ? `${loaderData.name} · Local Loop` : "Local product · Local Loop" },
    { name: "description", content: loaderData?.description ?? "View a product from a nearby independent shop." },
    { property: "og:title", content: loaderData ? `${loaderData.name} · Local Loop` : "Local product · Local Loop" },
    { property: "og:description", content: loaderData?.description ?? "View a product from a nearby independent shop." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: ProductPage,
});

function ProductPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(productQuery(id));
  const [busy, setBusy] = useState(false);
  const submitFn = useServerFn(submitEnquiry);
  if (!data) return null;
  const productId = data.id;
  const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await submitFn({ data: {
        productId, vendorId: null,
        customerName: String(form.get("customerName") ?? ""),
        customerPhone: String(form.get("customerPhone") ?? ""),
        customerEmail: String(form.get("customerEmail") ?? ""),
        quantity: Number(form.get("quantity") ?? 1),
        message: String(form.get("message") ?? ""),
        fulfilmentType: String(form.get("fulfilmentType") ?? "pickup") as "pickup" | "delivery" | "unsure",
      } });
      toast.success("Your enquiry has been sent to the shop.");
      formElement.reset();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn't send your enquiry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" /> Marketplace</Link>
        <div className="mt-7 grid gap-10 lg:grid-cols-[1.05fr_.95fr]">
          <section>
            <div className="product-placeholder flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md" data-category={data.categoryName}>
              {data.imageUrl ? <img src={data.imageUrl} alt={data.name} className="size-full object-cover" /> : <Tag className="size-16 text-primary-foreground opacity-70" strokeWidth={1.25} aria-hidden="true" />}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 text-sm"><span className="rounded-sm bg-secondary px-3 py-1 font-medium text-secondary-foreground">{data.categoryName}</span><span className="text-muted-foreground">{data.availability ? "Available now" : "Currently unavailable"}</span></div>
            <h1 className="marketplace-title mt-4 text-4xl font-semibold text-foreground">{data.name}</h1>
            <p className="mt-4 leading-7 text-muted-foreground">{data.description}</p>
            <p className="mt-5 text-2xl font-bold text-foreground">{price.format(data.discountPrice ?? data.price)}{data.discountPrice !== null && <span className="ml-2 text-base font-normal text-muted-foreground line-through">{price.format(data.price)}</span>}</p>
            <div className="mt-7 border-y border-border py-5">
              <p className="mb-3 text-xs font-bold uppercase text-primary">Sold by</p>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div><Link to="/store/$slug" params={{ slug: data.vendorSlug }} className="font-semibold text-foreground hover:text-primary">{data.vendorName}<ArrowUpRight className="ml-1 inline size-4" aria-hidden="true" /></Link><p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4" aria-hidden="true" />{data.locality}</p></div>
                <Button asChild variant="outline"><a href={`tel:${data.phone}`}><Phone aria-hidden="true" /> Call seller</a></Button>
              </div>
            </div>
          </section>
          <section className="self-start border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <p className="text-xs font-bold uppercase text-primary">Ask the seller</p>
            <h2 className="marketplace-title mt-2 text-2xl font-semibold text-foreground">Check availability or arrange pickup</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-muted-foreground">Your details go only to this shop so they can reply to your enquiry.</p>
            {data.availability ? <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Your name" name="customerName" required /><Field label="Phone number" name="customerPhone" type="tel" required /></div>
              <Field label="Email (optional)" name="customerEmail" type="email" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="quantity">Quantity</Label><Input id="quantity" name="quantity" type="number" min="1" max="1000" defaultValue="1" required /></div>
                <div className="space-y-2"><Label htmlFor="fulfilmentType">Preference</Label><select id="fulfilmentType" name="fulfilmentType" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="pickup">Pick up</option><option value="delivery">Ask about delivery</option><option value="unsure">Not sure yet</option></select></div>
              </div>
              <div className="space-y-2"><Label htmlFor="message">Message</Label><Textarea id="message" name="message" minLength={3} maxLength={1000} defaultValue={`Hi, is ${data.name} available?`} required /></div>
              <Button type="submit" disabled={busy} className="w-full">{busy ? "Sending…" : "Send enquiry"}<Send aria-hidden="true" /></Button>
            </form> : <p className="border-l-2 border-accent pl-4 text-sm leading-6 text-muted-foreground">This listing is marked unavailable. Contact the shop to ask when it may be back.</p>}
          </section>
        </div>
      </main>
    </div>
  );
}

function Field({ label, name, type = "text", required = false }: { label: string; name: string; type?: string; required?: boolean }) {
  return <div className="space-y-2"><Label htmlFor={`enquiry-${name}`}>{label}</Label><Input id={`enquiry-${name}`} name={name} type={type} required={required} /></div>;
}