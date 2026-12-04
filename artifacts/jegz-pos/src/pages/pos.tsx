import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation } from "wouter";
import {
  useGetServices,
  useGetProducts,
  useGetTechnicians,
  useGetSettings,
  useSavePendingJob,
  useUpdatePendingJob,
  useCompleteTransaction,
  useCreatePreOrder,
  useGetPreOrder,
  useUpdatePreOrder,
  useCreateService,
  useCreateProduct,
  useGetTransactionRaw,
  useGetTransactionItems,
  useCustomerNameSuggestions,
  usePhoneModelSuggestions,
  type JobCompletionResult,
  type PreOrder,
  type PreOrderItem,
  type TransactionItem,
  type TransactionStatus,
} from "@/lib/offline-api";
import { formatCurrency, cn } from "@/lib/utils";
import { printJobSlip, printReceipt, type PrintSource } from "@/lib/printing";
import { legacyTrackingPageUrl, trackingPageUrl } from "@/lib/tracking-config";
import { QRCodeSVG } from "qrcode.react";
import { useShopProfile } from "@/lib/offline-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { JobStatusBadge } from "@/components/status-badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, SearchInput, EmptyState, ConfirmDialog } from "@/components/page";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemCover } from "@/components/item-image";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Minus,
  Plus,
  Trash2,
  ShoppingCart,
  Wrench,
  Package,
  CreditCard,
  Banknote,
  CheckCircle2,
  X,
  Save,
  Clock,
  PackagePlus,
  PenLine,
  Tag,
  Printer,
} from "lucide-react";

type CartItem = {
  id: string | number;
  refId: number;
  name: string;
  price: number;
  quantity: number;
  type: "service" | "product";
  stock?: number;
  cost?: number;
  isPreOrder?: boolean;
  basePrice?: number;
  markupPercentage?: number;
  markupAmount?: number;
  isCustom?: boolean;
  savedToList?: boolean;
  notes?: string;
};

