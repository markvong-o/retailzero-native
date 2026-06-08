"use client";
import { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  CheckCircle,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { CheckoutForm, Cart, Product } from "@/lib/types";

type Props = CheckoutForm & {
  onSubmit?: () => void;
};

function formatCents(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function CartSummary({ cart, products }: { cart: Cart; products: Product[] }) {
  const productById = new Map(products.map((p) => [p.id, p]));
  return (
    <div className="space-y-2 rounded-md border border-[color:var(--border)] bg-[color:var(--background)]/50 p-3">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        Order summary
      </div>
      <ul className="space-y-1.5">
        {cart.items.map((item, i) => {
          const p = productById.get(item.productId);
          if (!p) return null;
          return (
            <li
              key={`${item.productId}-${i}`}
              className="flex items-center gap-2 text-[13px]"
            >
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded">
                <Image
                  src={p.imageUrl}
                  alt={p.name}
                  fill
                  sizes="36px"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="truncate font-medium text-foreground">
                  {p.name}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  US {item.sizeUS} · qty {item.qty}
                </div>
              </div>
              <div className="text-foreground/85">
                {formatCents(p.priceCents * item.qty)}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="space-y-0.5 pt-2 text-[12.5px]">
        <Row label="Subtotal" value={formatCents(cart.subtotalCents)} />
        <Row label="Shipping" value={formatCents(cart.shippingCents)} />
        <Row
          label="Total"
          value={formatCents(cart.totalCents)}
          emphasize
        />
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  emphasize,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span
        className={
          emphasize
            ? "text-[13px] font-medium text-foreground"
            : "text-muted-foreground"
        }
      >
        {label}
      </span>
      <span
        className={
          emphasize
            ? "text-[13px] font-semibold text-foreground"
            : "text-foreground/85"
        }
      >
        {value}
      </span>
    </div>
  );
}

function Field({
  label,
  ...rest
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="space-y-1">
      <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <Input {...rest} />
    </label>
  );
}

export function CheckoutFormCard({
  cart,
  products,
  prefill,
  willTriggerCiba,
  willTriggerAuth,
  status,
  onSubmit,
}: Props) {
  const [submitting, setSubmitting] = useState(false);
  // The form is editable, but values are demo prefill. Edits do not flow
  // server-side; the engine reuses the existing cart for finalizeCheckout.
  const [fullName, setFullName] = useState(prefill.fullName);
  const [email, setEmail] = useState(prefill.email);
  const [address1, setAddress1] = useState(prefill.address1);
  const [address2, setAddress2] = useState(prefill.address2 ?? "");
  const [city, setCity] = useState(prefill.city);
  const [stateCode, setStateCode] = useState(prefill.state);
  const [zip, setZip] = useState(prefill.zip);
  const [country, setCountry] = useState(prefill.country);
  const [cardNumber, setCardNumber] = useState(prefill.cardNumberMasked);
  const [expMonth, setExpMonth] = useState(prefill.cardExpMonth);
  const [expYear, setExpYear] = useState(prefill.cardExpYear);
  const [cvc, setCvc] = useState(prefill.cardCvc);

  if (status === "resolved") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12.5px] text-emerald-700"
      >
        <CheckCircle className="h-3.5 w-3.5" />
        <span className="font-medium">Order placed</span>
      </motion.div>
    );
  }

  if (status === "superseded") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-[12.5px] text-slate-600"
      >
        <XCircle className="h-3.5 w-3.5" />
        <span>Checkout abandoned</span>
      </motion.div>
    );
  }

  const isSubmitting = submitting || status === "submitted";

  function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitting(true);
    onSubmit?.();
  }

  return (
    <motion.form
      layout
      onSubmit={handlePlaceOrder}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-4 rounded-lg border border-[color:var(--border)] bg-white p-4 shadow-[0_8px_28px_-18px_rgba(22,19,31,0.18)]"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[color:var(--brand)]" />
          <h3 className="text-[14px] font-semibold text-foreground">
            Checkout
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[color:var(--brand)]/40 bg-[color:var(--brand-tint)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[color:var(--brand-ink)]">
          <Sparkles className="h-3 w-3" />
          Demo data prefilled
        </span>
      </div>

      <CartSummary cart={cart} products={products} />

      {/* Shipping */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
          <h4 className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
            Shipping address
          </h4>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <Field
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="col-span-2">
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="col-span-2">
            <Field
              label="Street"
              value={address1}
              onChange={(e) => setAddress1(e.target.value)}
              autoComplete="address-line1"
            />
          </div>
          <div className="col-span-2">
            <Field
              label="Apt / suite (optional)"
              value={address2}
              onChange={(e) => setAddress2(e.target.value)}
              autoComplete="address-line2"
            />
          </div>
          <Field
            label="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            autoComplete="address-level2"
          />
          <div className="grid grid-cols-2 gap-2">
            <Field
              label="State"
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              autoComplete="address-level1"
            />
            <Field
              label="ZIP"
              value={zip}
              onChange={(e) => setZip(e.target.value)}
              autoComplete="postal-code"
            />
          </div>
          <div className="col-span-2">
            <Field
              label="Country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              autoComplete="country-name"
            />
          </div>
        </div>
      </section>

      {/* Payment */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
          <h4 className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
            Payment
          </h4>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <Field
              label="Card number"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              autoComplete="cc-number"
              inputMode="numeric"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field
              label="MM"
              value={expMonth}
              onChange={(e) => setExpMonth(e.target.value)}
              autoComplete="cc-exp-month"
              inputMode="numeric"
              maxLength={2}
            />
            <Field
              label="YY"
              value={expYear}
              onChange={(e) => setExpYear(e.target.value)}
              autoComplete="cc-exp-year"
              inputMode="numeric"
              maxLength={2}
            />
          </div>
          <Field
            label="CVC"
            value={cvc}
            onChange={(e) => setCvc(e.target.value)}
            autoComplete="cc-csc"
            inputMode="numeric"
            maxLength={4}
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          The card above is a Stripe test number. No real charge is made.
        </p>
      </section>

      {/* Conditional notes */}
      {willTriggerAuth && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[12px] text-amber-800">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            We will verify your identity before finalizing the order.
          </span>
        </div>
      )}
      {willTriggerCiba && (
        <div className="flex items-start gap-2 rounded-md border border-violet-200 bg-violet-50 p-2.5 text-[12px] text-violet-800">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            This purchase will require approval on your phone after you submit.
          </span>
        </div>
      )}

      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand)]/90"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Placing order…
          </>
        ) : (
          <>Place order · {formatCents(cart.totalCents)}</>
        )}
      </Button>
    </motion.form>
  );
}
