import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  Banknote,
  Bell,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  FileText,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  PackagePlus,
  PanelRightClose,
  Phone,
  Plus,
  ReceiptText,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Users,
  WalletCards,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { enqueueOfflineOperation, isNetworkFailure, listOfflineOperations, loadLocalSnapshot, removeOfflineOperations, saveLocalSnapshot, type OfflineOperationType } from "@/lib/offline";

type ViewKey = "dashboard" | "products" | "sales" | "inventory" | "expenses" | "services" | "customers";
type ProductCategory = "dish" | "cameras" | "sound";
type ProductRow = { id: number; sku: string; name: string; category: ProductCategory; unitPrice: string | number; costPrice: string | number; stock: number; minStock: number; createdAt?: string | Date; updatedAt?: string | Date };
type CustomerRow = { id: number; name: string; phone?: string | null; address?: string | null; type: "customer" | "supplier" | "both"; notes?: string | null; createdAt?: string | Date; updatedAt?: string | Date };
type SaleRow = { id: number; invoiceNo: string; customerId?: number | null; total: string | number; paymentMethod: "cash" | "instapay" | "card" | "credit"; saleDate?: string | Date };
type MovementRow = { id: number; productId: number; productName?: string | null; type: "in" | "out"; quantity: number; reason: string; balanceAfter: number; movementDate?: string | Date };
type ExpenseRow = { id: number; category: string; amount: string | number; description?: string | null; expenseDate?: string | Date };
type ServiceRow = { id: number; serviceType: "dish" | "cameras" | "sound" | "maintenance"; customerId?: number | null; site: string; status: "scheduled" | "in_progress" | "completed"; cost: string | number; collected: string | number; scheduledDate?: string | Date; notes?: string | null };
type StoreData = { products: ProductRow[]; customers: CustomerRow[]; sales: SaleRow[]; movements: MovementRow[]; expenses: ExpenseRow[]; services: ServiceRow[] };

const categoryLabels: Record<ProductCategory, string> = { dish: "دش", cameras: "كاميرات", sound: "ساوند سيستم" };
const serviceLabels: Record<ServiceRow["serviceType"], string> = { dish: "تركيب دش", cameras: "تركيب كاميرات", sound: "تركيب ساوند", maintenance: "صيانة" };
const statusLabels: Record<ServiceRow["status"], string> = { scheduled: "مجدولة", in_progress: "قيد التنفيذ", completed: "مكتملة" };
const paymentLabels: Record<SaleRow["paymentMethod"], string> = { cash: "كاش", instapay: "إنستا باي", card: "بطاقة", credit: "آجل" };

function applyOfflineOperation(current: StoreData, type: OfflineOperationType, payload: any): StoreData {
  const now = new Date();
  const localId = -Date.now();
  if (type === "addProduct") return { ...current, products: [{ ...payload, id: localId, createdAt: now, updatedAt: now }, ...current.products] };
  if (type === "addCustomer") return { ...current, customers: [{ ...payload, id: localId, createdAt: now, updatedAt: now }, ...current.customers] };
  if (type === "addExpense") return { ...current, expenses: [{ ...payload, id: localId, expenseDate: payload.expenseDate ?? now }, ...current.expenses] };
  if (type === "addService") return { ...current, services: [{ ...payload, id: localId, scheduledDate: payload.scheduledDate ?? now, createdAt: now, updatedAt: now }, ...current.services] };
  if (type === "addMovement") {
    const product = current.products.find(item => item.id === payload.productId);
    const balanceAfter = (product?.stock ?? 0) + (payload.type === "in" ? payload.quantity : -payload.quantity);
    return { ...current, products: current.products.map(item => item.id === payload.productId ? { ...item, stock: balanceAfter } : item), movements: [{ ...payload, id: localId, balanceAfter, movementDate: now }, ...current.movements] };
  }
  const product = current.products.find(item => item.id === payload.items?.[0]?.productId);
  const item = payload.items?.[0];
  const invoiceNo = `OFF-${String(Math.abs(localId)).slice(-8)}`;
  const nextStock = (product?.stock ?? 0) - (item?.quantity ?? 0);
  return { ...current, products: current.products.map(row => row.id === item?.productId ? { ...row, stock: nextStock } : row), sales: [{ ...payload, id: localId, invoiceNo, saleDate: payload.saleDate ?? now }, ...current.sales], movements: item ? [{ id: localId - 1, productId: item.productId, productName: item.productName, type: "out", quantity: item.quantity, reason: `بيع ${invoiceNo}`, balanceAfter: nextStock, movementDate: now }, ...current.movements] : current.movements };
}