type EditingJob = {
  id: number;
  jobNumber: string;
  status: TransactionStatus;
  amountPaid: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const OPEN_JOB_KEY = "jegz_open_job";
/** Handoff key written by the Pre-Orders page when a arrived order is checked out. */
const CHECKOUT_PREORDER_KEY = "jegz_checkout_preorder";

type CartContentsProps = {
  cart: CartItem[];
  totalItems: number;
  subtotal: number;
  hasPreOrder: boolean;
  applyPreOrderMarkup: boolean;
  preOrderMarkup: number;
  onUpdateQuantity: (
    id: string | number,
    type: "service" | "product",
    change: number,
    isPreOrder: boolean,
  ) => void;
  onRemove: (
    id: string | number,
    type: "service" | "product",
    isPreOrder: boolean,
  ) => void;
  onCheckout: () => void;
  onPreOrder: () => void;
};

/**
 * Shared cart body so the desktop side card and the mobile bottom sheet render
 * the exact same line items and totals.
 */
function CartContents({
  cart,
  totalItems,
  subtotal,
  hasPreOrder,
  applyPreOrderMarkup,
  preOrderMarkup,
  onUpdateQuantity,
  onRemove,
  onCheckout,
  onPreOrder,
}: CartContentsProps) {
  if (cart.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Your cart is empty"
        description="Tap a service or product to add it."
        className="min-h-[220px] gap-2 text-sm text-muted-foreground"
      />
    );
  }

  return (
    <>
      <div className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/60">
        {cart.map((item) => (
          <div
            key={`${item.type}-${item.id}-${item.isPreOrder ? "po" : "std"}`}
            className="p-3"
          >
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  {item.isPreOrder && <Badge variant="info">PRE-ORDER</Badge>}
                  {item.isCustom && !item.savedToList && (
                    <Badge variant="secondary">CUSTOM</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.type === "service" ? "Service" : "Product"} ·{" "}
                  {formatCurrency(item.price)}
                </p>
                {item.isPreOrder && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Base {formatCurrency(item.basePrice ?? item.price)}
                    {Number(item.markupPercentage || 0) > 0 ? (
                      <>
                        {" "}
                        · +{item.markupPercentage}% markup (
                        <span className="font-medium text-primary">
                          +{formatCurrency(item.markupAmount ?? 0)}
                        </span>
                        )
                      </>
                    ) : (
                      <> · no markup</>
                    )}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive sm:h-7 sm:w-7"
                aria-label={`Remove ${item.name}`}
                onClick={() =>
                  onRemove(item.id, item.type, Boolean(item.isPreOrder))
                }
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 sm:h-7 sm:w-7"
                  aria-label="Decrease quantity"
                  onClick={() =>
                    onUpdateQuantity(
                      item.id,
                      item.type,
                      -1,
                      Boolean(item.isPreOrder),
                    )
                  }
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-8 text-center text-sm font-medium tabular-nums">
                  {item.quantity}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 sm:h-7 sm:w-7"
                  aria-label="Increase quantity"
                  onClick={() =>
                    onUpdateQuantity(
                      item.id,
                      item.type,
                      1,
                      Boolean(item.isPreOrder),
                    )
                  }
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-sm font-semibold tabular-nums">
                {formatCurrency(item.price * item.quantity)}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="shrink-0 space-y-3">
        <Separator />

        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Items ({totalItems})</span>
            <span className="tabular-nums">{formatCurrency(subtotal)}</span>
          </div>
          {hasPreOrder && (
            <div className="rounded-md border border-info/20 bg-info/10 px-3 py-2 text-xs text-info">
              Includes pre-order items — stock is unaffected until the order is
              fulfilled.
              {applyPreOrderMarkup && preOrderMarkup > 0
                ? ` ${preOrderMarkup}% markup is applied automatically.`
                : " No markup is applied."}
            </div>
          )}
          <div className="flex items-center justify-between text-xl font-semibold">
            <span>Total</span>
            <span className="tabular-nums text-primary">
              {formatCurrency(subtotal)}
            </span>
          </div>
        </div>

        <Button
          type="button"
          className="h-12 w-full sm:h-11"
          size="lg"
          onClick={onCheckout}
        >
          <CreditCard className="mr-2 h-4 w-4" /> Proceed to Checkout
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full gap-2 sm:h-10"
          onClick={onPreOrder}
        >
          <Tag className="h-4 w-4" /> Record as Pre-order
        </Button>
      </div>
    </>
  );
}

export default function PosPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const shopProfile = useShopProfile();

  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeTab, setActiveTab] = useState<"services" | "products">("services");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [preOrderDialogOpen, setPreOrderDialogOpen] = useState(false);
  const [preOrderDeposit, setPreOrderDeposit] = useState("");
  const [preOrderExpectedDate, setPreOrderExpectedDate] = useState("");
  const [preOrderNotes, setPreOrderNotes] = useState("");
  const [applyPreOrderMarkup, setApplyPreOrderMarkup] = useState(true);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [phoneBrand, setPhoneBrand] = useState("");
  const [phoneModel, setPhoneModel] = useState("");
  const [devicePasscode, setDevicePasscode] = useState("");
  const [technician, setTechnician] = useState("");
  const [notes, setNotes] = useState("");
  const [customerComplaint, setCustomerComplaint] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [technicianNotes, setTechnicianNotes] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"cash" | "gcash">("cash");
  const [deposit, setDeposit] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<JobCompletionResult | null>(null);
  const receiptTrackUrl = receipt
    ? trackingPageUrl(receipt.trackingToken) || legacyTrackingPageUrl(receipt.id)
    : "";
  const [pendingSlip, setPendingSlip] = useState<PrintSource | null>(null);
  const [editingJob, setEditingJob] = useState<EditingJob | null>(null);
  const [openingJob, setOpeningJob] = useState(false);
  const [fulfillingPreOrder, setFulfillingPreOrder] = useState<{
    id: number;
    preOrderNumber: string;
  } | null>(null);
  const [pendingPreOrderReplace, setPendingPreOrderReplace] = useState<PreOrder | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const preOrderHandoffConsumed = useRef(false);

  // Custom item dialogs
  const [customServiceOpen, setCustomServiceOpen] = useState(false);
  const [serviceForm, setServiceForm] = useState({ name: "", price: "0", notes: "", saveToList: false });
  const [customProductOpen, setCustomProductOpen] = useState(false);
  const [productForm, setProductForm] = useState({ name: "", cost: "0", price: "0", quantity: "1", saveToList: false });

  const savePendingJob = useSavePendingJob();
  const updatePendingJob = useUpdatePendingJob();
  const completeTransaction = useCompleteTransaction();
  const createPreOrder = useCreatePreOrder();
  const updatePreOrder = useUpdatePreOrder();
  const createService = useCreateService();
  const createProduct = useCreateProduct();

  const { data: settings } = useGetSettings();
  const preOrderMarkup = useMemo(() => {
    const value = Number(settings?.preOrderMarkup);
    return Number.isFinite(value) && value >= 0 ? value : 20;
  }, [settings]);

  const { data: rawServices, isLoading: servicesLoading } = useGetServices();
  const { data: rawProducts, isLoading: productsLoading } = useGetProducts();
  const { data: rawTechnicians } = useGetTechnicians();
  const { data: customerNameOptions = [] } = useCustomerNameSuggestions();
  const { data: phoneModelOptions = [] } = usePhoneModelSuggestions();

  // Only active services are selectable for new sales; inactive ones remain in
  // historical transactions unchanged.
  const services = Array.isArray(rawServices)
    ? rawServices.filter((s) => s.active !== false)
    : [];
  const products = Array.isArray(rawProducts) ? rawProducts : [];
  const technicians = Array.isArray(rawTechnicians) ? rawTechnicians : [];

  /*
   * OPEN A PENDING JOB (from Transactions: "Open in POS")
   * The transactions page stores the id in sessionStorage right before navigating.
   */
  const openedJobId = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(OPEN_JOB_KEY);
      return raw ? Number(raw) : undefined;
    } catch {
      return undefined;
    }
  }, []);

  const { data: openedTransaction } = useGetTransactionRaw(openedJobId);
  const { data: openedItems } = useGetTransactionItems(openedJobId);

  /*
   * CHECKOUT A PRE-ORDER (from Pre-Orders: "Checkout")
   * The pre-order id is stored in sessionStorage right before navigating here.
   */
  const checkoutPreOrderId = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(CHECKOUT_PREORDER_KEY);
      return raw ? Number(raw) : undefined;
    } catch {
      return undefined;
    }
  }, []);
  const { data: checkoutPreOrder } = useGetPreOrder(checkoutPreOrderId);

  useEffect(() => {
    if (!openedJobId || !openedTransaction || !openedItems) return;
    const tx = openedTransaction;
    if (cart.length > 0) return; // never overwrite an active sale

    setEditingJob({
      id: tx.id,
      jobNumber: tx.jobNumber || "",
      status: (tx.status || "pending") as TransactionStatus,
      amountPaid: tx.amountPaid || 0,
    });
    setCustomerName(tx.customerName || tx.customer || "");
    setCustomerPhone(tx.customerPhone || "");
    setPhoneBrand(tx.phoneBrand || "");
    setDevicePasscode((tx as any).devicePasscode || "");
    setPhoneModel(tx.phoneModel || "");
    setTechnician(tx.technicianId ? String(tx.technicianId) : "");
    setNotes(tx.notes || "");
    setCustomerComplaint(tx.customerComplaint || "");
    setDiagnosis(tx.diagnosis || "");
    setTechnicianNotes(tx.technicianNotes || "");
    setPaymentMethod((tx.paymentMethod as "cash" | "gcash") || "cash");
    setDeposit(String(tx.amountPaid || 0));

    const restored: CartItem[] = openedItems
      .sort((a, b) => (a.id || 0) - (b.id || 0))
      .map((item) => ({
        id: item.refId || item.name,
        refId: item.refId || 0,
        name: item.name,
        price: item.price || 0,
        quantity: item.quantity || 1,
        type: item.type === "service" ? "service" : "product",
        cost: item.cost,
        isPreOrder: item.isPreOrder,
        basePrice: item.basePrice,
        markupPercentage: item.markupPercentage,
        markupAmount: item.markupAmount,
        isCustom: item.isCustom,
        savedToList: item.savedToList,
        notes: item.notes,
      }));
    setCart(restored);
    setOpeningJob(true);
    try {
      sessionStorage.removeItem(OPEN_JOB_KEY);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedJobId, openedTransaction, openedItems]);

  /*
   * SEARCH
   */
  const filteredServices = useMemo(() => {
    const term = search.toLowerCase().trim();
    if (!term) return services;
    return services.filter((s) => String(s.name ?? "").toLowerCase().includes(term));
  }, [services, search]);

  const filteredProducts = useMemo(() => {
    const term = search.toLowerCase().trim();
    if (!term) return products;
    return products.filter((p) => String(p.name ?? "").toLowerCase().includes(term));
  }, [products, search]);

  const availableOf = (product: any) => {
    const stock = Number(product?.stock ?? 0);
    const reserved = Number(product?.reservedStock ?? 0);
    return Math.max(0, stock - reserved);
  };

  /*
   * LOAD AN ARRIVED PRE-ORDER INTO CHECKOUT
   * Items keep their agreed (markup-inclusive) price but become normal sale
   * lines (isPreOrder: false) so completing the sale deducts stock.
   */
  useEffect(() => {
    if (preOrderHandoffConsumed.current) return;
    if (!checkoutPreOrderId || !checkoutPreOrder) return;
    // Wait for the catalog so stock checks and cost values use real records.
    if (servicesLoading || productsLoading) return;

    const finishHandoff = () => {
      try {
        sessionStorage.removeItem(CHECKOUT_PREORDER_KEY);
      } catch {
        /* ignore */
      }
      preOrderHandoffConsumed.current = true;
    };

    if (checkoutPreOrder.status !== "ready_for_pickup" || checkoutPreOrder.transactionId) {
      toast({
        title: "Pre-order cannot be checked out",
        description: checkoutPreOrder.transactionId
          ? "This pre-order already has a linked sale."
          : "Only arrived pre-orders can be checked out.",
        variant: "destructive",
      });
      finishHandoff();
      return;
    }

    const applyPreOrderToCart = (preOrder: PreOrder) => {
      const insufficient = (preOrder.items || []).find((item) => {
        if (item.type !== "product" || !item.refId) return false;
        const catalog = products.find((p) => Number(p.id) === Number(item.refId));
        return catalog ? availableOf(catalog) < Number(item.quantity || 1) : false;
      });
      if (insufficient) {
        toast({
          title: "Not enough stock",
          description: `"${insufficient.name}" does not have enough available stock to fulfill this pre-order.`,
          variant: "destructive",
        });
        return;
      }

      const restored: CartItem[] = (preOrder.items || []).map((item, index) => {
        const catalogProduct = products.find((p) => Number(p.id) === Number(item.refId));
        const catalogService = services.find((s) => Number(s.id) === Number(item.refId));
        return {
          id: item.refId || `${item.type}-${index}`,
          refId: Number(item.refId || 0),
          name: item.name,
          price: Number(item.price || 0),
          quantity: Number(item.quantity || 1),
          type: item.type === "service" ? "service" : "product",
          stock: item.type === "product" && catalogProduct ? availableOf(catalogProduct) : undefined,
          cost:
            item.type === "service"
              ? Number(catalogService?.cost ?? 0)
              : Number(catalogProduct?.cost ?? 0) || undefined,
          isPreOrder: false,
          basePrice: item.basePrice,
          markupPercentage: item.markupPercentage,
          markupAmount: item.markupAmount,
          isCustom: item.isCustom,
          notes: item.notes,
        };
      });

      setCart(restored);
      setCustomerName(preOrder.customerName || "");
      setCustomerPhone(preOrder.customerPhone || "");
      setDeposit(String(preOrder.deposit || 0));
      setPaymentMethod(preOrder.paymentMethod || "cash");
      setNotes(
        `Fulfilled ${preOrder.preOrderNumber || "pre-order"}${
          preOrder.notes ? ` — ${preOrder.notes}` : ""
        }`,
      );
      setFulfillingPreOrder({
        id: preOrder.id,
        preOrderNumber: preOrder.preOrderNumber || `PO-#${preOrder.id}`,
      });
      setCheckoutOpen(true);
      toast({
        title: "Pre-order loaded",
        description: "Review the items and enter the phone model to complete the sale.",
      });
    };

    if (cart.length > 0) {
      setPendingPreOrderReplace(checkoutPreOrder);
      finishHandoff();
      return;
    }

    applyPreOrderToCart(checkoutPreOrder);
    finishHandoff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutPreOrderId, checkoutPreOrder, products, services]);

  const confirmReplaceCartWithPreOrder = () => {
    if (!pendingPreOrderReplace) return;
    const preOrder = pendingPreOrderReplace;
    setPendingPreOrderReplace(null);

    const insufficient = (preOrder.items || []).find((item) => {
      if (item.type !== "product" || !item.refId) return false;
      const catalog = products.find((p) => Number(p.id) === Number(item.refId));
      return catalog ? availableOf(catalog) < Number(item.quantity || 1) : false;
    });
    if (insufficient) {
      toast({
        title: "Not enough stock",
        description: `"${insufficient.name}" does not have enough available stock to fulfill this pre-order.`,
        variant: "destructive",
      });
      return;
    }

    const restored: CartItem[] = (preOrder.items || []).map((item, index) => {
      const catalogProduct = products.find((p) => Number(p.id) === Number(item.refId));
      const catalogService = services.find((s) => Number(s.id) === Number(item.refId));
      return {
        id: item.refId || `${item.type}-${index}`,
        refId: Number(item.refId || 0),
        name: item.name,
        price: Number(item.price || 0),
        quantity: Number(item.quantity || 1),
        type: item.type === "service" ? "service" : "product",
        stock: item.type === "product" && catalogProduct ? availableOf(catalogProduct) : undefined,
        cost:
          item.type === "service"
            ? Number(catalogService?.cost ?? 0)
            : Number(catalogProduct?.cost ?? 0) || undefined,
        isPreOrder: false,
        basePrice: item.basePrice,
        markupPercentage: item.markupPercentage,
        markupAmount: item.markupAmount,
        isCustom: item.isCustom,
        notes: item.notes,
      };
    });

    setCart(restored);
    setCustomerName(preOrder.customerName || "");
    setCustomerPhone(preOrder.customerPhone || "");
    setDeposit(String(preOrder.deposit || 0));
    setPaymentMethod(preOrder.paymentMethod || "cash");
    setNotes(
      `Fulfilled ${preOrder.preOrderNumber || "pre-order"}${
        preOrder.notes ? ` — ${preOrder.notes}` : ""
      }`,
    );
    setFulfillingPreOrder({
      id: preOrder.id,
      preOrderNumber: preOrder.preOrderNumber || `PO-#${preOrder.id}`,
    });
    setCheckoutOpen(true);
    toast({
      title: "Pre-order loaded",
      description: "Review the items and enter the phone model to complete the sale.",
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (isTyping || checkoutOpen || preOrderDialogOpen || customServiceOpen || customProductOpen) return;
      if (e.key === "/" || e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [checkoutOpen, preOrderDialogOpen, customServiceOpen, customProductOpen]);

  /*
   * CART
   */
  const addToCart = (item: any, type: "service" | "product", asPreOrder = false) => {
    const itemId = item.id ?? item._id ?? item.name;
    const basePrice = Number(item.price ?? item.sellingPrice ?? item.amount ?? 0);
    const availableStock = type === "product" ? availableOf(item) : undefined;
    const preOrderMarkupPct = asPreOrder && applyPreOrderMarkup ? preOrderMarkup : 0;
    const finalPrice = asPreOrder
      ? round2(basePrice + (basePrice * preOrderMarkupPct) / 100)
      : basePrice;

    const existing = cart.find(
      (row) => row.id === itemId && row.type === type && Boolean(row.isPreOrder) === asPreOrder,
    );
    if (
      existing &&
      type === "product" &&
      !asPreOrder &&
      availableStock !== undefined &&
      existing.quantity >= availableStock
    ) {
      toast({
        title: "Stock limit reached",
        description: `Only ${availableStock} unit${availableStock === 1 ? "" : "s"} available in stock.`,
        variant: "destructive",
      });
      return;
    }

    setCart((currentCart) => {
      const existingIndex = currentCart.findIndex(
        (row) => row.id === itemId && row.type === type && Boolean(row.isPreOrder) === asPreOrder,
      );

      if (existingIndex >= 0) {
        const updated = [...currentCart];
        if (
          type === "product" &&
          !asPreOrder &&
          availableStock !== undefined &&
          updated[existingIndex].quantity >= availableStock
        ) {
          return currentCart;
        }
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + 1,
        };
        return updated;
      }

      const row: CartItem = {
        id: itemId,
        refId: type === "product" ? Number(item.id ?? item._id ?? 0) : Number(item.id ?? item._id ?? 0),
        name: item.name ?? item.serviceName ?? item.productName ?? "Unnamed Item",
        price: finalPrice,
        quantity: 1,
        type,
        stock: availableStock,
        // Services always carry a numeric cost (0 for pure labor) so profit is
        // computed as Price - DirectCost and never falls back to the parts margin.
        cost: type === "service" ? Number(item.cost) || 0 : Number(item.cost) > 0 ? Number(item.cost) : undefined,
        isPreOrder: asPreOrder,
        basePrice: asPreOrder ? basePrice : undefined,
        markupPercentage: asPreOrder ? preOrderMarkupPct : undefined,
        markupAmount: asPreOrder ? round2((basePrice * preOrderMarkupPct) / 100) : undefined,
      };
      return [...currentCart, row];
    });
  };

  const updateQuantity = (id: string | number, type: "service" | "product", change: number, isPreOrder: boolean) => {
    setCart((currentCart) =>
      currentCart
        .map((item) => {
          if (item.id !== id || item.type !== type || Boolean(item.isPreOrder) !== isPreOrder) return item;
          const newQuantity = item.quantity + change;
          if (newQuantity < 1) return null;
          if (item.type === "product" && !isPreOrder && item.stock !== undefined && newQuantity > item.stock) return item;
          return { ...item, quantity: newQuantity };
        })
        .filter((item): item is CartItem => item !== null),
    );
  };

  const removeFromCart = (id: string | number, type: "service" | "product", isPreOrder: boolean) => {
    setCart((currentCart) =>
      currentCart.filter(
        (item) => !(item.id === id && item.type === type && Boolean(item.isPreOrder) === isPreOrder),
      ),
    );
  };

  /**
   * Toggle the pre-order markup for the current order. Recomputes every
   * pre-order row from its stored base price so switching back and forth stays
   * lossless.
   */
  const setPreOrderMarkupEnabled = (enabled: boolean) => {
    setApplyPreOrderMarkup(enabled);
    setCart((currentCart) =>
      currentCart.map((item) => {
        if (!item.isPreOrder) return item;
        const basePrice = item.basePrice ?? item.price;
        const markupPercentage = enabled ? preOrderMarkup : 0;
        const markupAmount = round2((basePrice * markupPercentage) / 100);
        return {
          ...item,
          basePrice,
          markupPercentage,
          markupAmount,
          price: round2(basePrice + markupAmount),
        };
      }),
    );
  };

  const clearCart = () => {
    setCart([]);
    setApplyPreOrderMarkup(true);
    setCustomerName("");
    setCustomerPhone("");
    setPhoneBrand("");
    setDevicePasscode("");
    setPhoneModel("");
    setTechnician("");
    setNotes("");
    setCustomerComplaint("");
    setDiagnosis("");
    setTechnicianNotes("");
    setDeposit("");
    setCashReceived("");
    setPaymentMethod("cash");
    setEditingJob(null);
    setOpeningJob(false);
    setFulfillingPreOrder(null);
    setReceipt(null);
    setPendingSlip(null);
  };

  /*
   * TOTALS
   */
  const subtotal = cart.reduce((total, item) => total + Number(item.price || 0) * item.quantity, 0);
  const totalItems = cart.reduce((total, item) => total + item.quantity, 0);
  const totalDeposit = round2(Number(deposit) || 0);
  const hasPreOrder = cart.some((item) => item.isPreOrder);
  const alreadyPaid = editingJob?.amountPaid || 0;
  const remainingDue = Math.max(0, round2(subtotal - alreadyPaid));
  const depositInputValue = totalDeposit > 0 || editingJob ? totalDeposit : round2(Number(deposit) || 0);

  /*
   * CUSTOM ITEMS
   */
  const addCustomService = async () => {
    const name = serviceForm.name.trim();
    const price = round2(Number(serviceForm.price) || 0);
    if (!name || price <= 0) {
      toast({ title: "Enter a service name and price", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      let refId = 0;
      if (serviceForm.saveToList) {
        refId = await createService.mutateAsync({
          data: { name, price, cost: 0, type: "custom" },
        });
      }
      setCart((current) => [
        ...current,
        {
          id: `custom-service-${Date.now()}`,
          refId,
          name,
          price,
          quantity: 1,
          type: "service",
          isCustom: true,
          savedToList: serviceForm.saveToList,
          notes: serviceForm.notes.trim() || undefined,
        },
      ]);
      setServiceForm({ name: "", price: "0", notes: "", saveToList: false });
      setCustomServiceOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const addCustomProduct = async (asPreOrder = false) => {
    const name = productForm.name.trim();
    const price = round2(Number(productForm.price) || 0);
    const cost = round2(Number(productForm.cost) || 0);
    if (!name || price <= 0) {
      toast({ title: "Enter a product name and selling price", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      let refId = 0;
      if (productForm.saveToList) {
        refId = await createProduct.mutateAsync({
          data: {
            name,
            price,
            cost,
            stock: Math.max(1, Number(productForm.quantity) || 1),
          },
        });
      }
      const qty = Math.max(1, Number(productForm.quantity) || 1);
      const preOrderMarkupPct = asPreOrder && applyPreOrderMarkup ? preOrderMarkup : 0;
      const finalPrice = asPreOrder ? round2(price + (price * preOrderMarkupPct) / 100) : price;
      setCart((current) => [
        ...current,
        {
          id: `custom-product-${Date.now()}`,
          refId,
          name,
          price: finalPrice,
          quantity: qty,
          type: "product",
          cost,
          isCustom: true,
          savedToList: productForm.saveToList,
          isPreOrder: asPreOrder,
          basePrice: asPreOrder ? price : undefined,
          markupPercentage: asPreOrder ? preOrderMarkupPct : undefined,
          markupAmount: asPreOrder ? round2((price * preOrderMarkupPct) / 100) : undefined,
        },
      ]);
      setProductForm({ name: "", cost: "0", price: "0", quantity: "1", saveToList: false });
      setCustomProductOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  /*
   * JOB INPUT BUILDING
   */
  const buildJobInput = () => ({
    customerName: customerName.trim() || "Walk-in",
    customerPhone: customerPhone.trim() || undefined,
    phoneBrand: phoneBrand.trim() || undefined,
    phoneModel: phoneModel.trim() || undefined,
    devicePasscode: devicePasscode.trim() || undefined,
    technicianId: technician ? Number(technician) : undefined,
    technicianName: technician ? technicians.find((t) => String(t.id) === technician)?.name : undefined,
    notes: notes.trim() || undefined,
    customerComplaint: customerComplaint.trim() || undefined,
    diagnosis: diagnosis.trim() || undefined,
    technicianNotes: technicianNotes.trim() || undefined,
    paymentMethod,
    items: cart.map((item) => ({
      type: item.type,
      refId: item.refId,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      subtotal: round2(item.price * item.quantity),
      cost: item.cost,
      isPreOrder: item.isPreOrder,
      basePrice: item.basePrice,
      markupPercentage: item.markupPercentage,
      markupAmount: item.markupAmount,
      isCustom: item.isCustom,
      savedToList: item.savedToList,
      notes: item.notes,
    })),
    total: subtotal,
  });

  /*
   * PRE-ORDER (record only — no sale, no stock movement)
   */
  const buildPreOrderItems = (): PreOrderItem[] =>
    cart.map((item) => {
      const basePrice = item.basePrice ?? item.price;
      const markupPercentage = applyPreOrderMarkup
        ? (item.markupPercentage ?? preOrderMarkup)
        : 0;
      const markupAmount = applyPreOrderMarkup
        ? (item.markupAmount ?? round2((basePrice * markupPercentage) / 100))
        : 0;
      const price = round2(basePrice + markupAmount);
      return {
        type: item.type,
        refId: item.refId,
        name: item.name,
        quantity: item.quantity,
        basePrice,
        markupPercentage,
        markupAmount,
        price,
        subtotal: round2(price * item.quantity),
        isCustom: item.isCustom,
        notes: item.notes,
      };
    });

  const preOrderItems = buildPreOrderItems();
  const preOrderTotal = round2(preOrderItems.reduce((sum, item) => sum + item.subtotal, 0));
  const preOrderDepositValue = round2(Number(preOrderDeposit) || 0);
  const preOrderBalance = round2(Math.max(0, preOrderTotal - preOrderDepositValue));

  const handleRecordPreOrder = async () => {
    if (cart.length === 0) return;
    setIsSubmitting(true);
    try {
      const items = buildPreOrderItems();
      const total = round2(items.reduce((sum, item) => sum + item.subtotal, 0));
      const deposit = round2(Number(preOrderDeposit) || 0);
      const result = await createPreOrder.mutateAsync({
        customerName: customerName.trim() || "Walk-in",
        customerPhone: customerPhone.trim() || undefined,
        items,
        total,
        deposit,
        balance: round2(Math.max(0, total - deposit)),
        paymentMethod,
        expectedDate: preOrderExpectedDate || undefined,
        status: "pre_ordered",
        notes: preOrderNotes.trim() || undefined,
      });
      toast({
        title: "Pre-order recorded",
        description: `${result.preOrderNumber || "Pre-order"} saved. No sale or stock movement was created.`,
      });
      setPreOrderDialogOpen(false);
      setPreOrderDeposit("");
      setPreOrderExpectedDate("");
      setPreOrderNotes("");
      clearCart();
    } catch (error) {
      toast({
        title: "Could not record pre-order",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  /*
   * SAVE AS PENDING / SAVE CHANGES
   */
  const buildSlipSource = (job: { id: number; jobNumber: string; trackingToken?: string }): PrintSource => ({
    id: job.id,
    jobNumber: job.jobNumber,
    trackingToken: (job as { trackingToken?: string }).trackingToken,
    status: editingJob?.status || "pending",
    customerName: customerName.trim() || "Walk-in",
    customerPhone: customerPhone.trim() || undefined,
    phoneBrand: phoneBrand.trim() || undefined,
    phoneModel: phoneModel.trim() || undefined,
    devicePasscode: devicePasscode.trim() || undefined,
    technicianName: technician ? technicians.find((t) => String(t.id) === technician)?.name : undefined,
    createdAt: new Date().toISOString(),
    items: cart.map((item) => ({
      type: item.type,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      isPreOrder: item.isPreOrder,
      isCustom: item.isCustom,
    })),
    total: subtotal,
    amountPaid: editingJob ? Math.max(alreadyPaid, totalDeposit) : totalDeposit,
    remainingBalance: Math.max(0, round2(subtotal - (editingJob ? Math.max(alreadyPaid, totalDeposit) : totalDeposit))),
    paymentMethod,
    hasPreOrder,
  });

  const handleSavePending = async () => {
    if (cart.length === 0) return;
    if (!phoneModel.trim()) {
      toast({
        title: "Phone model is required",
        description: "Enter the customer's phone model first.",
        variant: "destructive",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const input = {
        ...buildJobInput(),
        amountPaid: editingJob ? undefined : totalDeposit,
      };
      let result: { id: number; jobNumber: string; trackingToken?: string };
      if (editingJob) {
        result = await updatePendingJob.mutateAsync({
          id: editingJob.id,
          data: input,
          status: editingJob.status,
          additionalDeposit: Math.max(0, totalDeposit - alreadyPaid),
          additionalDepositMethod: paymentMethod,
        });
        toast({
          title: "Pending job updated",
          description: `${result.jobNumber} was saved with your changes.`,
        });
      } else {
        result = await savePendingJob.mutateAsync(input);
        toast({
          title: "Saved as pending job",
          description: `${result.jobNumber} was created. You can finish it later in Transactions.`,
        });
      }
      setPendingSlip(buildSlipSource(result));
      setCheckoutOpen(false);
      setEditingJob(null);
      setOpeningJob(false);
    } catch (error) {
      toast({
        title: "Could not save pending job",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  /*
   * COMPLETE SALE
   */
  const handleComplete = async () => {
    if (cart.length === 0) return;
    if (!phoneModel.trim()) {
      toast({
        title: "Phone model is required",
        description: "Enter the customer's phone model before completing the sale.",
        variant: "destructive",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const input = buildJobInput();
      const proceedablePayment = editingJob ? 0 : totalDeposit;
      const cash = round2(Number(cashReceived));
      const result = await completeTransaction.mutateAsync({
        id: editingJob?.id,
        data: { ...input, amountPaid: proceedablePayment },
        paymentMethod,
        cashReceived:
          paymentMethod === "cash"
            ? cash > 0
              ? cash
              : round2(editingJob ? remainingDue : Math.max(0, subtotal - totalDeposit))
            : undefined,
      });
      if (fulfillingPreOrder) {
        try {
          await updatePreOrder.mutateAsync({
            id: fulfillingPreOrder.id,
            data: {
              status: "completed",
              transactionId: result.id,
              fulfilledAt: new Date().toISOString(),
            },
          });
          toast({
            title: "Pre-order fulfilled",
            description: `${fulfillingPreOrder.preOrderNumber} was linked to ${result.jobNumber}.`,
          });
        } catch (error) {
          toast({
            title: "Sale completed, but pre-order update failed",
            description: "Update the pre-order manually from the Pre-Orders page.",
            variant: "destructive",
          });
        }
      }
      setCheckoutOpen(false);
      setReceipt(result);
      setEditingJob(null);
      setOpeningJob(false);
      setFulfillingPreOrder(null);
    } catch (error) {
      toast({
        title: "Could not complete the sale",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const loading = activeTab === "services" ? servicesLoading : productsLoading;
  const displayItems = activeTab === "services" ? filteredServices : filteredProducts;
  const cartQtyByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      const key = `${item.type}:${String(item.id)}`;
      map.set(key, (map.get(key) || 0) + item.quantity);
    }
    return map;
  }, [cart]);
  const amountDueNow = round2(editingJob ? remainingDue : Math.max(0, subtotal - totalDeposit));
  const cashNumeric = round2(Number(cashReceived) || 0);
  const cashChange = round2(cashNumeric - amountDueNow);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <div className="shrink-0 space-y-4">
      <PageHeader
        title="Point of Sale"
        description={
          fulfillingPreOrder
            ? `Fulfilling ${fulfillingPreOrder.preOrderNumber}. The balance is due now.`
            : editingJob
              ? "Update the pending job or complete it when ready."
              : "Add services and products to the transaction."
        }
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setCustomServiceOpen(true)} className="gap-2">
              <PenLine className="h-4 w-4" /> Custom Service
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setCustomProductOpen(true)} className="gap-2">
              <PackagePlus className="h-4 w-4" /> Custom Product
            </Button>
          </>
        }
      />

      {editingJob && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3">
          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4 text-primary" />
            <div>
              <p className="text-sm font-medium">
                Editing pending job <span className="font-mono text-primary">{editingJob.jobNumber}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Changes you save here update the existing job — no duplicate is created.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <JobStatusBadge status={editingJob.status} />
            <Button variant="outline" size="sm" onClick={clearCart}>
              Cancel edit
            </Button>
          </div>
        </div>
      )}

      {fulfillingPreOrder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/25 bg-info/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <CreditCard className="h-4 w-4 text-info" />
            <div>
              <p className="text-sm font-medium">
                Fulfilling pre-order <span className="font-mono text-info">{fulfillingPreOrder.preOrderNumber}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Items are sale lines now (stock will be deducted). Enter the phone model to complete.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={clearCart}>
            Cancel fulfillment
          </Button>
        </div>
      )}
      </div>

      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_420px] xl:overflow-hidden">
        {/* LEFT SIDE */}
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
            <SearchInput
              ref={searchInputRef}
              value={search}
              onValueChange={setSearch}
              placeholder={`Search ${activeTab}...`}
              containerClassName="flex-1"
            />
            <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "services" | "products")}>
              <TabsList className="w-full sm:w-auto">
                <TabsTrigger value="services" className="flex-1 gap-1.5 sm:flex-none">
                  <Wrench className="h-3.5 w-3.5" /> Services
                </TabsTrigger>
                <TabsTrigger value="products" className="flex-1 gap-1.5 sm:flex-none">
                  <Package className="h-3.5 w-3.5" /> Products
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {openingJob && displayItems.length === 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-3">
                  <Skeleton className="aspect-square w-full rounded-lg bg-muted/80" />
                  <Skeleton className="h-4 w-3/4 bg-muted/80" />
                  <Skeleton className="h-5 w-1/3 bg-muted/80" />
                  <Skeleton className="h-8 w-full bg-muted/80" />
                </div>
              ))}
            </div>
          ) : loading && displayItems.length === 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-3">
                  <Skeleton className="aspect-square w-full rounded-lg bg-muted/80" />
                  <Skeleton className="h-4 w-3/4 bg-muted/80" />
                  <Skeleton className="h-5 w-1/3 bg-muted/80" />
                  <Skeleton className="h-8 w-full bg-muted/80" />
                </div>
              ))}
            </div>
          ) : displayItems.length === 0 ? (
            <EmptyState
              icon={activeTab === "services" ? Wrench : Package}
              title={search ? `No ${activeTab} match "${search}"` : `No ${activeTab} yet`}
              description={
                search
                  ? "Try another keyword or clear your search."
                  : `Add ${activeTab} in the catalog or create a custom one for this sale.`
              }
              action={
                search ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setSearch("")}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="min-h-[240px] flex-1 pr-1 xl:min-h-0 xl:overflow-y-auto">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {displayItems.map((item: any) => {
                const itemId = item.id ?? item._id ?? item.name;
                const name = item.name ?? item.serviceName ?? item.productName ?? "Unnamed Item";
                const price = Number(item.price ?? item.sellingPrice ?? item.amount ?? 0);
                const isProduct = activeTab === "products";
                const avails = isProduct ? availableOf(item) : undefined;
                const outOfStock = isProduct && typeof avails === "number" && avails <= 0;
                const inCartQty = cartQtyByKey.get(`${isProduct ? "product" : "service"}:${String(itemId)}`) || 0;

                return (
                  <div
                    key={itemId}
                    className={cn(
                      "flex flex-col rounded-xl border border-border bg-card p-2.5 transition-colors hover:border-primary/40 sm:p-3",
                      inCartQty > 0 && "border-primary/50",
                      outOfStock && "opacity-60",
                    )}
                  >
                    <div className="relative mb-2 sm:mb-3">
                      <ItemCover
                        src={item.image}
                        kind={isProduct ? "product" : "service"}
                        alt={name}
                      />
                      {inCartQty > 0 && (
                        <span className="absolute right-1 top-1 rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-primary-foreground sm:right-2 sm:top-2 sm:text-xs">
                          {inCartQty} in cart
                        </span>
                      )}
                    </div>
                    <div className="flex items-start justify-between gap-1.5">
                      <p className="line-clamp-2 min-w-0 text-sm font-medium leading-snug">{name}</p>
                      {isProduct && avails !== undefined && (
                        <span
                          className={cn(
                            "shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:text-xs",
                            outOfStock
                              ? "bg-destructive/10 text-destructive"
                              : avails <= 2
                                ? "bg-warning/10 text-warning"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {outOfStock ? "Out" : `${avails} left`}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-base font-semibold tabular-nums text-foreground sm:mt-2 sm:text-lg">
                      {formatCurrency(price)}
                    </p>
                    {isProduct && Number(item.reservedStock || 0) > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {item.reservedStock} reserved
                      </p>
                    )}
                    <div className="mt-auto pt-2 sm:pt-3">
                      {isProduct ? (
                        <div className="grid grid-cols-[1fr_auto] gap-1.5 sm:grid-cols-2 sm:gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={outOfStock}
                            onClick={() => addToCart(item, "product", false)}
                            className="gap-1 px-2"
                          >
                            <Plus className="h-3.5 w-3.5" /> {outOfStock ? "Out" : "Add"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => addToCart(item, "product", true)}
                            className="w-9 gap-1 px-0 sm:w-auto sm:px-3"
                            aria-label={`Add ${name} as pre-order`}
                            title={applyPreOrderMarkup && preOrderMarkup > 0 ? `Pre-order at ${preOrderMarkup}% markup` : "Pre-order at base price"}
                          >
                            <Tag className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Pre-order</span>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full gap-1"
                          onClick={() => addToCart(item, "service", false)}
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            </div>
          )}
        </div>

        {/* CART — desktop side card */}
        <Card className="hidden min-h-0 w-full flex-col overflow-hidden xl:flex xl:w-[420px]">
          <CardHeader className="shrink-0 pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShoppingCart className="h-4 w-4 text-muted-foreground" /> Current Sale
              </CardTitle>
              {cart.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={clearCart} className="text-muted-foreground hover:text-destructive">
                  <Trash2 className="mr-1 h-3.5 w-3.5" /> Clear
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col space-y-4 overflow-hidden">
            <CartContents
              cart={cart}
              totalItems={totalItems}
              subtotal={subtotal}
              hasPreOrder={hasPreOrder}
              applyPreOrderMarkup={applyPreOrderMarkup}
              preOrderMarkup={preOrderMarkup}
              onUpdateQuantity={updateQuantity}
              onRemove={removeFromCart}
              onCheckout={() => setCheckoutOpen(true)}
              onPreOrder={() => setPreOrderDialogOpen(true)}
            />
          </CardContent>
        </Card>
      </div>

      {/* Sticky mobile summary bar */}
      {cart.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm xl:hidden">
          <button
            type="button"
            onClick={() => setCartSheetOpen(true)}
            className="min-w-0 text-left"
          >
            <p className="text-xs text-muted-foreground">
              {totalItems} item{totalItems === 1 ? "" : "s"} in cart
            </p>
            <p className="text-base font-semibold tabular-nums text-primary">
              {formatCurrency(subtotal)}
            </p>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCartSheetOpen(true)}>
              View cart
            </Button>
            <Button type="button" size="sm" onClick={() => setCheckoutOpen(true)}>
              Checkout
            </Button>
          </div>
        </div>
      )}

      {/* Mobile cart sheet */}
      <Sheet open={cartSheetOpen} onOpenChange={setCartSheetOpen}>
        <SheetContent
          side="bottom"
          className="flex max-h-[88dvh] flex-col gap-0 rounded-t-2xl border-border bg-card p-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 pr-12">
            <div className="min-w-0">
              <SheetTitle className="flex items-center gap-2 text-base">
                <ShoppingCart className="h-4 w-4 text-muted-foreground" /> Current Sale
              </SheetTitle>
              <p className="text-xs text-muted-foreground">
                {totalItems} item{totalItems === 1 ? "" : "s"} · {formatCurrency(subtotal)}
              </p>
            </div>
            {cart.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearCart}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col space-y-4 overflow-hidden px-4 pb-4 pt-3">
            <CartContents
              cart={cart}
              totalItems={totalItems}
              subtotal={subtotal}
              hasPreOrder={hasPreOrder}
              applyPreOrderMarkup={applyPreOrderMarkup}
              preOrderMarkup={preOrderMarkup}
              onUpdateQuantity={updateQuantity}
              onRemove={removeFromCart}
              onCheckout={() => {
                setCartSheetOpen(false);
                setCheckoutOpen(true);
              }}
              onPreOrder={() => {
                setCartSheetOpen(false);
                setPreOrderDialogOpen(true);
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* CUSTOM SERVICE DIALOG */}
      <Dialog open={customServiceOpen} onOpenChange={setCustomServiceOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Custom Service</DialogTitle>
            <DialogDescription>Create a one-off service for this sale.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Service name</Label>
              <Input value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} placeholder="e.g. Board-level repair" />
            </div>
            <div className="space-y-2">
              <Label>Price</Label>
              <Input type="number" min={0} value={serviceForm.price} onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Notes (optional)</Label>
              <Textarea rows={2} value={serviceForm.notes} onChange={(e) => setServiceForm({ ...serviceForm, notes: e.target.value })} placeholder="Scope, inclusions, warranty notes..." />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={serviceForm.saveToList} onCheckedChange={(checked) => setServiceForm({ ...serviceForm, saveToList: checked === true })} />
              Save to Service List for future use
            </label>
            <Button className="w-full" onClick={addCustomService} disabled={isSubmitting}>
              {isSubmitting ? "Adding..." : "Add service to sale"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CUSTOM PRODUCT DIALOG */}
      <Dialog open={customProductOpen} onOpenChange={setCustomProductOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Custom Product</DialogTitle>
            <DialogDescription>Create a one-off product for this sale.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Product name</Label>
              <Input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} placeholder="e.g. iPhone 13 frame" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Cost</Label>
                <Input type="number" min={0} value={productForm.cost} onChange={(e) => setProductForm({ ...productForm, cost: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Selling price</Label>
                <Input type="number" min={0} value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Quantity</Label>
              <Input type="number" min={1} value={productForm.quantity} onChange={(e) => setProductForm({ ...productForm, quantity: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={productForm.saveToList} onCheckedChange={(checked) => setProductForm({ ...productForm, saveToList: checked === true })} />
              Save to Inventory (stock will be added)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button className="w-full" onClick={() => addCustomProduct(false)} disabled={isSubmitting}>
                {isSubmitting ? "Adding..." : "Add product to sale"}
              </Button>
              <Button
                className="w-full"
                variant="outline"
                onClick={() => addCustomProduct(true)}
                disabled={isSubmitting}
                title={applyPreOrderMarkup && preOrderMarkup > 0 ? `Pre-order at ${preOrderMarkup}% markup` : "Pre-order at base price"}
              >
                <Tag className="h-4 w-4 mr-1" />
                {isSubmitting ? "Adding..." : applyPreOrderMarkup && preOrderMarkup > 0 ? `Pre-order (${preOrderMarkup}%)` : "Pre-order"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* CHECKOUT DIALOG */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {fulfillingPreOrder
                ? `Checkout ${fulfillingPreOrder.preOrderNumber}`
                : editingJob
                  ? `Complete Job ${editingJob.jobNumber}`
                  : "Complete Transaction"}
            </DialogTitle>
            <DialogDescription>
              {fulfillingPreOrder
                ? "The deposit is applied. Collect the remaining balance and complete the sale."
                : "Customer and payment details for this job."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>
                  Phone Model <span className="text-destructive">*</span>
                </Label>
                <Input value={phoneModel} onChange={(e) => setPhoneModel(e.target.value)} placeholder="e.g. iPhone 13 Pro, Galaxy S21" list="pos-phone-models" autoComplete="off" />
                <datalist id="pos-phone-models">
                  {phoneModelOptions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in customer" list="pos-customer-names" autoComplete="off" />
                <datalist id="pos-customer-names">
                  {customerNameOptions.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Customer Phone <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="e.g. 0917..." />
                <p className="text-xs text-muted-foreground">Used to group repeat customers and for follow-up.</p>
              </div>
              <div className="space-y-2">
                <Label>Device Passcode <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input value={devicePasscode} onChange={(e) => setDevicePasscode(e.target.value)} placeholder="e.g. 123456 / pattern" autoComplete="off" />
                <p className="text-xs text-muted-foreground">Lock-screen code so the tech can test after repair. Internal only.</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Assigned Technician</Label>
              <Select value={technician || undefined} onValueChange={setTechnician}>
                <SelectTrigger>
                  <SelectValue placeholder="No technician assigned" />
                </SelectTrigger>
                <SelectContent>
                  {technicians.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Customer Complaint</Label>
              <Textarea rows={2} value={customerComplaint} onChange={(e) => setCustomerComplaint(e.target.value)} placeholder="What the customer reported (optional)" />
            </div>

            <div className="space-y-2">
              <Label>Payment method</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={paymentMethod === "cash" ? "default" : "outline"} onClick={() => setPaymentMethod("cash")}>
                  <Banknote className="mr-2 h-4 w-4" /> Cash
                </Button>
                <Button type="button" variant={paymentMethod === "gcash" ? "default" : "outline"} onClick={() => setPaymentMethod("gcash")}>
                  <CreditCard className="mr-2 h-4 w-4" /> GCash
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{editingJob ? `Deposit / additional payment (${formatCurrency(alreadyPaid)} already paid)` : "Deposit / amount received now"}</Label>
                <Input
                  type="number"
                  min={0}
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground">
                  {fulfillingPreOrder
                    ? "Deposit already collected for this pre-order — the remaining balance is due now."
                    : hasPreOrder
                      ? "Pre-orders usually ask for a deposit."
                      : "Optional deposit for pending jobs."}
                </p>
              </div>
              {paymentMethod === "cash" && (
                <div className="space-y-2">
                  <Label>Cash received</Label>
                  <Input
                    type="number"
                    min={0}
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={String(amountDueNow)}
                    className="tabular-nums"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: "Exact", val: amountDueNow },
                      { label: "₱100", val: 100 },
                      { label: "₱500", val: 500 },
                      { label: "₱1,000", val: 1000 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCashReceived(String(preset.val))}
                        className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {cashReceived.trim() !== "" && cashNumeric > 0 && (
                    <p
                      className={cn(
                        "text-xs font-medium tabular-nums",
                        cashChange >= 0 ? "text-success" : "text-destructive",
                      )}
                    >
                      {cashChange >= 0
                        ? `Change: ${formatCurrency(cashChange)}`
                        : `Short by: ${formatCurrency(Math.abs(cashChange))}`}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {editingJob
                      ? "Amount tendered now; the deposit you already collected remains recorded."
                      : totalDeposit > 0
                        ? "Amount tendered now for the balance after the deposit."
                        : "Amount tendered at the register."}
                  </p>
                </div>
              )}
            </div>

            <Separator />

            <div className="space-y-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-sm">
              {cart.map((item) => (
                <div key={`${item.type}-${item.id}-${item.isPreOrder ? "po" : "std"}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {item.quantity} × {item.name}
                    {item.isPreOrder ? " (pre-order)" : ""}
                  </span>
                  <span className="shrink-0 font-medium">{formatCurrency(item.price * item.quantity)}</span>
                </div>
              ))}
              <Separator className="my-2" />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span className="text-primary">{formatCurrency(subtotal)}</span>
              </div>
              {editingJob && (
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Already paid (deposits)</span>
                  <span>{formatCurrency(editingJob.amountPaid)}</span>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 space-y-2 border-t border-border bg-card px-4 pb-3 pt-3 sm:-mx-6 sm:-mb-6 sm:px-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {editingJob ? "Balance due" : "Amount due now"}
                </span>
                <span className="font-semibold tabular-nums text-primary">
                  {formatCurrency(amountDueNow)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={isSubmitting || !!fulfillingPreOrder}
                  onClick={handleSavePending}
                >
                  <Save className="mr-2 h-4 w-4" />
                  {editingJob ? "Save changes" : "Save as pending"}
                </Button>
                <Button type="button" size="lg" disabled={isSubmitting} onClick={handleComplete}>
                  {isSubmitting ? "Processing..." : (
                    <>
                      <CheckCircle2 className="mr-2 h-5 w-5" /> Complete Sale
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* PRE-ORDER DIALOG */}
      <Dialog open={preOrderDialogOpen} onOpenChange={setPreOrderDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Pre-order</DialogTitle>
            <DialogDescription>
              Save this order for fulfillment later. No sale, stock deduction, or drawer entry will be created.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in customer" list="pos-customer-names" autoComplete="off" />
              </div>
              <div className="space-y-2">
                <Label>Customer Phone</Label>
                <Input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="e.g. 0917..." />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Expected arrival date</Label>
                <Input type="date" value={preOrderExpectedDate} onChange={(e) => setPreOrderExpectedDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Deposit received (record only)</Label>
                <Input type="number" min={0} value={preOrderDeposit} onChange={(e) => setPreOrderDeposit(e.target.value)} placeholder="0" />
                <p className="text-xs text-muted-foreground">Tracked here only — not added to the drawer.</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Payment method</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={paymentMethod === "cash" ? "default" : "outline"} onClick={() => setPaymentMethod("cash")}>
                  <Banknote className="mr-2 h-4 w-4" /> Cash
                </Button>
                <Button type="button" variant={paymentMethod === "gcash" ? "default" : "outline"} onClick={() => setPaymentMethod("gcash")}>
                  <CreditCard className="mr-2 h-4 w-4" /> GCash
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes (optional)</Label>
              <Textarea rows={2} value={preOrderNotes} onChange={(e) => setPreOrderNotes(e.target.value)} placeholder="Supplier, arrival details, special instructions..." />
            </div>

            {preOrderMarkup > 0 && (
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 p-3">
                <div className="min-w-0">
                  <Label htmlFor="preorder-markup-toggle" className="font-medium">
                    Apply {preOrderMarkup}% markup
                  </Label>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Turn off to charge the base price. This only affects the current pre-order.
                  </p>
                </div>
                <Switch
                  id="preorder-markup-toggle"
                  checked={applyPreOrderMarkup}
                  onCheckedChange={setPreOrderMarkupEnabled}
                />
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Items ({totalItems})</p>
              {preOrderItems.map((item, index) => (
                <div key={`${item.type}-${item.name}-${index}`} className="flex justify-between gap-2">
                  <span className="truncate text-muted-foreground">
                    {item.quantity} × {item.name}
                    {Number(item.markupPercentage || 0) > 0 ? ` (${item.markupPercentage}% markup)` : " (no markup)"}
                  </span>
                  <span className="shrink-0 font-medium">{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
              <Separator className="my-2" />
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-semibold">{formatCurrency(preOrderTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deposit</span>
                <span>{formatCurrency(preOrderDepositValue)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold">
                <span>Balance</span>
                <span className="text-primary">{formatCurrency(preOrderBalance)}</span>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 border-t border-border bg-card px-4 pb-3 pt-3 sm:-mx-6 sm:-mb-6 sm:px-6">
              <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="outline" onClick={() => setPreOrderDialogOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="button" onClick={handleRecordPreOrder} disabled={isSubmitting || cart.length === 0}>
                <Tag className="mr-2 h-4 w-4" />
                {isSubmitting ? "Recording..." : "Record pre-order"}
              </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* RECEIPT DIALOG */}
      <Dialog open={Boolean(receipt)} onOpenChange={(open) => { if (!open) setReceipt(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sale complete</DialogTitle>
            <DialogDescription>Job processed — stock updated.</DialogDescription>
          </DialogHeader>
          {receipt && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {shopProfile.logo && (
                  <img src={shopProfile.logo} alt={shopProfile.name} className="h-9 w-9 shrink-0 rounded-md object-contain" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{shopProfile.name}</p>
                  {(shopProfile.address || shopProfile.contactNumber) && (
                    <p className="truncate text-xs text-muted-foreground">
                      {[shopProfile.address, shopProfile.contactNumber].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {shopProfile.email && (
                    <p className="truncate text-xs text-muted-foreground">{shopProfile.email}</p>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4 text-center">
                <p className="text-xs text-muted-foreground">Job number</p>
                <p className="font-mono text-xl font-semibold text-foreground">{receipt.jobNumber}</p>
                <p className="mt-1 text-sm">
                  {receipt.customerName}
                  {receipt.customerPhone ? ` · ${receipt.customerPhone}` : ""}
                  {receipt.phoneModel ? ` · ${receipt.phoneModel}` : ""}
                </p>
                {receipt.technicianName && (
                  <p className="mt-1 text-xs text-muted-foreground">Technician: {receipt.technicianName}</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(receipt.createdAt).toLocaleString("en-PH")}
                </p>
                <div className="mt-2 flex justify-center gap-2">
                  <JobStatusBadge status={receipt.status} />
                  <Badge variant={receipt.paymentMethod === "gcash" ? "info" : "warning"}>
                    {receipt.paymentMethod.toUpperCase()}
                  </Badge>
                </div>
              </div>

              <div className="space-y-1 text-sm">
                {receipt.items.map((item, index) => (
                  <div key={`${item.id}-${index}`} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.quantity} × {item.name} @ {formatCurrency(item.price || 0)}
                      {item.isPreOrder ? " (pre-order)" : ""}
                    </span>
                    <span className="shrink-0 font-medium">{formatCurrency((item.price || 0) * (item.quantity || 1))}</span>
                  </div>
                ))}
              </div>

              <Separator />
              <div className="space-y-1 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-medium">{formatCurrency(receipt.items.reduce((sum, it) => sum + (it.price || 0) * (it.quantity || 1), 0))}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>{formatCurrency(0)}</span></div>
                <div className="flex justify-between"><span>Total</span><span className="font-medium">{formatCurrency(receipt.total)}</span></div>
                <div className="flex justify-between"><span>Amount paid</span><span className="font-medium">{formatCurrency(receipt.amountPaid)}</span></div>
                {typeof receipt.cashReceived === "number" && (
                  <div className="flex justify-between"><span>Cash received</span><span>{formatCurrency(receipt.cashReceived)}</span></div>
                )}
                {typeof receipt.change === "number" && (
                  <div className="flex justify-between"><span>Change</span><span className="font-medium text-success">{formatCurrency(receipt.change)}</span></div>
                )}
                {receipt.remainingBalance > 0 && (
                  <div className="flex justify-between"><span>Remaining balance</span><span className="font-medium text-warning">{formatCurrency(receipt.remainingBalance)}</span></div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border/70 bg-background/40 px-3 py-4 text-center">
                  <p className="text-sm font-semibold text-foreground">Scan to track your repair status</p>
                  <div className="rounded-lg bg-qr-surface p-2">
                    <QRCodeSVG
                      value={receiptTrackUrl}
                      size={150}
                      level="M"
                      marginSize={2}
                      title="Repair tracking QR code"
                    />
                  </div>
                  <p className="max-w-full break-all text-xs text-muted-foreground">{receiptTrackUrl}</p>
                </div>
                <Button type="button" variant="outline" onClick={() => printReceipt(shopProfile, settings, receipt)}>
                  <Printer className="mr-2 h-4 w-4" /> Print Receipt
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" onClick={() => { setReceipt(null); clearCart(); }}>
                    New sale
                  </Button>
                  <Button onClick={() => { setReceipt(null); setLocation("/"); }}>
                    Done
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* JOB SLIP DIALOG (pending job saved) */}
      <Dialog open={Boolean(pendingSlip)} onOpenChange={(open) => { if (!open) { setPendingSlip(null); clearCart(); setLocation("/transactions"); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Job saved</DialogTitle>
            <DialogDescription>Print a job slip to hand to the customer, or continue.</DialogDescription>
          </DialogHeader>
          {pendingSlip && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/40 p-4 text-center">
                <p className="text-xs text-muted-foreground">Job number</p>
                <p className="font-mono text-xl font-semibold text-foreground">{pendingSlip.jobNumber}</p>
                <p className="mt-1 text-sm">
                  {pendingSlip.customerName}
                  {pendingSlip.customerPhone ? ` · ${pendingSlip.customerPhone}` : ""}
                  {pendingSlip.phoneModel ? ` · ${pendingSlip.phoneModel}` : ""}
                </p>
                {pendingSlip.devicePasscode && (
                  <p className="mt-1 text-sm">
                    Passcode: <span className="font-mono font-medium">{pendingSlip.devicePasscode}</span>
                  </p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">Status: PENDING</p>
              </div>
              <div className="flex flex-col gap-2">
                <Button type="button" onClick={() => printJobSlip(shopProfile, settings, pendingSlip)}>
                  <Printer className="mr-2 h-4 w-4" /> Print Job Slip
                </Button>
                <Button type="button" variant="outline" onClick={() => { setPendingSlip(null); clearCart(); setLocation("/transactions"); }}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingPreOrderReplace)}
        onOpenChange={(open) => { if (!open) setPendingPreOrderReplace(null); }}
        title="Replace current cart?"
        description="Your cart already has items. Loading this pre-order will replace them."
        confirmLabel="Replace cart"
        onConfirm={confirmReplaceCartWithPreOrder}
      />
    </div>
  );
}