import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, LogOut, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getCurrentUserFn, logout } from "@/lib/marketplace.functions";

export function SiteHeader() {
  const currentUserFn = useServerFn(getCurrentUserFn);
  const logoutFn = useServerFn(logout);
  const { data: user, isPending } = useQuery({
    queryKey: ["current-user"],
    queryFn: () => currentUserFn(),
  });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await logoutFn();
      toast.success("You are signed out.");
      await navigate({ to: "/account", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out.");
      await queryClient.invalidateQueries({ queryKey: ["current-user"] });
    } finally {
      setSigningOut(false);
    }
  }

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
          {user?.role !== "vendor" && user?.role !== "admin" && <Link to="/vendor" className="hidden text-sm font-medium text-foreground/80 transition-colors hover:text-primary sm:inline-flex">For sellers</Link>}
          {user?.role === "vendor" && <Button asChild size="sm" variant="outline"><Link to="/vendor">My shop</Link></Button>}
          {user?.role === "admin" && <Button asChild size="sm" variant="outline"><Link to="/admin">Admin</Link></Button>}
          {user && <span className="hidden max-w-32 truncate text-sm font-medium text-foreground sm:inline" title={user.fullName}>Hi, {user.fullName}</span>}
          {!user && !isPending && <Button asChild size="sm" variant="outline"><Link to="/account">Sign in <ArrowUpRight aria-hidden="true" /></Link></Button>}
          {!user && isPending && <span className="text-xs text-muted-foreground" aria-live="polite">Checking account…</span>}
          {user && <Button type="button" size="sm" variant="outline" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={handleSignOut}>
            <LogOut aria-hidden="true" />
            <span className="hidden sm:inline">{signingOut ? "Signing out…" : "Sign out"}</span>
          </Button>}
        </nav>
      </div>
    </header>
  );
}