const demoProducts: ProductRow[] = [
  { id: 1, sku: "CAM-4MP-01", name: "كاميرا مراقبة 4MP خارجية", category: "cameras", unitPrice: 1850, costPrice: 1420, stock: 6, minStock: 3 },
  { id: 2, sku: "DISH-90-01", name: "طبق دش 90 سم - معدن", category: "dish", unitPrice: 420, costPrice: 310, stock: 18, minStock: 5 },
  { id: 3, sku: "AMP-1200-01", name: "أمبليفاير ساوند 1200 وات", category: "sound", unitPrice: 3250, costPrice: 2610, stock: 2, minStock: 3 },
  { id: 4, sku: "NVR-8CH-01", name: "جهاز تسجيل NVR - 8 قنوات", category: "cameras", unitPrice: 2850, costPrice: 2200, stock: 4, minStock: 2 },
  { id: 5, sku: "LNB-DUAL-01", name: "رأس دش ثنائي LNB", category: "dish", unitPrice: 180, costPrice: 115, stock: 24, minStock: 6 },
];
const demoCustomers: CustomerRow[] = [
  { id: 1, name: "أحمد عبد الرحمن", phone: "01012345678", address: "المنصورة - حي الجامعة", type: "customer" },
  { id: 2, name: "شركة النور للمقاولات", phone: "01198765432", address: "شارع الجيش", type: "both" },
  { id: 3, name: "مخازن البركة", phone: "01255667788", address: "سوق الجملة", type: "supplier" },
  { id: 4, name: "محمود السيد", phone: "01088990011", address: "طلخا", type: "customer" },
];
const demoSales: SaleRow[] = [
  { id: 1, invoiceNo: "INV-00482", customerId: 1, total: 3270, paymentMethod: "cash", saleDate: new Date() },
  { id: 2, invoiceNo: "INV-00481", customerId: 2, total: 5850, paymentMethod: "instapay", saleDate: new Date(Date.now() - 86400000) },
  { id: 3, invoiceNo: "INV-00480", customerId: 4, total: 740, paymentMethod: "credit", saleDate: new Date(Date.now() - 86400000 * 2) },
];
const demoMovements: MovementRow[] = [
  { id: 1, productId: 1, type: "out", quantity: 2, reason: "بيع فاتورة INV-00482", balanceAfter: 6, movementDate: new Date() },
  { id: 2, productId: 2, type: "in", quantity: 12, reason: "توريد من مخازن البركة", balanceAfter: 18, movementDate: new Date(Date.now() - 86400000) },
  { id: 3, productId: 3, type: "out", quantity: 1, reason: "حجز تركيب ساوند", balanceAfter: 2, movementDate: new Date(Date.now() - 86400000 * 2) },
];
const demoExpenses: ExpenseRow[] = [
  { id: 1, category: "نقل وشحن", amount: 450, description: "توصيل بضاعة من القاهرة", expenseDate: new Date() },
  { id: 2, category: "كهرباء", amount: 880, description: "فاتورة الشهر", expenseDate: new Date(Date.now() - 86400000 * 2) },
  { id: 3, category: "مصروفات متنوعة", amount: 220, description: "مستلزمات تركيب", expenseDate: new Date(Date.now() - 86400000 * 3) },
];
const demoServices: ServiceRow[] = [
  { id: 1, serviceType: "cameras", customerId: 2, site: "مقر شركة النور - شارع الجيش", status: "in_progress", cost: 4200, collected: 2000, scheduledDate: new Date() },
  { id: 2, serviceType: "dish", customerId: 1, site: "فيلا أحمد - حي الجامعة", status: "scheduled", cost: 850, collected: 0, scheduledDate: new Date(Date.now() + 86400000) },
  { id: 3, serviceType: "sound", customerId: 4, site: "قاعة أفراح طلخا", status: "completed", cost: 2500, collected: 2500, scheduledDate: new Date(Date.now() - 86400000 * 2) },
];

const navItems: Array<{ key: ViewKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: "dashboard", label: "نظرة عامة", icon: LayoutDashboard },
  { key: "products", label: "المنتجات والمخزون", icon: Package },
  { key: "sales", label: "المبيعات والفواتير", icon: ReceiptText },
  { key: "inventory", label: "حركة المخزون", icon: Boxes },
  { key: "expenses", label: "المصاريف", icon: WalletCards },
  { key: "services", label: "الخدمات الخارجية", icon: Wrench },
  { key: "customers", label: "العملاء والمتعاملين", icon: Users },
];

const money = (value: number | string) => `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(Number(value || 0))} ج.م`;
const dateLabel = (value?: string | Date) => value ? new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short" }).format(new Date(value)) : "—";
const timeLabel = (value?: string | Date) => value ? new Intl.DateTimeFormat("ar-EG", { hour: "numeric", minute: "2-digit" }).format(new Date(value)) : "—";

function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" | "danger" | "info" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card" onMouseDown={event => event.stopPropagation()}>
        <div className="modal-head">
          <div><h2>{title}</h2><p>{subtitle}</p></div>
          <button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>;
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><ClipboardList size={22} /></div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

