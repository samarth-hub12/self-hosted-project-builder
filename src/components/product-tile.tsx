import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Tag } from "lucide-react";
import type { PublicProduct } from "@/lib/marketplace.types";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function ProductTile({ product }: { product: PublicProduct }) {
  return (
    <article className="group overflow-hidden rounded-md border border-border bg-card transition-shadow hover:shadow-md">
      <Link to="/product/$id" params={{ id: product.id }} className="block">
        <div className="product-placeholder relative flex aspect-[4/3] items-center justify-center overflow-hidden text-primary-foreground" data-category={product.categoryName}>
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} className="size-full object-cover" loading="lazy" />
          ) : (
            <Tag className="size-12 opacity-70" strokeWidth={1.3} aria-hidden="true" />
          )}
          <span className="absolute left-3 top-3 rounded-sm bg-background/90 px-2 py-1 text-[11px] font-semibold text-foreground">
            {product.categoryName}
          </span>
          {!product.availability && (
            <span className="absolute right-3 top-3 rounded-sm bg-foreground px-2 py-1 text-[11px] font-semibold text-background">Unavailable</span>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-semibold leading-snug text-card-foreground group-hover:text-primary">{product.name}</h3>
            <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-base font-bold text-card-foreground">{rupees.format(product.discountPrice ?? product.price)}</span>
            {product.discountPrice !== null && <span className="text-xs text-muted-foreground line-through">{rupees.format(product.price)}</span>}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span className="truncate">{product.vendorName}</span>
            <span className="shrink-0">{product.locality}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}