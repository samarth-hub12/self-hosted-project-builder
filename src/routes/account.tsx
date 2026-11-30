import { useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, Store, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/site-header";
import { getCurrentUserFn, getMarketplace, login, registerCustomer, registerVendor } from "@/lib/marketplace.functions";

export const Route = createFileRoute("/account")({
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (user?.role === "admin") throw redirect({ to: "/admin" });
    if (user?.role === "vendor") throw redirect({ to: "/vendor" });
    if (user) throw redirect({ to: "/" });
  },
  loader: () => getMarketplace(),
  head: () => ({ meta: [
    { title: "Sign in or join Local Loop" },
    { name: "description", content: "Sign in to your Local Loop account or register as a customer or local seller." },
    { property: "og:title", content: "Sign in or join Local Loop" },
    { property: "og:description", content: "Create a customer account or submit your local shop for approval." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: AccountPage,
});

function AccountPage() {
  const categories = Route.useLoaderData().categories;
  const [view, setView] = useState<"login" | "join">("login");
  const [accountType, setAccountType] = useState<"customer" | "vendor">("customer");
  const [busy, setBusy] = useState(false);
  const loginFn = useServerFn(login);
  const customerFn = useServerFn(registerCustomer);
  const vendorFn = useServerFn(registerVendor);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    try {
      const user = view === "login"
        ? await loginFn({ data: { email: value("email"), password: value("password") } })
        : accountType === "customer"
          ? await customerFn({ data: { fullName: value("fullName"), email: value("email"), password: value("password") } })
          : await vendorFn({ data: {
              ownerName: value("ownerName"), email: value("email"), password: value("password"),
              businessName: value("businessName"), categoryId: value("categoryId"),
              description: value("description"), phone: value("phone"), whatsapp: value("whatsapp"),
              address: value("address"), locality: value("locality"), pincode: value("pincode"), openingHours: value("openingHours"),
            } });
      queryClient.setQueryData(["current-user"], user);
      toast.success(view === "login" ? "You are signed in." : accountType === "vendor" ? "Your shop application is in review." : "Your account is ready.");
      if (user.role === "admin") await navigate({ to: "/admin" });
      else if (user.role === "vendor") await navigate({ to: "/vendor" });
      else await navigate({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn't complete that request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto grid max-w-7xl gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:py-16">
        <aside className="self-start border-l-2 border-primary/35 pl-6 lg:sticky lg:top-8">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" /> Back to browsing</Link>
          <p className="mt-10 text-xs font-bold uppercase text-primary">Local Loop accounts</p>
          <h1 className="marketplace-title mt-3 max-w-md text-4xl font-semibold leading-tight text-foreground">Find your place in the local loop.</h1>
          <p className="mt-4 max-w-md leading-7 text-muted-foreground">Customers can browse freely. Sellers can open a storefront and manage listings after signing in.</p>
          <ul className="mt-7 space-y-3 text-sm text-foreground/85">
            <li className="flex items-center gap-2"><Check className="size-4 text-primary" aria-hidden="true" /> One account for your marketplace activity</li>
            <li className="flex items-center gap-2"><Check className="size-4 text-primary" aria-hidden="true" /> Seller pages go public after review</li>
            <li className="flex items-center gap-2"><Check className="size-4 text-primary" aria-hidden="true" /> No fees to browse or submit an enquiry</li>
          </ul>
        </aside>

        <section className="max-w-2xl border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-9 lg:pt-0">
          <div className="mb-6 flex gap-2 border-b border-border pb-4">
            <Button type="button" size="sm" variant={view === "login" ? "default" : "ghost"} onClick={() => setView("login")}>Sign in</Button>
            <Button type="button" size="sm" variant={view === "join" ? "default" : "ghost"} onClick={() => setView("join")}>Create account</Button>
          </div>
          {view === "join" && (
            <div className="mb-6 grid grid-cols-2 gap-2" role="group" aria-label="Choose account type">
              <Button type="button" variant={accountType === "customer" ? "secondary" : "outline"} className="h-12 justify-start" onClick={() => setAccountType("customer")}><UserRound aria-hidden="true" /> Customer</Button>
              <Button type="button" variant={accountType === "vendor" ? "secondary" : "outline"} className="h-12 justify-start" onClick={() => setAccountType("vendor")}><Store aria-hidden="true" /> Local seller</Button>
            </div>
          )}
          <h2 className="marketplace-title text-2xl font-semibold text-foreground">{view === "login" ? "Welcome back" : accountType === "vendor" ? "Tell us about your shop" : "Join as a customer"}</h2>
          <p className="mb-6 mt-2 text-sm text-muted-foreground">{view === "login" ? "Use the email and password for your account." : accountType === "vendor" ? "Your shop stays private until an administrator approves it." : "Save time when you contact local sellers."}</p>
          <form onSubmit={submit} className="space-y-5">
            {view === "join" && accountType === "customer" && <Field label="Your name" name="fullName" autoComplete="name" required />}
            {view === "join" && accountType === "vendor" && <>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Owner name" name="ownerName" autoComplete="name" required /><Field label="Business name" name="businessName" required /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="categoryId">Business category</Label><select id="categoryId" name="categoryId" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" required defaultValue=""><option value="" disabled>Select category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
                <Field label="Phone number" name="phone" type="tel" autoComplete="tel" required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="WhatsApp number (optional)" name="whatsapp" type="tel" /><Field label="Opening hours (optional)" name="openingHours" placeholder="e.g. Mon–Sat, 9am–7pm" /></div>
              <div className="space-y-2"><Label htmlFor="description">About the business</Label><Textarea id="description" name="description" minLength={10} maxLength={1200} required placeholder="What do you make or sell?" /></div>
              <Field label="Street address" name="address" autoComplete="street-address" required />
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Area / locality" name="locality" required /><Field label="Postal code" name="pincode" autoComplete="postal-code" required /></div>
            </>}
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Password" name="password" type="password" autoComplete={view === "login" ? "current-password" : "new-password"} minLength={12} required {...(view === "join" ? { helper: "Use at least 12 characters." } : {})} />
            <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? "Please wait…" : view === "login" ? "Sign in" : accountType === "vendor" ? "Submit shop for review" : "Create customer account"}<ArrowRight aria-hidden="true" /></Button>
          </form>
        </section>
      </main>
    </div>
  );
}

function Field({ label, name, type = "text", helper, ...inputProps }: {
  label: string; name: string; type?: string; helper?: string; autoComplete?: string;
  required?: boolean; minLength?: number; placeholder?: string;
}) {
  const id = `account-${name}`;
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} name={name} type={type} required={inputProps.required} autoComplete={inputProps.autoComplete} minLength={inputProps.minLength} placeholder={inputProps.placeholder} />{helper && <p className="text-xs text-muted-foreground">{helper}</p>}</div>;
}