export default function Home() {
  const [activeView, setActiveView] = useState<ViewKey>("dashboard");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modal, setModal] = useState<"product" | "movement" | "sale" | "expense" | "service" | "customer" | null>(null);
  const [localSnapshot, setLocalSnapshot] = useState<StoreData | undefined>();
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const query = trpc.store.data.useQuery(undefined, { retry: 1 });
  const saveOffline = async (type: OfflineOperationType, payload: unknown, error: unknown) => {
    if (!isNetworkFailure(error)) return;
    await enqueueOfflineOperation(type, payload);
    setLocalSnapshot(current => current ? applyOfflineOperation(current, type, payload) : current);
    setPendingCount(count => count + 1);
    toast.info("تم الحفظ على الجهاز، وسيتم إرساله عند عودة الإنترنت");
    setModal(null);
  };
  const addProduct = trpc.store.addProduct.useMutation({ onSuccess: () => { toast.success("تمت إضافة المنتج بنجاح"); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addProduct", input, error); } });
  const addCustomer = trpc.store.addCustomer.useMutation({ onSuccess: () => { toast.success("تم حفظ بيانات المتعامل"); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addCustomer", input, error); } });
  const addExpense = trpc.store.addExpense.useMutation({ onSuccess: () => { toast.success("تم تسجيل المصروف"); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addExpense", input, error); } });
  const addService = trpc.store.addService.useMutation({ onSuccess: () => { toast.success("تم تسجيل الخدمة الخارجية"); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addService", input, error); } });
  const addMovement = trpc.store.addMovement.useMutation({ onSuccess: () => { toast.success("تم تحديث حركة المخزون"); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addMovement", input, error); } });
  const addSale = trpc.store.addSale.useMutation({ onSuccess: result => { toast.success(`تم تسجيل الفاتورة ${result.invoiceNo}`); query.refetch(); setModal(null); }, onError: (error, input) => { void saveOffline("addSale", input, error); } });
  const syncPending = trpc.store.sync.useMutation();

  const remote = query.data?.data as StoreData | null | undefined;
  const data: StoreData = remote ?? localSnapshot ?? { products: [], customers: [], sales: [], movements: [], expenses: [], services: [] };

  useEffect(() => {
    void loadLocalSnapshot<StoreData>().then(snapshot => { if (snapshot) setLocalSnapshot(snapshot); });
    void listOfflineOperations().then(operations => setPendingCount(operations.length));
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    if (!remote) return;
    setLocalSnapshot(remote);
    void saveLocalSnapshot(remote);
  }, [remote]);

  useEffect(() => {
    if (!isOnline || syncPending.isPending) return;
    void listOfflineOperations().then(operations => {
      if (!operations.length) return;
      syncPending.mutate({ operations }, {
        onSuccess: async result => {
          await removeOfflineOperations(result.results.map(item => item.operationId));
          setPendingCount(Math.max(0, operations.length - result.results.length));
          toast.success("تمت مزامنة العمليات المحفوظة أوفلاين");
          void query.refetch();
        },
      });
    });
  }, [isOnline, pendingCount, query, syncPending]);
  const customerName = (id?: number | null) => data.customers.find(customer => customer.id === id)?.name ?? "عميل مباشر";
  const productName = (id: number) => data.products.find(product => product.id === id)?.name ?? "منتج";
  const totals = useMemo(() => ({
    sales: data.sales.reduce((sum, sale) => sum + Number(sale.total), 0),
    expenses: data.expenses.reduce((sum, expense) => sum + Number(expense.amount), 0),
    receivables: data.services.reduce((sum, service) => sum + Math.max(0, Number(service.cost) - Number(service.collected)), 0),
    lowStock: data.products.filter(product => product.stock <= product.minStock).length,
  }), [data]);
  const title = navItems.find(item => item.key === activeView)?.label ?? "نظرة عامة";

  const openAction = (key: ViewKey = activeView) => {
    const map: Partial<Record<ViewKey, typeof modal>> = { products: "product", inventory: "movement", sales: "sale", expenses: "expense", services: "service", customers: "customer" };
    setModal(map[key] ?? "product");
  };

  const filteredProducts = data.products.filter(item => `${item.name} ${item.sku}`.toLowerCase().includes(search.toLowerCase()));
  const filteredCustomers = data.customers.filter(item => `${item.name} ${item.phone ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const filteredServices = data.services.filter(item => `${serviceLabels[item.serviceType]} ${item.site} ${customerName(item.customerId)}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="app-shell" dir="rtl">
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><span>م</span><i /></div>
          <div><strong>المتولي</strong><small>للإلكترونيات</small></div>
          <button className="sidebar-close" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>
        <div className="store-switch"><div className="store-avatar">م</div><div><b>فرع الإسكندرية</b><span>مفتوح الآن</span></div><ChevronLeft size={16} /></div>
        <nav className="main-nav">
          <p className="nav-label">إدارة المحل</p>
          {navItems.map(item => { const Icon = item.icon; return <button key={item.key} className={`nav-item ${activeView === item.key ? "active" : ""}`} onClick={() => { setActiveView(item.key); setMobileOpen(false); }}><Icon size={18} /><span>{item.label}</span>{item.key === "products" && totals.lowStock > 0 && <em>{totals.lowStock}</em>}</button>; })}
        </nav>
        <div className="sidebar-footer"><div className="help-card"><div className="help-icon"><SlidersHorizontal size={17} /></div><div><b>احتجت مساعدة؟</b><span>راجع دليل التشغيل السريع</span></div><ChevronLeft size={15} /></div><div className="user-row"><div className="user-avatar">م</div><div><b>مروان متولي</b><span>مدير المحل</span></div><MoreIcon /></div></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><div className="topbar-right"><button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)}><Menu size={20} /></button><div className="breadcrumb"><span>الرئيسية</span><ChevronLeft size={14} /><b>{title}</b></div></div><div className="topbar-left"><div className={`sync-status ${isOnline ? "online" : "offline"}`}><i />{isOnline ? "متصل" : "أوفلاين"}{pendingCount > 0 && <span> · {pendingCount} معلقة</span>}</div><div className="date-chip"><CalendarDays size={15} /><span>{new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</span></div><button className="notification-button"><Bell size={18} /><i /></button></div></header>
        <div className="page-wrap">
          <div className="page-heading"><div><p className="eyebrow">لوحة التشغيل اليومية <span className="live-dot" /></p><h1>{activeView === "dashboard" ? "صباح الخير، يا متولي" : title}</h1><p className="page-subtitle">{activeView === "dashboard" ? "خلّي حركة المحل قدامك، وابدأ يومك من هنا." : "تابع التفاصيل وسجّل الحركة الجديدة في ثواني."}</p></div><div className="heading-actions"><div className="search-box"><Search size={17} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="ابحث في السجلات..." /></div><button className="primary-button" onClick={() => openAction()}><Plus size={18} /> إضافة جديدة</button></div></div>
          {activeView === "dashboard" && <Dashboard data={data} totals={totals} customerName={customerName} productName={productName} onAction={openAction} />}
          {activeView === "products" && <ProductsView products={filteredProducts} onAction={() => openAction("products")} />}
          {activeView === "sales" && <SalesView sales={data.sales} customerName={customerName} onAction={() => openAction("sales")} />}
          {activeView === "inventory" && <InventoryView movements={data.movements} productName={productName} onAction={() => openAction("inventory")} />}
          {activeView === "expenses" && <ExpensesView expenses={data.expenses} onAction={() => openAction("expenses")} />}
          {activeView === "services" && <ServicesView services={filteredServices} customerName={customerName} onAction={() => openAction("services")} />}
          {activeView === "customers" && <CustomersView customers={filteredCustomers} sales={data.sales} services={data.services} onAction={() => openAction("customers")} />}
        </div>
      </main>

      {modal === "product" && <Modal title="إضافة منتج جديد" subtitle="أدخل بيانات الصنف عشان يظهر في المخزون والفواتير." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); addProduct.mutate({ sku: String(form.get("sku")), name: String(form.get("name")), category: String(form.get("category")) as ProductCategory, unitPrice: Number(form.get("unitPrice")), costPrice: Number(form.get("costPrice")), stock: Number(form.get("stock")), minStock: Number(form.get("minStock")) }); }}><Field label="اسم المنتج" className="full"><input name="name" required placeholder="مثال: كاميرا مراقبة 5MP" /></Field><Field label="كود الصنف"><input name="sku" required placeholder="CAM-0001" /></Field><Field label="القسم"><select name="category" defaultValue="cameras"><option value="dish">دش</option><option value="cameras">كاميرات</option><option value="sound">ساوند سيستم</option></select></Field><Field label="سعر البيع"><input name="unitPrice" type="number" min="0" required placeholder="0" /></Field><Field label="سعر التكلفة"><input name="costPrice" type="number" min="0" required placeholder="0" /></Field><Field label="الكمية الحالية"><input name="stock" type="number" min="0" defaultValue="0" required /></Field><Field label="حد التنبيه"><input name="minStock" type="number" min="0" defaultValue="2" required /></Field><FormActions loading={addProduct.isPending} onClose={() => setModal(null)} /></form></Modal>}
      {modal === "customer" && <Modal title="إضافة متعامل" subtitle="احفظ بيانات عميل أو مورد عشان تلاقيه وقت البيع أو الخدمة." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); addCustomer.mutate({ name: String(form.get("name")), phone: String(form.get("phone") || ""), address: String(form.get("address") || ""), type: String(form.get("type")) as CustomerRow["type"], notes: String(form.get("notes") || "") }); }}><Field label="الاسم بالكامل" className="full"><input name="name" required placeholder="مثال: أحمد عبد الرحمن" /></Field><Field label="رقم الهاتف"><input name="phone" placeholder="01xxxxxxxxx" /></Field><Field label="النوع"><select name="type" defaultValue="customer"><option value="customer">عميل</option><option value="supplier">مورد</option><option value="both">عميل ومورد</option></select></Field><Field label="العنوان" className="full"><input name="address" placeholder="المنطقة أو عنوان الموقع" /></Field><Field label="ملاحظات" className="full"><textarea name="notes" rows={3} placeholder="ملاحظات خاصة بالتعامل" /></Field><FormActions loading={addCustomer.isPending} onClose={() => setModal(null)} /></form></Modal>}
      {modal === "expense" && <Modal title="تسجيل مصروف" subtitle="سجّل مصروف اليوم عشان تفضل الصورة المالية واضحة." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); addExpense.mutate({ category: String(form.get("category")), amount: Number(form.get("amount")), description: String(form.get("description") || "") }); }}><Field label="التصنيف"><select name="category" defaultValue="نقل وشحن"><option>نقل وشحن</option><option>كهرباء</option><option>إيجار</option><option>أجور</option><option>مشتريات تشغيل</option><option>مصروفات متنوعة</option></select></Field><Field label="القيمة"><input name="amount" type="number" min="1" required placeholder="0" /></Field><Field label="البيان" className="full"><textarea name="description" rows={3} placeholder="وصف مختصر للمصروف" /></Field><FormActions loading={addExpense.isPending} onClose={() => setModal(null)} /></form></Modal>}
      {modal === "service" && <Modal title="تسجيل خدمة خارجية" subtitle="أضف تركيباً أو صيانة مع موعد التحصيل والمتابعة." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); addService.mutate({ serviceType: String(form.get("serviceType")) as ServiceRow["serviceType"], customerId: form.get("customerId") ? Number(form.get("customerId")) : undefined, site: String(form.get("site")), status: String(form.get("status")) as ServiceRow["status"], cost: Number(form.get("cost")), collected: Number(form.get("collected")), scheduledDate: form.get("scheduledDate") ? new Date(String(form.get("scheduledDate"))) : undefined, notes: String(form.get("notes") || "") }); }}><Field label="نوع الخدمة"><select name="serviceType" defaultValue="cameras"><option value="dish">تركيب دش</option><option value="cameras">تركيب كاميرات</option><option value="sound">تركيب ساوند</option><option value="maintenance">صيانة</option></select></Field><Field label="العميل"><select name="customerId" defaultValue=""><option value="">عميل مباشر</option>{data.customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></Field><Field label="الموقع" className="full"><input name="site" required placeholder="عنوان تنفيذ الخدمة" /></Field><Field label="الحالة"><select name="status" defaultValue="scheduled"><option value="scheduled">مجدولة</option><option value="in_progress">قيد التنفيذ</option><option value="completed">مكتملة</option></select></Field><Field label="التكلفة"><input name="cost" type="number" min="0" required /></Field><Field label="المحصل"><input name="collected" type="number" min="0" defaultValue="0" required /></Field><Field label="موعد التنفيذ"><input name="scheduledDate" type="date" /></Field><Field label="ملاحظات" className="full"><textarea name="notes" rows={2} placeholder="تفاصيل إضافية" /></Field><FormActions loading={addService.isPending} onClose={() => setModal(null)} /></form></Modal>}
      {modal === "movement" && <Modal title="إضافة حركة مخزون" subtitle="اختر صنفاً سابقاً أو عدّل الاسم يدوياً قبل الحفظ." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); addMovement.mutate({ productId: Number(form.get("productId")), productName: String(form.get("productName")), type: String(form.get("type")) as "in" | "out", quantity: Number(form.get("quantity")), reason: String(form.get("reason")), notes: String(form.get("notes") || "") }); }}><Field label="اختيار من المنتجات السابقة" className="full"><select name="productId" required>{data.products.length ? data.products.map(product => <option key={product.id} value={product.id}>{product.name} — {product.stock} متاح</option>) : <option value="">أضف منتجاً أولاً من قسم المنتجات</option>}</select></Field><Field label="اسم الصنف في الحركة" className="full"><input name="productName" defaultValue={data.products[0]?.name ?? ""} required placeholder="يُملأ تلقائياً ويمكن تعديله" /></Field><Field label="نوع الحركة"><select name="type" defaultValue="in"><option value="in">دخول للمخزون</option><option value="out">خروج من المخزون</option></select></Field><Field label="الكمية"><input name="quantity" type="number" min="1" required /></Field><Field label="السبب" className="full"><input name="reason" required placeholder="توريد جديد، بيع، مرتجع..." /></Field><Field label="ملاحظات" className="full"><textarea name="notes" rows={2} /></Field><FormActions loading={addMovement.isPending} onClose={() => setModal(null)} /></form></Modal>}
      {modal === "sale" && <Modal title="تسجيل فاتورة بيع" subtitle="اختر صنفاً سابقاً أو غيّر اسمه يدوياً قبل تسجيل الفاتورة." onClose={() => setModal(null)}><form className="form-grid" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const product = data.products.find(item => item.id === Number(form.get("productId"))) ?? data.products[0]; if (!product) return; const quantity = Number(form.get("quantity")); const unitPrice = Number(form.get("unitPrice")); addSale.mutate({ customerId: form.get("customerId") ? Number(form.get("customerId")) : undefined, paymentMethod: String(form.get("paymentMethod")) as SaleRow["paymentMethod"], saleDate: form.get("saleDate") ? new Date(String(form.get("saleDate"))) : undefined, total: quantity * unitPrice, items: [{ productId: product.id, productName: String(form.get("productName")), quantity, unitPrice, lineTotal: quantity * unitPrice }] }); }}><Field label="اختيار من المنتجات السابقة" className="full"><select name="productId" required>{data.products.length ? data.products.map(product => <option key={product.id} value={product.id}>{product.name} — {money(product.unitPrice)}</option>) : <option value="">أضف منتجاً أولاً من قسم المنتجات</option>}</select></Field><Field label="اسم الصنف في الفاتورة" className="full"><input name="productName" defaultValue={data.products[0]?.name ?? ""} required placeholder="يُملأ تلقائياً ويمكن تعديله" /></Field><Field label="العميل"><select name="customerId" defaultValue=""><option value="">عميل مباشر</option>{data.customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></Field><Field label="الكمية"><input name="quantity" type="number" min="1" defaultValue="1" required /></Field><Field label="سعر الوحدة"><input name="unitPrice" type="number" min="1" defaultValue={Number(data.products[0]?.unitPrice ?? 0)} required /></Field><Field label="طريقة الدفع"><select name="paymentMethod" defaultValue="cash"><option value="cash">كاش</option><option value="instapay">إنستا باي</option><option value="card">بطاقة</option><option value="credit">آجل</option></select></Field><Field label="تاريخ الفاتورة"><input name="saleDate" type="date" /></Field><FormActions loading={addSale.isPending} onClose={() => setModal(null)} /></form></Modal>}
    </div>
  );
}

