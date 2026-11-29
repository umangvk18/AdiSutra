// Shared types safe to import from both server and client code.
// (lib/google/* is guarded with "server-only" and cannot be imported from
// client components, so data shapes used by the UI live here instead.)

export type SareeStatus = "In Stock" | "Sold";

export type Saree = {
  saree_code: string;
  photo_url: string;
  region: string;
  vendor: string;
  material: string;
  design_type: string;
  color: string;
  cost_price: number;
  selling_price: number;
  date_received: string;
  status: SareeStatus;
  date_sold: string;
  bill_number: string;
  purchase_id: string;
};

/** A vendor's bill for a batch of sarees (see SHEET.Purchases). */
export type Purchase = {
  purchase_id: string;
  date: string;
  vendor: string;
  region: string;
  vendor_bill_no: string;
  bill_total: number;
  extra_charges: number;
  saree_count: number;
  bill_file_url: string;
  notes: string;
};

/** A purchase plus live progress, computed from the sarees linked to it. */
export type PurchaseSummary = Purchase & {
  sarees_added: number;
  cost_added: number;
};

export type PurchaseDetail = {
  purchase: PurchaseSummary;
  sarees: Saree[];
};

export type AttributesByType = Record<string, string[]>;

export type Customer = {
  customer_id: string;
  first_name: string;
  last_name: string;
  phone: string;
};

export type PaymentStatus = "Paid" | "Partial" | "Credit";
export type BillStatus = "Active" | "Returned" | "Partially Returned";
export type PaymentMethod = "Cash" | "UPI";

export type Bill = {
  bill_number: string;
  customer_id: string;
  date: string;
  subtotal: number;
  discount: number;
  total_amount: number;
  amount_paid: number;
  amount_due: number;
  payment_status: PaymentStatus;
  bill_status: BillStatus;
  payment_method: PaymentMethod;
};

export type BillItem = {
  bill_item_id: string;
  bill_number: string;
  saree_code: string;
  price_at_sale: number;
  item_status: "Sold" | "Returned";
};

export type BillDetailItem = BillItem & {
  material: string;
  design_type: string;
  photo_url: string;
};

export type BillDetail = {
  bill: Bill;
  customer: Customer | null;
  items: BillDetailItem[];
  expenses: Expense[];
};

export type PendingBillSummary = {
  bill_number: string;
  customer_name: string;
  amount_due: number;
  days_pending: number;
};

export type MonthlySales = {
  month: string;
  total: number;
};

export type HomeSummary = {
  todaySales: number;
  monthSales: number;
  totalPendingDues: number;
  monthExpenses: number;
  avgInventoryDays: number;
  monthlySales: MonthlySales[];
  pendingBills: PendingBillSummary[];
};

export type Expense = {
  expense_id: string;
  date: string;
  name: string;
  amount: number;
  notes: string;
  bill_number: string;
};
