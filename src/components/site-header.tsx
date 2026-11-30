import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Store } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link to="/" className="flex items-center gap-3 text-foreground" aria-label="Local Loop home">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Store className="size-5" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="marketplace-title block text-xl font-bold">Local Loop</span>
            <span className="text-[11px] text-muted-foreground">GOOD THINGS, CLOSE BY</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main navigation">
          <Link to="/vendor" className="hidden text-sm font-medium text-foreground/80 transition-colors hover:text-primary sm:inline-flex">For sellers</Link>
          <Button asChild size="sm" variant="outline">
            <Link to="/account">Sign in <ArrowUpRight aria-hidden="true" /></Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}