function MoreIcon() { return <span className="more-dots"><i /><i /><i /></span>; }
function FormActions({ loading, onClose }: { loading: boolean; onClose: () => void }) { return <div className="form-actions"><button type="button" className="secondary-button" onClick={onClose}>إلغاء</button><button type="submit" className="primary-button" disabled={loading}>{loading ? "جارٍ الحفظ..." : "حفظ البيانات"}</button></div>; }

function Dashboard({ data, totals, customerName, productName, onAction }: { data: StoreData; totals: { sales: number; expenses: number; receivables: number; lowStock: number }; customerName: (id?: number | null) => string; productName: (id: number) => string; onAction: (key?: ViewKey) => void }) {
  const statCards = [
    { label: "مبيعات اليوم", value: money(totals.sales), note: "مقارنة بآخر 7 أيام", trend: "+12.8%", tone: "olive", icon: TrendingUp },
    { label: "مصروفات اليوم", value: money(totals.expenses), note: "المصروفات المسجلة", trend: "مراجعة", tone: "sand", icon: WalletCards },
    { label: "مبالغ مستحقة", value: money(totals.receivables), note: "خدمات لم تُحصّل بالكامل", trend: "متابعة", tone: "blue", icon: CircleDollarSign },
    { label: "أصناف تحتاج متابعة", value: String(totals.lowStock).padStart(2, "0"), note: "تحت حد التنبيه", trend: totals.lowStock ? "مهم" : "جيد", tone: "brick", icon: AlertTriangle },
  ] as const;
  return <>
    <section className="stat-grid">{statCards.map(card => { const Icon = card.icon; return <div className={`stat-card stat-${card.tone}`} key={card.label}><div className="stat-top"><div className="stat-icon"><Icon size={19} /></div><span className="stat-trend">{card.trend}<ArrowUpRight size={13} /></span></div><strong>{card.value}</strong><b>{card.label}</b><span>{card.note}</span></div>; })}</section>
    <section className="quick-row"><div className="section-intro"><p className="eyebrow">إجراءات سريعة</p><h2>إيه اللي محتاج تعمله؟</h2></div><div className="quick-actions"><button onClick={() => onAction("sales")}><div className="quick-icon quick-sale"><ReceiptText size={19} /></div><span><b>فاتورة بيع</b><small>بيع سريع وتحصيل</small></span><Plus size={16} /></button><button onClick={() => onAction("inventory")}><div className="quick-icon quick-stock"><PackagePlus size={19} /></div><span><b>حركة مخزون</b><small>دخول أو خروج</small></span><Plus size={16} /></button><button onClick={() => onAction("services")}><div className="quick-icon quick-service"><Wrench size={19} /></div><span><b>خدمة خارجية</b><small>تركيب أو صيانة</small></span><Plus size={16} /></button><button onClick={() => onAction("expenses")}><div className="quick-icon quick-expense"><Banknote size={19} /></div><span><b>تسجيل مصروف</b><small>مصروفات المحل</small></span><Plus size={16} /></button></div></section>
    <section className="dashboard-grid"><div className="panel large-panel"><div className="panel-head"><div><p className="eyebrow">آخر العمليات</p><h2>الحركة الأخيرة</h2></div><button className="text-button" onClick={() => onAction("inventory")}>عرض الكل <ChevronLeft size={15} /></button></div><div className="activity-list">{data.movements.slice(0, 4).map(movement => <div className="activity-item" key={movement.id}><div className={`activity-icon ${movement.type === "in" ? "in" : "out"}`}>{movement.type === "in" ? <ArrowDownToLine size={17} /> : <ArrowUpFromLine size={17} />}</div><div className="activity-main"><b>{movement.type === "in" ? "دخول مخزون" : "خروج مخزون"} — {movement.productName || productName(movement.productId)}</b><span>{movement.reason}</span></div><div className="activity-side"><strong className={movement.type === "in" ? "positive" : "negative"}>{movement.type === "in" ? "+" : "−"}{movement.quantity}</strong><small>{timeLabel(movement.movementDate)}</small></div></div>)}</div></div><div className="panel low-stock-panel"><div className="panel-head"><div><p className="eyebrow">تحتاج انتباه</p><h2>أصناف منخفضة</h2></div><button className="dots-button"><MoreIcon /></button></div>{data.products.filter(product => product.stock <= product.minStock).slice(0, 4).map(product => <div className="stock-row" key={product.id}><div className="product-avatar">{product.name.charAt(0)}</div><div><b>{product.name}</b><span>{product.sku}</span></div><div className="stock-count"><strong>{product.stock}</strong><small>من {product.minStock} حد أدنى</small></div></div>)}{data.products.filter(product => product.stock <= product.minStock).length === 0 && <EmptyState title="المخزون تمام" text="لا توجد أصناف تحت حد التنبيه حالياً." />}</div></section>
    <section className="dashboard-grid bottom-grid"><div className="panel"><div className="panel-head"><div><p className="eyebrow">دخل اليوم</p><h2>آخر المبيعات</h2></div><button className="text-button" onClick={() => onAction("sales")}>كل الفواتير <ChevronLeft size={15} /></button></div><div className="table-wrap"><table><thead><tr><th>الفاتورة</th><th>العميل</th><th>الإجمالي</th><th>الدفع</th></tr></thead><tbody>{data.sales.slice(0, 4).map(sale => <tr key={sale.id}><td><b className="invoice-number">{sale.invoiceNo}</b><small>{dateLabel(sale.saleDate)}</small></td><td>{customerName(sale.customerId)}</td><td><strong>{money(sale.total)}</strong></td><td><Badge tone={sale.paymentMethod === "credit" ? "warning" : "success"}>{paymentLabels[sale.paymentMethod]}</Badge></td></tr>)}</tbody></table></div></div><div className="panel"><div className="panel-head"><div><p className="eyebrow">على الطريق</p><h2>الخدمات القادمة</h2></div><button className="dots-button"><MoreIcon /></button></div><div className="service-mini-list">{data.services.slice(0, 3).map(service => <div className="service-mini" key={service.id}><div className="service-date"><strong>{new Intl.DateTimeFormat("ar-EG", { day: "numeric" }).format(new Date(service.scheduledDate ?? new Date()))}</strong><span>{new Intl.DateTimeFormat("ar-EG", { month: "short" }).format(new Date(service.scheduledDate ?? new Date()))}</span></div><div><b>{serviceLabels[service.serviceType]}</b><span>{customerName(service.customerId)} · {service.site}</span></div><Badge tone={service.status === "completed" ? "success" : service.status === "in_progress" ? "info" : "warning"}>{statusLabels[service.status]}</Badge></div>)}</div></div></section>
  </>;
}

