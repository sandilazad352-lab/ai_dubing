import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrapError } from "../lib/api";
import type { CheckoutRequest, SubscriptionPlan, UserSubscription, SubscriptionTierEnum } from "@avd/shared-types";

export function Billing() {
  const qc = useQueryClient();
  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await api.get<SubscriptionPlan[]>("/billing/plans")).data,
  });
  const sub = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get<UserSubscription>("/billing/subscription")).data,
  });

  const checkout = useMutation({
    mutationFn: async (body: CheckoutRequest) => (await api.post<{ url: string }>("/billing/checkout", body)).data,
    onSuccess: (data) => {
      if (data.url) window.location.href = data.url;
    },
  });

  const portal = useMutation({
    mutationFn: async () => (await api.post<{ url: string }>("/billing/portal", { returnUrl: window.location.href })).data,
    onSuccess: (data) => {
      if (data.url) window.location.href = data.url;
    },
  });

  return (
    <div className="space-y-6">
      <div className="card flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Billing</h1>
          <p className="text-sm text-gray-400 mt-1">
            Current plan: <span className="text-white">{sub.data?.tier ?? "FREE"}</span> · {sub.data?.status ?? "active"}
          </p>
        </div>
        {sub.data?.stripeCustomerId && (
          <button className="btn-ghost" onClick={() => portal.mutate()}>Manage subscription</button>
        )}
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        {plans.data?.map((plan) => (
          <div key={plan.id} className="card flex flex-col">
            <div className="text-sm text-gray-400">{plan.name}</div>
            <div className="text-3xl font-semibold mt-1">
              ${(plan.priceMonthly / 100).toFixed(0)}<span className="text-sm text-gray-400 font-normal">/mo</span>
            </div>
            <p className="text-sm text-gray-400 mt-2">{plan.description}</p>
            <ul className="mt-3 space-y-1 text-sm flex-1">
              {plan.features.map((f) => <li key={f}>• {f}</li>)}
            </ul>
            <button
              className="btn mt-4"
              disabled={plan.id === "FREE" || checkout.isPending}
              onClick={() =>
                checkout.mutate({
                  planId: plan.id as SubscriptionTierEnum,
                  billingPeriod: "monthly",
                  successUrl: window.location.origin + "/dashboard?checkout=success",
                  cancelUrl: window.location.origin + "/billing?checkout=cancel",
                })
              }
            >
              {plan.id === "FREE" ? "Current plan" : checkout.isPending ? "Redirecting…" : `Choose ${plan.name}`}
            </button>
            {checkout.error && <div className="text-rose-400 text-xs mt-2">{unwrapError(checkout.error)}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
