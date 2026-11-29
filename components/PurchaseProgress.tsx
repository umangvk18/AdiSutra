import type { PurchaseSummary } from "@/lib/types";

/**
 * "9 of 12 sarees added" plus a money check: the linked sarees' cost prices
 * should add up to the bill total minus its extra charges (GST, transport...).
 */
export function PurchaseProgress({
  purchase,
  compact = false,
}: {
  purchase: PurchaseSummary;
  compact?: boolean;
}) {
  const { sarees_added, saree_count, cost_added, bill_total, extra_charges } = purchase;
  const expectedCost = bill_total - extra_charges;
  const difference = expectedCost - cost_added;
  const countDone = sarees_added >= saree_count;
  const moneyMatches = Math.abs(difference) < 1;
  const allGood = countDone && moneyMatches;
  const pct = saree_count > 0 ? Math.min(100, Math.round((sarees_added / saree_count) * 100)) : 0;

  return (
    <div className={compact ? "mt-3" : ""}>
      <div className="flex items-center justify-between text-xs text-sage-dark/70">
        <span>
          {sarees_added} of {saree_count} sarees added
        </span>
        <span>
          ₹{cost_added} of ₹{expectedCost}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-blush/40">
        <div
          className={`h-full rounded-full ${allGood ? "bg-sage" : "bg-gold"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {allGood ? (
        <p className="mt-1 text-xs font-medium text-sage">✓ Complete -- matches the bill</p>
      ) : countDone && !moneyMatches ? (
        <p className="mt-1 text-xs font-medium text-terracotta">
          All sarees added, but their costs are ₹{Math.abs(difference)}{" "}
          {difference > 0 ? "less" : "more"} than the bill
          {extra_charges > 0 ? " (after extra charges)" : ""}
        </p>
      ) : !compact ? (
        <p className="mt-1 text-xs text-sage-dark/50">
          {saree_count - sarees_added} more to add
        </p>
      ) : null}
    </div>
  );
}
