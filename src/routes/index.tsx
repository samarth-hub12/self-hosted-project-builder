import { useMemo, useState } from "react";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Boxes, MapPin, Search, ShoppingBasket, Sparkles, Store, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductTile } from "@/components/product-tile";
import { SiteHeader } from "@/components/site-header";
import { getMarketplace } from "@/lib/marketplace.functions";
import type { MarketplaceData } from "@/lib/marketplace.types";

const marketplaceQuery = queryOptions({
  queryKey: ["marketplace"],
  queryFn: () => getMarketplace(),
});

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(marketplaceQuery),
  errorComponent: MarketplaceLoadError,
  head: () => ({
    meta: [
      { title: "Local Loop — Shop Nearby" },
      { name: "description", content: "Find independent shops and locally available products in your neighbourhood." },
      { property: "og:title", content: "Local Loop — Shop Nearby" },
      { property: "og:description", content: "Find independent shops and locally available products in your neighbourhood." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MarketplaceHome,
});

function MarketplaceLoadError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const errorMessage = error instanceof Error ? error.message : "";
  const needsOwnServer = errorMessage.includes("__dirname is not defined");
  const needsDatabaseSetup = errorMessage.includes("no such table:");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <section className="w-full max-w-xl border-t-2 border-primary pt-7">
        <p className="text-sm font-semibold uppercase text-primary">Local Loop</p>
        <h1 className="marketplace-title mt-3 text-3xl font-semibold text-foreground">
          {needsOwnServer
            ? "Your marketplace needs its own server"
            : needsDatabaseSetup
              ? "Your marketplace database needs setup"
              : "The marketplace couldn’t load"}
        </h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          {needsOwnServer
            ? "This hosted preview cannot access the database stored on your own server. Run Local Loop on your Node.js server to browse shops, sign in, and manage listings."
            : needsDatabaseSetup
              ? "The marketplace tables are missing. On your own server, run npm run db:setup in the project folder, then restart Local Loop. The hosted preview cannot access this self-hosted database, so use your own Node.js server for the full marketplace."
              : "The marketplace data could not be loaded. Check that your Local Loop server is running, then try again."}
        </p>
        {(needsOwnServer || needsDatabaseSetup) && (
          <p className="mt-3 text-sm text-muted-foreground">
            Setup instructions are in the project README under “Run on your server.”
          </p>
        )}
        <Button
          className="mt-6"
          variant="outline"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
      </section>
    </main>
  );
}