function PageToolbar({ count, actionLabel, onAction }: { count: number; actionLabel: string; onAction: () => void }) { return <div className="list-toolbar"><span>{count} سجل معروض</span><div><button className="filter-button"><SlidersHorizontal size={15} /> تصفية</button><button className="primary-button small" onClick={onAction}><Plus size={16} /> {actionLabel}</button></div></div>; }
function ProductsView({ products, onAction }: { products: ProductRow[]; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">الكتالوج والمخزون</p><h2>كل المنتجات</h2></div><div className="panel-head-note"><Boxes size={17} /><span>المخزون متحدث لحظياً</span></div></div><PageToolbar count={products.length} actionLabel="إضافة منتج" onAction={onAction} /><div className="table-wrap"><table><thead><tr><th>الصنف</th><th>القسم</th><th>سعر البيع</th><th>التكلفة</th><th>الكمية</th><th>الحالة</th><th /></tr></thead><tbody>{products.map(product => <tr key={product.id}><td><div className="cell-title"><div className="product-avatar">{product.name.charAt(0)}</div><span><b>{product.name}</b><small>{product.sku}</small></span></div></td><td><Badge>{categoryLabels[product.category]}</Badge></td><td><strong>{money(product.unitPrice)}</strong></td><td>{money(product.costPrice)}</td><td><strong>{product.stock}</strong> قطعة</td><td>{product.stock <= product.minStock ? <Badge tone="danger">مخزون منخفض</Badge> : <Badge tone="success">متاح</Badge>}</td><td><button className="dots-button"><MoreIcon /></button></td></tr>)}</tbody></table></div>{products.length === 0 && <EmptyState title="لا توجد نتائج" text="جرّب تغيير عبارة البحث أو أضف منتجاً جديداً." />}</section>; }
function SalesView({ sales, customerName, onAction }: { sales: SaleRow[]; customerName: (id?: number | null) => string; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">الإيرادات والتحصيل</p><h2>الفواتير والمبيعات</h2></div><div className="panel-head-note"><TrendingUp size={17} /><span>{money(sales.reduce((sum, item) => sum + Number(item.total), 0))} إجمالي المعروض</span></div></div><PageToolbar count={sales.length} actionLabel="فاتورة بيع" onAction={onAction} /><div className="table-wrap"><table><thead><tr><th>رقم الفاتورة</th><th>العميل</th><th>الإجمالي</th><th>طريقة الدفع</th><th>التاريخ</th><th /></tr></thead><tbody>{sales.map(sale => <tr key={sale.id}><td><b className="invoice-number">{sale.invoiceNo}</b></td><td>{customerName(sale.customerId)}</td><td><strong>{money(sale.total)}</strong></td><td><Badge tone={sale.paymentMethod === "credit" ? "warning" : "success"}>{paymentLabels[sale.paymentMethod]}</Badge></td><td>{dateLabel(sale.saleDate)}</td><td><button className="dots-button"><MoreIcon /></button></td></tr>)}</tbody></table></div></section>; }
function InventoryView({ movements, productName, onAction }: { movements: MovementRow[]; productName: (id: number) => string; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">سجل الداخل والخارج</p><h2>حركة المخزون</h2></div><div className="movement-legend"><span><i className="dot dot-in" /> داخل</span><span><i className="dot dot-out" /> خارج</span></div></div><PageToolbar count={movements.length} actionLabel="إضافة حركة" onAction={onAction} /><div className="table-wrap"><table><thead><tr><th>الصنف</th><th>الحركة</th><th>الكمية</th><th>السبب</th><th>الرصيد بعد الحركة</th><th>التاريخ</th></tr></thead><tbody>{movements.map(movement => <tr key={movement.id}><td><b>{movement.productName || productName(movement.productId)}</b></td><td>{movement.type === "in" ? <Badge tone="success"><ArrowDownToLine size={13} /> دخول</Badge> : <Badge tone="danger"><ArrowUpFromLine size={13} /> خروج</Badge>}</td><td><strong>{movement.quantity}</strong> قطعة</td><td>{movement.reason}</td><td><strong>{movement.balanceAfter}</strong></td><td>{dateLabel(movement.movementDate)}</td></tr>)}</tbody></table></div></section>; }
function ExpensesView({ expenses, onAction }: { expenses: ExpenseRow[]; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">التشغيل اليومي</p><h2>المصاريف</h2></div><div className="panel-head-note"><WalletCards size={17} /><span>{money(expenses.reduce((sum, item) => sum + Number(item.amount), 0))} إجمالي المعروض</span></div></div><PageToolbar count={expenses.length} actionLabel="تسجيل مصروف" onAction={onAction} /><div className="table-wrap"><table><thead><tr><th>التصنيف</th><th>البيان</th><th>القيمة</th><th>التاريخ</th><th /></tr></thead><tbody>{expenses.map(expense => <tr key={expense.id}><td><Badge tone="warning">{expense.category}</Badge></td><td>{expense.description || "بدون وصف"}</td><td><strong>{money(expense.amount)}</strong></td><td>{dateLabel(expense.expenseDate)}</td><td><button className="dots-button"><MoreIcon /></button></td></tr>)}</tbody></table></div></section>; }
function ServicesView({ services, customerName, onAction }: { services: ServiceRow[]; customerName: (id?: number | null) => string; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">تركيب وصيانة خارج المحل</p><h2>الخدمات الخارجية</h2></div><div className="panel-head-note"><Wrench size={17} /><span>{services.filter(item => item.status !== "completed").length} خدمات مفتوحة</span></div></div><PageToolbar count={services.length} actionLabel="خدمة جديدة" onAction={onAction} /><div className="service-cards">{services.map(service => <div className="service-card" key={service.id}><div className="service-card-top"><div className={`service-type service-${service.serviceType}`}><Wrench size={18} /></div><Badge tone={service.status === "completed" ? "success" : service.status === "in_progress" ? "info" : "warning"}>{statusLabels[service.status]}</Badge></div><h3>{serviceLabels[service.serviceType]}</h3><p><Users size={14} /> {customerName(service.customerId)}</p><p><MapPin size={14} /> {service.site}</p><div className="service-card-footer"><span><small>المستحق</small><b>{money(Number(service.cost) - Number(service.collected))}</b></span><span><small>الموعد</small><b>{dateLabel(service.scheduledDate)}</b></span></div></div>)}</div>{services.length === 0 && <EmptyState title="لا توجد خدمات" text="أضف أول خدمة خارجية لمتابعة التنفيذ والتحصيل." />}</section>; }
function CustomersView({ customers, sales, services, onAction }: { customers: CustomerRow[]; sales: SaleRow[]; services: ServiceRow[]; onAction: () => void }) { return <section className="panel page-panel"><div className="panel-head"><div><p className="eyebrow">العلاقات والتعاملات</p><h2>العملاء والمتعاملين</h2></div><div className="panel-head-note"><Users size={17} /><span>بيانات التواصل وإجماليات التعامل</span></div></div><PageToolbar count={customers.length} actionLabel="إضافة متعامل" onAction={onAction} /><div className="customer-grid">{customers.map(customer => { const salesTotal = sales.filter(sale => sale.customerId === customer.id).reduce((sum, sale) => sum + Number(sale.total), 0); const servicesTotal = services.filter(service => service.customerId === customer.id).reduce((sum, service) => sum + Number(service.cost), 0); return <div className="customer-card" key={customer.id}><div className="customer-card-top"><div className="customer-avatar">{customer.name.charAt(0)}</div><Badge tone={customer.type === "supplier" ? "warning" : "info"}>{customer.type === "both" ? "عميل ومورد" : customer.type === "supplier" ? "مورد" : "عميل"}</Badge></div><h3>{customer.name}</h3><p><Phone size={14} /> {customer.phone || "لم يضف هاتف"}</p><p><MapPin size={14} /> {customer.address || "العنوان غير مسجل"}</p><div className="customer-totals"><span><small>مبيعات</small><b>{money(salesTotal)}</b></span><span><small>خدمات</small><b>{money(servicesTotal)}</b></span></div><div className="customer-actions"><button><FileText size={15} /> سجل التعامل</button><button><Phone size={15} /> اتصال</button></div></div>; })}</div>{customers.length === 0 && <EmptyState title="لا يوجد متعاملون" text="أضف بيانات أول عميل أو مورد للمحل." />}</section>; }