function MarketplaceHome() {
  const { data } = useSuspenseQuery(marketplaceQuery);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [localityInput, setLocalityInput] = useState("");
  const [locality, setLocality] = useState("");
  const allProducts = data.products;
  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    const place = locality.trim().toLowerCase();
    return allProducts.filter((product) => {
      const matchesText = !term || [product.name, product.description, product.vendorName, product.categoryName, product.locality]
        .some((value) => value.toLowerCase().includes(term));
      return matchesText && (category === "all" || product.categoryId === category)
        && (!place || product.locality.toLowerCase().includes(place));
    });
  }, [allProducts, category, locality, search]);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <section className="border-b border-border bg-secondary/60">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[1.05fr_.95fr] lg:items-end lg:py-16">
            <div className="max-w-2xl">
              <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4" aria-hidden="true" /> Your neighbourhood, in one place</p>
              <h1 className="marketplace-title max-w-xl text-4xl font-semibold leading-[1.08] text-foreground sm:text-5xl">Find the good stuff, <span className="text-primary">just around the corner.</span></h1>
              <p className="mt-4 max-w-lg text-base leading-7 text-muted-foreground">Browse independent shops, compare what is in stock, and ask the seller directly.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#browse"><Button size="lg">Explore nearby <ArrowRight aria-hidden="true" /></Button></a>
                <Button asChild size="lg" variant="outline"><Link to="/account">List your shop</Link></Button>
              </div>
            </div>
            <div className="relative min-w-0 border-l-2 border-primary/30 pl-6 sm:pl-8">
              <div className="mb-5 flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground"><MapPin className="size-4 text-primary" aria-hidden="true" /> Search local listings</div>
              <label className="sr-only" htmlFor="market-search">Product, shop, or category</label>
              <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput); }}>
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input id="market-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Try ‘notebooks’ or a shop name" className="h-14 border-0 bg-card pl-12 text-base shadow-sm" />
                </div>
                <Button type="submit" className="h-14 shrink-0"><Search aria-hidden="true" /><span>Search</span></Button>
              </form>
              <form className="mt-3 flex gap-3" onSubmit={(event) => { event.preventDefault(); setLocality(localityInput); }}>
                <label className="relative block min-w-0 flex-1">
                  <MapPin className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input value={localityInput} onChange={(event) => setLocalityInput(event.target.value)} placeholder="Area or locality" className="h-11 bg-card pl-9" aria-label="Filter by locality" />
                </label>
                <Button type="submit" variant="outline" className="h-11 shrink-0"><MapPin aria-hidden="true" /><span>Apply area</span></Button>
              </form>
            </div>
          </div>
        </section>

        <section id="browse" className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-bold uppercase text-primary">Browse by aisle</p>
              <h2 className="marketplace-title text-3xl font-semibold text-foreground">What are you looking for?</h2>
            </div>
            <p className="text-sm text-muted-foreground">{data.vendors.length} local {data.vendors.length === 1 ? "shop" : "shops"} · {allProducts.length} listings</p>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Filter by category">
            <Button size="sm" variant={category === "all" ? "default" : "outline"} onClick={() => setCategory("all")} className="shrink-0"><Boxes aria-hidden="true" /> All listings</Button>
            {data.categories.map((item) => (
              <Button key={item.id} size="sm" variant={category === item.id ? "default" : "outline"} onClick={() => setCategory(item.id)} className="shrink-0"><Tag aria-hidden="true" />{item.name}</Button>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-14 sm:px-8">
          <div className="mb-5 flex items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="mb-1 text-xs font-bold uppercase text-primary">Fresh from local shelves</p>
              <h2 className="marketplace-title text-2xl font-semibold text-foreground">Products near you</h2>
            </div>
            <span className="text-sm text-muted-foreground">{visibleProducts.length} found</span>
          </div>
          {visibleProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {visibleProducts.map((product) => <ProductTile key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="border-y border-border py-12 text-center">
              <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-secondary text-primary"><ShoppingBasket aria-hidden="true" /></span>
              <h3 className="marketplace-title text-xl font-semibold text-foreground">{allProducts.length === 0 ? "Your local shelves are waiting" : "No matching products"}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{allProducts.length === 0 ? "No shops have listed products yet. If you run a local business, you can start your storefront here." : "Try another search or clear one of the filters."}</p>
              {allProducts.length === 0 ? <Button asChild className="mt-5"><Link to="/account">Open a shop on Local Loop <ArrowRight aria-hidden="true" /></Link></Button> : <Button variant="outline" className="mt-5" onClick={() => { setSearchInput(""); setSearch(""); setLocalityInput(""); setLocality(""); setCategory("all"); }}>Clear filters</Button>}
            </div>
          )}
        </section>

        <section className="border-y border-border bg-card">
          <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 sm:px-8 md:grid-cols-[1fr_auto] md:items-center">
            <div className="flex gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"><Store aria-hidden="true" /></span>
              <div><h2 className="marketplace-title text-2xl font-semibold text-foreground">A little more local goes a long way.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Bring your shop online, keep your listings current, and let nearby customers find you.</p></div>
            </div>
            <Button asChild><Link to="/account">Set up your storefront <ArrowRight aria-hidden="true" /></Link></Button>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-muted-foreground sm:px-8">
        <span>© {new Date().getFullYear()} Local Loop</span>
        <div className="flex gap-5"><Link to="/account" className="hover:text-primary">Seller sign in</Link><Link to="/admin" className="hover:text-primary">Administrator</Link></div>
      </footer>
    </div>
  );
}