import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Boxes,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Edit3,
  FolderTree,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Package,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiDownloadBlob, apiFetch } from '../lib/api';
import type {
  AdminCategoryDto,
  AdminCustomerRow,
  AdminPaymentRow,
  AuthUser,
  ContactMessageDto,
  OrderSummaryDto,
  ProductDto,
  ProductVariantDto,
  ShippingAddressDto,
  StoreContactInfoDto,
  SystemHealthInfo,
} from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import {
  AnimatedCounter,
  LUXURY_EASE,
  ModalShell,
  SOFT_EASE,
  ValidationShakeBanner,
} from './MotionPrimitives';

interface AdminStatusResponse {
  authenticated: boolean;
  adminUser: AuthUser | null;
  bootstrapped: boolean;
  envPasscodeConfigured: boolean;
  zarinpalConfigured: boolean;
  zarinpalSandbox: boolean;
  recoveryProviderConfigured?: boolean;
  recoveryChannel?: string;
}

interface OverviewResponse {
  metrics: {
    totalSalesUnits: number;
    totalRevenueToman: number;
    totalOrders: number;
    pendingOrders: number;
    paidOrders: number;
    lowStockCount: number;
  };
  lowStockVariants: Array<{
    id: number;
    product_id: string;
    size: string;
    color_name_fa: string;
    sku: string;
    stock_qty: number;
    low_stock_threshold: number;
    name_fa: string;
  }>;
  recentTransactions: Array<{
    id: number;
    gateway: string;
    amount_toman: number;
    authority: string | null;
    ref_id: string;
    status: string;
    created_at: string;
    order_number: string;
    customer_name: string;
  }>;
}

interface AdminOrderRow {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_province: string;
  shipping_city: string;
  shipping_address: string;
  postal_code: string;
  subtotal_toman: number;
  discount_toman: number;
  shipping_toman: number;
  total_toman: number;
  discount_code: string;
  status: string;
  payment_status: string;
  payment_method: string;
  tracking_code: string;
  created_at: string;
}

interface AdminOrderDetail {
  order: AdminOrderRow;
  items: Array<{
    id: number;
    product_name_fa: string;
    size: string;
    color_name_fa: string;
    unit_price_toman: number;
    quantity: number;
    line_total_toman: number;
  }>;
  payments: Array<{
    id: number;
    gateway: string;
    amount_toman: number;
    authority: string | null;
    ref_id: string;
    card_pan: string;
    status: string;
    raw_message: string;
    created_at: string;
  }>;
  history: Array<{
    id: number;
    status: string;
    note_fa: string;
    created_at: string;
  }>;
}

interface MovementRow {
  id: number;
  name_fa: string;
  size: string;
  color_name_fa: string;
  sku: string;
  delta_qty: number;
  previous_qty: number;
  new_qty: number;
  reason: string;
  reference_id: string;
  created_at: string;
}

interface DiscountRow {
  id: number;
  code: string;
  percent_off: number;
  max_uses: number;
  used_count: number;
  min_order_toman: number;
  is_active: number;
}

interface CustomerDetailResponse {
  customer: {
    id: number;
    email: string;
    phone: string;
    full_name: string;
    role: string;
    created_at: string;
  };
  addresses: ShippingAddressDto[];
  orders: OrderSummaryDto[];
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'discounts'
  | 'messages'
  | 'settings';

const STATUS_OPTIONS = [
  { value: 'pending', labelFa: 'در انتظار (Pending)' },
  { value: 'paid', labelFa: 'پرداخت شده (Paid)' },
  { value: 'processing', labelFa: 'در حال آماده‌سازی (Processing)' },
  { value: 'shipped', labelFa: 'ارسال شده (Shipped)' },
  { value: 'delivered', labelFa: 'تحویل داده شده (Delivered)' },
  { value: 'cancelled', labelFa: 'لغو شده (Cancelled)' },
  { value: 'refunded', labelFa: 'مسترد شده (Refunded)' },
];

export function AdminDashboard() {
  const { navigate, setAuthUserSession, logout, refreshCatalog, showToast } = useStore();

  const [statusInfo, setStatusInfo] = useState<AdminStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Auth states
  const [bootEmail, setBootEmail] = useState('');
  const [bootName, setBootName] = useState('');
  const [bootPassword, setBootPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginPasscode, setLoginPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard tabs & core datasets
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [adminCategories, setAdminCategories] = useState<AdminCategoryDto[]>([]);
  const [adminProducts, setAdminProducts] = useState<ProductDto[]>([]);
  const [discounts, setDiscounts] = useState<DiscountRow[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealthInfo | null>(null);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  // Inventory movements (searchable + paginated)
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [movSearch, setMovSearch] = useState('');
  const [movPage, setMovPage] = useState(1);
  const [movTotalPages, setMovTotalPages] = useState(1);

  // Orders (searchable + filtered + paginated)
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDetail | null>(null);
  const [packingSlipOpen, setPackingSlipOpen] = useState(false);
  const [editOrderStatus, setEditOrderStatus] = useState('pending');
  const [editPayStatus, setEditPayStatus] = useState('pending');
  const [editTracking, setEditTracking] = useState('');
  const [editOrderNote, setEditOrderNote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  // Customers Directory
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [custSearch, setCustSearch] = useState('');
  const [custPage, setCustPage] = useState(1);
  const [custTotalPages, setCustTotalPages] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDetailResponse | null>(null);

  // Payments Ledger
  const [paymentsList, setPaymentsList] = useState<AdminPaymentRow[]>([]);
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState('all');
  const [payPage, setPayPage] = useState(1);
  const [payTotalPages, setPayTotalPages] = useState(1);

  // Contact Messages & Store Settings
  const [contactMessages, setContactMessages] = useState<ContactMessageDto[]>([]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessageDto | null>(null);
  const [msgStatusFilter, setMsgStatusFilter] = useState('all');
  const [msgSearch, setMsgSearch] = useState('');
  const [editMsgStatus, setEditMsgStatus] = useState<'new' | 'read' | 'in_progress' | 'resolved'>('new');
  const [editMsgNote, setEditMsgNote] = useState('');
  const [savingMsg, setSavingMsg] = useState(false);

  const [contactSettings, setContactSettings] = useState<StoreContactInfoDto>({
    phone: '',
    email: '',
    address: '',
    instagram: '',
    hours: '',
    responseNote: '',
  });
  const [savingContactSettings, setSavingContactSettings] = useState(false);

  // Product Editor + Expanded Variants
  const [expandedVariantProdId, setExpandedVariantProdId] = useState<string | null>(null);
  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVarSize, setEditVarSize] = useState('');
  const [editVarColor, setEditVarColor] = useState('');
  const [editVarHex, setEditVarHex] = useState('#171614');
  const [editVarStock, setEditVarStock] = useState('0');
  const [editVarThreshold, setEditVarThreshold] = useState('3');
  const [editVarActive, setEditVarActive] = useState(true);
  const [savingVariant, setSavingVariant] = useState(false);

  const [productEditorOpen, setProductEditorOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pCatId, setPCatId] = useState('suits');
  const [pNameFa, setPNameFa] = useState('');
  const [pNameEn, setPNameEn] = useState('');
  const [pSubTypeFa, setPSubTypeFa] = useState('');
  const [pSubTypeEn, setPSubTypeEn] = useState('');
  const [pFabricFa, setPFabricFa] = useState('');
  const [pFitFa, setPFitFa] = useState('');
  const [pStockNoteFa, setPStockNoteFa] = useState('موجود');
  const [pDescEn, setPDescEn] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pDiscountPrice, setPDiscountPrice] = useState('');
  const [pIsActive, setPIsActive] = useState(true);
  const [pIsFeatured, setPIsFeatured] = useState(false);
  const [pImages, setPImages] = useState<string[]>([]);
  const [pNewImageUrl, setPNewImageUrl] = useState('');
  const [pVariantsDraft, setPVariantsDraft] = useState<
    Array<{ size: string; colorNameFa: string; colorHex: string; stockQty: number }>
  >([{ size: 'L', colorNameFa: 'مشکی مات', colorHex: '#171614', stockQty: 5 }]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Add Variant to existing product
  const [variantTargetProdId, setVariantTargetProdId] = useState('');
  const [newVarSize, setNewVarSize] = useState('XL');
  const [newVarColor, setNewVarColor] = useState('سرمه‌ای');
  const [newVarHex, setNewVarHex] = useState('#232B38');
  const [newVarStock, setNewVarStock] = useState('4');

  // Category Editor Modal
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [cId, setCId] = useState('');
  const [cChapter, setCChapter] = useState('07');
  const [cLabelEn, setCLabelEn] = useState('');
  const [cLabelFa, setCLabelFa] = useState('');
  const [cTaglineEn, setCTaglineEn] = useState('');
  const [cMaterialNote, setCMaterialNote] = useState('');
  const [cDescEn, setCDescEn] = useState('');
  const [cImage, setCImage] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [catDeleteConfirmId, setCatDeleteConfirmId] = useState<string | null>(null);

  // New Discount form
  const [discCode, setDiscCode] = useState('');
  const [discPercent, setDiscPercent] = useState('15');
  const [discMaxUses, setDiscMaxUses] = useState('100');
  const [discMinOrder, setDiscMinOrder] = useState('0');

  const fetchAdminStatus = useCallback(async () => {
    try {
      const s = await apiFetch<AdminStatusResponse>('/api/admin/status');
      setStatusInfo(s);
    } catch {
      setStatusInfo(null);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      const [
        ov,
        catRes,
        prodRes,
        movRes,
        ordRes,
        custRes,
        payRes,
        discRes,
        msgRes,
        settingsRes,
        healthRes,
      ] = await Promise.all([
        apiFetch<OverviewResponse>('/api/admin/overview'),
        apiFetch<{ categories: AdminCategoryDto[] }>('/api/admin/categories'),
        apiFetch<{ categories: AdminCategoryDto[]; products: ProductDto[] }>('/api/admin/products'),
        apiFetch<{ movements: MovementRow[]; totalPages: number }>(
          `/api/admin/inventory/movements?q=${encodeURIComponent(movSearch)}&page=${movPage}&limit=25`
        ),
        apiFetch<{ orders: AdminOrderRow[]; totalPages: number }>(
          `/api/admin/orders?status=${encodeURIComponent(orderStatusFilter)}&q=${encodeURIComponent(
            orderSearch
          )}&page=${orderPage}&limit=20`
        ),
        apiFetch<{ customers: AdminCustomerRow[]; totalPages: number }>(
          `/api/admin/customers?q=${encodeURIComponent(custSearch)}&page=${custPage}&limit=20`
        ),
        apiFetch<{ payments: AdminPaymentRow[]; totalPages: number }>(
          `/api/admin/payments?status=${encodeURIComponent(payStatusFilter)}&q=${encodeURIComponent(
            paySearch
          )}&page=${payPage}&limit=20`
        ),
        apiFetch<{ discounts: DiscountRow[] }>('/api/admin/discounts'),
        apiFetch<{ messages: ContactMessageDto[]; unreadCount: number }>(
          `/api/admin/contact-messages?status=${encodeURIComponent(msgStatusFilter)}&q=${encodeURIComponent(
            msgSearch
          )}`
        ),
        apiFetch<{ contactInfo: StoreContactInfoDto }>('/api/admin/contact-settings'),
        apiFetch<SystemHealthInfo>('/api/admin/system/health'),
      ]);

      setOverview(ov);
      setAdminCategories(catRes.categories);
      setAdminProducts(prodRes.products);
      if (!variantTargetProdId && prodRes.products[0]) {
        setVariantTargetProdId(prodRes.products[0].id);
      }
      setMovements(movRes.movements);
      setMovTotalPages(movRes.totalPages || 1);
      setOrders(ordRes.orders);
      setOrderTotalPages(ordRes.totalPages || 1);
      setCustomers(custRes.customers);
      setCustTotalPages(custRes.totalPages || 1);
      setPaymentsList(payRes.payments);
      setPayTotalPages(payRes.totalPages || 1);
      setDiscounts(discRes.discounts);
      setContactMessages(msgRes.messages);
      setUnreadMessagesCount(msgRes.unreadCount);
      setContactSettings(settingsRes.contactInfo);
      setSystemHealth(healthRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری داده‌های مدیریت');
    }
  }, [
    movSearch,
    movPage,
    orderStatusFilter,
    orderSearch,
    orderPage,
    custSearch,
    custPage,
    payStatusFilter,
    paySearch,
    payPage,
    msgStatusFilter,
    msgSearch,
    variantTargetProdId,
    showToast,
  ]);

  useEffect(() => {
    fetchAdminStatus();
  }, [fetchAdminStatus]);

  useEffect(() => {
    if (statusInfo?.authenticated) {
      loadDashboardData();
    }
  }, [statusInfo?.authenticated, loadDashboardData]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          email: bootEmail,
          fullName: bootName,
          password: bootPassword,
        }),
      });
      await setAuthUserSession(res.user, res.token);
      await fetchAdminStatus();
      showToast('حساب مدیر با موفقیت راه‌اندازی شد.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در راه‌اندازی حساب مدیر');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify(
          loginPasscode.trim()
            ? { passcode: loginPasscode.trim() }
            : { email: loginEmail, password: loginPassword }
        ),
      });
      await setAuthUserSession(res.user, res.token);
      await fetchAdminStatus();
      showToast('ورود به پنل مدیریت انجام شد.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ورود مدیر');
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Product Editor Helpers
  const openCreateProduct = () => {
    setEditingProductId(null);
    setPCatId(adminCategories[0]?.id || 'suits');
    setPNameFa('');
    setPNameEn('');
    setPSubTypeFa('');
    setPSubTypeEn('');
    setPFabricFa('');
    setPFitFa('');
    setPStockNoteFa('موجود');
    setPDescEn('');
    setPPrice('');
    setPDiscountPrice('');
    setPIsActive(true);
    setPIsFeatured(false);
    setPImages([]);
    setPNewImageUrl('');
    setPVariantsDraft([
      { size: 'L', colorNameFa: 'مشکی مات', colorHex: '#171614', stockQty: 5 },
    ]);
    setProductEditorOpen(true);
  };

  const openEditProduct = (prod: ProductDto) => {
    setEditingProductId(prod.id);
    setPCatId(prod.categoryId);
    setPNameFa(prod.nameFa);
    setPNameEn(prod.nameEn);
    setPSubTypeFa(prod.subTypeFa);
    setPSubTypeEn(prod.subTypeEn);
    setPFabricFa(prod.fabricFa);
    setPFitFa(prod.fitFa);
    setPStockNoteFa(prod.stockNoteFa || 'موجود');
    setPDescEn(prod.descriptionEn);
    setPPrice(String(prod.priceToman));
    setPDiscountPrice(prod.discountPriceToman ? String(prod.discountPriceToman) : '');
    setPIsActive(prod.isActive);
    setPIsFeatured(prod.isFeatured);
    setPImages(prod.images.map((i) => i.url));
    setPNewImageUrl('');
    setProductEditorOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('images', f));
      const res = await apiFetch<{ urls: string[] }>('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      setPImages((prev) => [...prev, ...res.urls]);
      showToast('تصاویر با موفقیت آپلود شدند.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر');
    } finally {
      setUploadingImages(false);
    }
  };

  const moveImage = (idx: number, direction: -1 | 1) => {
    setPImages((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const setPrimaryImage = (idx: number) => {
    if (idx <= 0) return;
    setPImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.unshift(item);
      return copy;
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const payload = {
        categoryId: pCatId,
        nameFa: pNameFa,
        nameEn: pNameEn,
        subTypeFa: pSubTypeFa,
        subTypeEn: pSubTypeEn,
        fabricFa: pFabricFa,
        fitFa: pFitFa,
        stockNoteFa: pStockNoteFa,
        descriptionEn: pDescEn,
        priceToman: Number(pPrice),
        discountPriceToman: pDiscountPrice ? Number(pDiscountPrice) : null,
        isActive: pIsActive,
        isFeatured: pIsFeatured,
        images: pImages,
        variants: pVariantsDraft,
      };
      if (editingProductId) {
        await apiFetch(`/api/admin/products/${editingProductId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('محصول بروزرسانی شد.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('محصول جدید ایجاد شد.');
      }
      setProductEditorOpen(false);
      await Promise.all([loadDashboardData(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره محصول');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductFlags = async (
    prod: ProductDto,
    patch: { isActive?: boolean; isFeatured?: boolean }
  ) => {
    await apiFetch(`/api/admin/products/${prod.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        priceToman: prod.priceToman,
        discountPriceToman: prod.discountPriceToman,
        isActive: patch.isActive ?? prod.isActive,
        isFeatured: patch.isFeatured ?? prod.isFeatured,
      }),
    });
    await Promise.all([loadDashboardData(), refreshCatalog()]);
  };

  const handleArchiveProduct = async (id: string) => {
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    await Promise.all([loadDashboardData(), refreshCatalog()]);
    showToast('محصول بایگانی شد.');
  };

  // Variant Editing Helpers
  const startEditVariant = (v: ProductVariantDto) => {
    setEditingVariantId(v.id);
    setEditVarSize(v.size);
    setEditVarColor(v.colorNameFa);
    setEditVarHex(v.colorHex);
    setEditVarStock(String(v.stockQty));
    setEditVarThreshold(String(v.lowStockThreshold));
    setEditVarActive(v.isActive);
  };

  const handleSaveVariantEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVariantId) return;
    setSavingVariant(true);
    try {
      await apiFetch(`/api/admin/variants/${editingVariantId}`, {
        method: 'PUT',
        body: JSON.stringify({
          size: editVarSize,
          colorNameFa: editVarColor,
          colorHex: editVarHex,
          stockQty: Number(editVarStock),
          lowStockThreshold: Number(editVarThreshold),
          isActive: editVarActive,
        }),
      });
      setEditingVariantId(null);
      await Promise.all([loadDashboardData(), refreshCatalog()]);
      showToast('تنوع محصول بروزرسانی شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ویرایش تنوع');
    } finally {
      setSavingVariant(false);
    }
  };

  const handleQuickToggleVariantActive = async (v: ProductVariantDto) => {
    try {
      await apiFetch(`/api/admin/variants/${v.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !v.isActive }),
      });
      await Promise.all([loadDashboardData(), refreshCatalog()]);
      showToast(v.isActive ? 'تنوع غیرفعال شد.' : 'تنوع فعال شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت تنوع');
    }
  };

  const handleAddVariantToExisting = async (productId: string) => {
    try {
      await apiFetch(`/api/admin/products/${productId}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          size: newVarSize,
          colorNameFa: newVarColor,
          colorHex: newVarHex,
          stockQty: Number(newVarStock) || 0,
        }),
      });
      await Promise.all([loadDashboardData(), refreshCatalog()]);
      showToast('تنوع جدید اضافه شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در افزودن تنوع');
    }
  };

  // Category CRUD Helpers
  const openCreateCategory = () => {
    setEditingCategoryId(null);
    setCId('');
    setCChapter(`0${adminCategories.length + 1}`.slice(-2));
    setCLabelEn('');
    setCLabelFa('');
    setCTaglineEn('');
    setCMaterialNote('');
    setCDescEn('');
    setCImage('/src/assets/images/gholamian_suits_studio_1796145653416.jpg');
    setCategoryEditorOpen(true);
  };

  const openEditCategory = (cat: AdminCategoryDto) => {
    setEditingCategoryId(cat.id);
    setCId(cat.id);
    setCChapter(cat.chapterNumber);
    setCLabelEn(cat.labelEn);
    setCLabelFa(cat.labelFa);
    setCTaglineEn(cat.taglineEn);
    setCMaterialNote(cat.materialNote);
    setCDescEn(cat.descriptionEn);
    setCImage(cat.showcaseImage);
    setCategoryEditorOpen(true);
  };

  const handleUploadCategoryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    try {
      const formData = new FormData();
      formData.append('images', files[0]);
      const res = await apiFetch<{ urls: string[] }>('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (res.urls[0]) setCImage(res.urls[0]);
      showToast('تصویر دسته‌بندی آپلود شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCategory(true);
    try {
      const body = {
        id: cId,
        chapterNumber: cChapter,
        labelEn: cLabelEn,
        labelFa: cLabelFa,
        taglineEn: cTaglineEn,
        descriptionEn: cDescEn,
        showcaseImage: cImage,
        materialNote: cMaterialNote,
      };
      if (editingCategoryId) {
        await apiFetch(`/api/admin/categories/${editingCategoryId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        showToast('دسته‌بندی بروزرسانی شد.');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        showToast('دسته‌بندی جدید ایجاد شد.');
      }
      setCategoryEditorOpen(false);
      await Promise.all([loadDashboardData(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره دسته‌بندی');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    try {
      await apiFetch(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
      setCatDeleteConfirmId(null);
      await Promise.all([loadDashboardData(), refreshCatalog()]);
      showToast('دسته‌بندی حذف شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'امکان حذف دسته‌بندی وجود ندارد');
    }
  };

  const handleAdjustStock = async (variantId: number, deltaQty: number, reason: string) => {
    try {
      await apiFetch('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({ variantId, deltaQty, reason }),
      });
      await Promise.all([loadDashboardData(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر موجودی');
    }
  };

  const handleOpenOrder = async (orderId: number) => {
    const detail = await apiFetch<AdminOrderDetail>(`/api/admin/orders/${orderId}`);
    setSelectedOrder(detail);
    setEditOrderStatus(detail.order.status);
    setEditPayStatus(detail.order.payment_status);
    setEditTracking(detail.order.tracking_code || '');
    setEditOrderNote('');
  };

  const handleSaveOrderUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingOrder(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        stockRestored?: boolean;
        restoredUnits?: number;
      }>(`/api/admin/orders/${selectedOrder.order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editOrderStatus,
          paymentStatus: editPayStatus,
          trackingCode: editTracking,
          noteFa: editOrderNote,
        }),
      });
      await Promise.all([
        handleOpenOrder(selectedOrder.order.id),
        loadDashboardData(),
        refreshCatalog(),
      ]);
      showToast(
        res.stockRestored
          ? `وضعیت سفارش بروزرسانی شد و ${toPersianDigits(res.restoredUnits || 0)} عدد کالا به انبار بازگشت.`
          : 'وضعیت سفارش بروزرسانی شد.'
      );
    } finally {
      setSavingOrder(false);
    }
  };

  const handleOpenCustomerDetail = async (userId: number) => {
    try {
      const detail = await apiFetch<CustomerDetailResponse>(`/api/admin/customers/${userId}`);
      setSelectedCustomer(detail);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت پرونده مشتری');
    }
  };

  const handleCreateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/discounts', {
        method: 'POST',
        body: JSON.stringify({
          code: discCode,
          percentOff: Number(discPercent),
          maxUses: Number(discMaxUses),
          minOrderToman: Number(discMinOrder),
        }),
      });
      setDiscCode('');
      await loadDashboardData();
      showToast('کد تخفیف ایجاد شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت کد تخفیف');
    }
  };

  const handleToggleDiscount = async (id: number, currentActive: number) => {
    await apiFetch(`/api/admin/discounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: currentActive === 0 }),
    });
    await loadDashboardData();
  };

  const handleOpenMessage = async (msg: ContactMessageDto) => {
    setSelectedMessage(msg);
    setEditMsgStatus(msg.status === 'new' && msg.is_read === 0 ? 'read' : msg.status);
    setEditMsgNote(msg.admin_note || '');
    if (msg.is_read === 0) {
      try {
        const res = await apiFetch<{ message: ContactMessageDto }>(
          `/api/admin/contact-messages/${msg.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              isRead: true,
              status: msg.status === 'new' ? 'read' : msg.status,
            }),
          }
        );
        setSelectedMessage(res.message);
        await loadDashboardData();
      } catch {
        // ignore optimistic read failure
      }
    }
  };

  const handleUpdateMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMessage) return;
    setSavingMsg(true);
    try {
      const res = await apiFetch<{ message: ContactMessageDto }>(
        `/api/admin/contact-messages/${selectedMessage.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: editMsgStatus,
            isRead: editMsgStatus !== 'new',
            adminNote: editMsgNote,
          }),
        }
      );
      setSelectedMessage(res.message);
      await loadDashboardData();
      showToast('وضعیت پیام بروزرسانی شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره پیام');
    } finally {
      setSavingMsg(false);
    }
  };

  const handleToggleMessageRead = async (msg: ContactMessageDto) => {
    try {
      const res = await apiFetch<{ message: ContactMessageDto }>(
        `/api/admin/contact-messages/${msg.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isRead: msg.is_read === 0 }),
        }
      );
      if (selectedMessage?.id === msg.id) {
        setSelectedMessage(res.message);
      }
      await loadDashboardData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت خواندن');
    }
  };

  const handleDeleteMessage = async (id: number) => {
    try {
      await apiFetch(`/api/admin/contact-messages/${id}`, { method: 'DELETE' });
      if (selectedMessage?.id === id) {
        setSelectedMessage(null);
      }
      await loadDashboardData();
      showToast('پیام حذف شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف پیام');
    }
  };

  const handleSaveContactSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContactSettings(true);
    try {
      const res = await apiFetch<{ contactInfo: StoreContactInfoDto }>(
        '/api/admin/contact-settings',
        {
          method: 'PUT',
          body: JSON.stringify(contactSettings),
        }
      );
      setContactSettings(res.contactInfo);
      showToast('اطلاعات تماس صفحه ارتباط با ما ذخیره شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات تماس');
    } finally {
      setSavingContactSettings(false);
    }
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      await apiDownloadBlob('/api/admin/system/backup', 'gholamian-backup.db');
      showToast('فایل پشتیبان SQLite با موفقیت دانلود شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دانلود بکاپ');
    } finally {
      setDownloadingBackup(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="min-h-screen pt-28 flex items-center justify-center bg-[#F4F0E8]">
        <p className="text-xs uppercase tracking-[0.2em] text-[#5C574F]">
          Loading Admin Console...
        </p>
      </div>
    );
  }

  // Gate 1: Unauthenticated Admin Access
  if (!statusInfo?.authenticated) {
    return (
      <div dir="rtl" className="font-persian min-h-screen pt-24 pb-16 px-4 bg-[#EAE5DC]">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: LUXURY_EASE }}
          className="max-w-md mx-auto bg-[#F4F0E8] border border-[#171614]/15 p-8 shadow-xl space-y-6"
        >
          <div className="border-b border-[#171614]/12 pb-4 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-[#171614]">
                {!statusInfo?.bootstrapped && !statusInfo?.envPasscodeConfigured
                  ? 'راه‌اندازی اولیه مدیر فروشگاه غلامیان'
                  : 'ورود به پنل مدیریت فروشگاه'}
              </h1>
              <p className="text-xs text-[#5C574F] mt-1">
                دسترسی محافظت‌شده مدیریت محصولات، انبار و سفارشات
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs underline text-[#5C574F] hover:text-[#171614] transition-colors cursor-pointer"
            >
              فروشگاه
            </button>
          </div>

          <ValidationShakeBanner message={authError} tone="error" />

          {!statusInfo?.bootstrapped && !statusInfo?.envPasscodeConfigured ? (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <p className="text-xs text-[#5C574F] leading-relaxed bg-[#EAE5DC] p-3 border border-[#171614]/10">
                هنوز هیچ مدیر فروشگاهی تعریف نشده است. اولین حساب مدیر را ثبت کنید؛ پس از ایجاد، این فرم به صورت خودکار قفل خواهد شد.
              </p>
              <div>
                <label htmlFor="admin-boot-name" className="block text-xs font-semibold mb-1">
                  نام مدیر *
                </label>
                <input
                  id="admin-boot-name"
                  type="text"
                  required
                  value={bootName}
                  onChange={(e) => setBootName(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="admin-boot-email" className="block text-xs font-semibold mb-1">
                  ایمیل مدیر *
                </label>
                <input
                  id="admin-boot-email"
                  type="email"
                  dir="ltr"
                  required
                  value={bootEmail}
                  onChange={(e) => setBootEmail(e.target.value)}
                  placeholder="admin@gholamian.ir"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm text-left"
                />
              </div>
              <div>
                <label htmlFor="admin-boot-password" className="block text-xs font-semibold mb-1">
                  رمز عبور (حداقل ۸ کاراکتر) *
                </label>
                <input
                  id="admin-boot-password"
                  type="password"
                  dir="ltr"
                  required
                  minLength={8}
                  value={bootPassword}
                  onChange={(e) => setBootPassword(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm text-left"
                />
              </div>
              <motion.button
                type="submit"
                disabled={authSubmitting}
                whileTap={{ scale: 0.985 }}
                className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>ثبت مدیر و ورود به داشبورد</span>
              </motion.button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              {statusInfo?.envPasscodeConfigured && (
                <div>
                  <label htmlFor="admin-login-passcode" className="block text-xs font-semibold mb-1">
                    کد عبور مدیر (ADMIN_PASSCODE)
                  </label>
                  <input
                    id="admin-login-passcode"
                    type="password"
                    dir="ltr"
                    value={loginPasscode}
                    onChange={(e) => setLoginPasscode(e.target.value)}
                    placeholder="Passcode"
                    className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm text-left"
                  />
                </div>
              )}

              {(!statusInfo?.envPasscodeConfigured || statusInfo?.bootstrapped) && (
                <>
                  <div>
                    <label htmlFor="admin-login-email" className="block text-xs font-semibold mb-1">
                      ایمیل مدیر
                    </label>
                    <input
                      id="admin-login-email"
                      type="email"
                      dir="ltr"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm text-left"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-login-password" className="block text-xs font-semibold mb-1">
                      رمز عبور
                    </label>
                    <input
                      id="admin-login-password"
                      type="password"
                      dir="ltr"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full bg-white border border-[#171614]/20 px-3 py-2.5 text-sm text-left"
                    />
                  </div>
                </>
              )}

              <motion.button
                type="submit"
                disabled={authSubmitting}
                whileTap={{ scale: 0.985 }}
                className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>ورود به پنل مدیریت</span>
              </motion.button>
            </form>
          )}
        </motion.div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge: number;
  }> = [
    { id: 'overview', label: 'نمای کلی و آمار', icon: LayoutDashboard, badge: 0 },
    { id: 'products', label: 'محصولات و تنوع‌ها', icon: Package, badge: 0 },
    { id: 'categories', label: 'مدیریت دسته‌بندی‌ها', icon: FolderTree, badge: 0 },
    { id: 'inventory', label: 'انبار و گردش کالا', icon: Boxes, badge: overview?.metrics.lowStockCount || 0 },
    { id: 'orders', label: 'سفارشات و بسته‌بندی', icon: ShoppingBag, badge: overview?.metrics.pendingOrders || 0 },
    { id: 'customers', label: 'مشتریان', icon: Users, badge: 0 },
    { id: 'payments', label: 'تراکنش‌های پرداخت', icon: CreditCard, badge: 0 },
    { id: 'discounts', label: 'کدهای تخفیف', icon: Tag, badge: 0 },
    { id: 'messages', label: 'پیام‌های مشتریان', icon: MessageSquare, badge: unreadMessagesCount },
    { id: 'settings', label: 'تنظیمات و سلامت سیستم', icon: Settings, badge: 0 },
  ];

  const currentTabTitle = navItems.find((n) => n.id === tab)?.label || '';

  return (
    <div dir="rtl" className="font-persian min-h-screen bg-[#EAE5DC] text-[#171614] flex flex-col lg:flex-row">
      {/* Sidebar Navigation (Hidden when printing packing slip) */}
      <aside className="print:hidden w-full lg:w-[260px] bg-[#171614] text-[#F4F0E8] p-6 flex flex-col justify-between shrink-0">
        <div>
          <div className="pb-6 border-b border-white/12 flex items-center justify-between">
            <div>
              <p className="font-display tracking-[0.2em] text-sm font-bold">GHOLAMIAN</p>
              <p className="text-xs text-[#EAE5DC]/65 mt-1">پنل مدیریت فروشگاه</p>
            </div>
          </div>

          <nav className="mt-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-[#171614]' : 'text-[#EAE5DC]/80 hover:bg-white/10'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-tab-active"
                      transition={{ duration: 0.26, ease: LUXURY_EASE }}
                      className="absolute inset-0 bg-[#F4F0E8]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        active ? 'bg-[#171614] text-[#F4F0E8]' : 'bg-[#8B7152] text-[#F4F0E8]'
                      }`}
                    >
                      {toPersianDigits(item.badge)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-white/12 space-y-2 mt-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-2 px-3 border border-white/25 text-xs font-semibold hover:bg-white/10 cursor-pointer"
          >
            مشاهده ویترین فروشگاه
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              await fetchAdminStatus();
            }}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs text-red-300 hover:bg-red-500/15 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج مدیر</span>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 print:hidden">
        <header className="h-16 bg-[#F4F0E8] border-b border-[#171614]/12 px-6 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#5C574F]">
            <span>مدیریت غلامیان</span>
            <span>/</span>
            <strong className="text-[#171614]">{currentTabTitle}</strong>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#5C574F] hidden sm:inline">
              {statusInfo.adminUser?.fullName}
            </span>
            {tab === 'categories' ? (
              <button
                type="button"
                onClick={openCreateCategory}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#171614] text-[#F4F0E8] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>دسته‌بندی جدید</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#171614] text-[#F4F0E8] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>محصول جدید</span>
              </button>
            )}
          </div>
        </header>

        <div className="p-6 md:p-8 max-w-[1320px] mx-auto space-y-8">
          <AnimatePresence mode="wait" initial={false}>
            {/* 1. OVERVIEW TAB */}
            {tab === 'overview' && overview && (
              <motion.div
                key="admin-tab-overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-8"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {[
                    {
                      label: 'کل درآمد تایید شده',
                      numericVal: overview.metrics.totalRevenueToman,
                      formatter: (v: number) => formatToman(v),
                    },
                    {
                      label: 'تعداد اقلام فروخته‌شده',
                      numericVal: overview.metrics.totalSalesUnits,
                      formatter: (v: number) => `${toPersianDigits(v)} عدد`,
                    },
                    {
                      label: 'کل سفارشات',
                      numericVal: overview.metrics.totalOrders,
                      formatter: (v: number) => toPersianDigits(v),
                    },
                    {
                      label: 'سفارشات در انتظار',
                      numericVal: overview.metrics.pendingOrders,
                      formatter: (v: number) => toPersianDigits(v),
                    },
                    {
                      label: 'هشدار کمبود موجودی',
                      numericVal: overview.metrics.lowStockCount,
                      formatter: (v: number) => `${toPersianDigits(v)} تنوع`,
                    },
                  ].map((stat, sIdx) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.26, delay: sIdx * 0.04, ease: SOFT_EASE }}
                      className="bg-[#F4F0E8] border border-[#171614]/12 p-5 hover:border-[#171614]/30 hover:-translate-y-0.5 transition-[transform,border-color] duration-200"
                    >
                      <p className="text-xs text-[#5C574F]">{stat.label}</p>
                      <p className="text-lg font-bold text-[#171614] tabular-nums mt-2">
                        <AnimatedCounter value={stat.numericVal} formatter={stat.formatter} />
                      </p>
                    </motion.div>
                  ))}
                </div>

                {/* Operational Health Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171614]">نسبت سفارشات پرداخت‌شده</span>
                      <span className="tabular-nums text-[#5C574F]">
                        {toPersianDigits(overview.metrics.paidOrders)} از{' '}
                        {toPersianDigits(overview.metrics.totalOrders)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#171614]/10 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{
                          scaleX:
                            overview.metrics.totalOrders > 0
                              ? Math.min(1, overview.metrics.paidOrders / overview.metrics.totalOrders)
                              : 0,
                        }}
                        transition={{ duration: 0.7, ease: LUXURY_EASE }}
                        className="h-full w-full bg-[#171614] origin-right"
                      />
                    </div>
                  </div>
                  <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171614]">وضعیت سلامت موجودی انبار</span>
                      <span className="tabular-nums text-[#5C574F]">
                        {toPersianDigits(overview.metrics.lowStockCount)} تنوع نیازمند شارژ
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#171614]/10 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{
                          scaleX: Math.max(
                            0.12,
                            1 -
                              overview.metrics.lowStockCount /
                                Math.max(1, adminProducts.reduce((acc, p) => acc + p.variants.length, 0))
                          ),
                        }}
                        transition={{ duration: 0.7, ease: LUXURY_EASE }}
                        className="h-full w-full bg-[#8B7152] origin-right"
                      />
                    </div>
                  </div>
                </div>

                {/* System & Payment Readiness Banner */}
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-[#171614] shrink-0" />
                    <div>
                      <p className="text-sm font-bold">
                        وضعیت درگاه زرین‌پال:{' '}
                        {statusInfo.zarinpalConfigured ? (
                          <span className="text-[#2C5E3B]">
                            متصل {statusInfo.zarinpalSandbox ? '(حالت سندباکس)' : '(حالت عملیاتی)'}
                          </span>
                        ) : (
                          <span className="text-[#D97706]">پیکربندی نشده</span>
                        )}
                      </p>
                      <p className="text-xs text-[#5C574F] mt-0.5">
                        {systemHealth?.env.warnings.length
                          ? `${toPersianDigits(systemHealth.env.warnings.length)} مورد پیکربندی محیطی نیازمند توجه در بخش تنظیمات سیستم`
                          : 'تمام تنظیمات محیطی سرور تکمیل است.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="px-4 py-2 border border-[#171614]/25 text-xs font-semibold hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer shrink-0"
                  >
                    بررسی سلامت سیستم و بکاپ
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Low Stock Alerts */}
                  <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-sm font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                        محصولات با موجودی کم
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('inventory')}
                        className="text-xs underline cursor-pointer"
                      >
                        مدیریت انبار
                      </button>
                    </div>
                    {overview.lowStockVariants.length === 0 ? (
                      <p className="text-xs text-[#5C574F] py-4">
                        تمام تنوع‌های کالایی موجودی کافی دارند.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#171614]/10 text-xs">
                        {overview.lowStockVariants.map((v) => (
                          <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold">{v.name_fa}</p>
                              <p className="text-[#5C574F]">
                                سایز {v.size} · رنگ {v.color_name_fa}
                              </p>
                            </div>
                            <span className="font-bold text-[#9B2C2C] tabular-nums">
                              {toPersianDigits(v.stock_qty)} عدد
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Transactions */}
                  <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-sm font-bold">تراکنش‌های اخیر</h2>
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="text-xs underline cursor-pointer"
                      >
                        دفتر کل پرداخت‌ها
                      </button>
                    </div>
                    {overview.recentTransactions.length === 0 ? (
                      <p className="text-xs text-[#5C574F] py-4">
                        هنوز تراکنش پرداختی ثبت نشده است.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#171614]/10 text-xs">
                        {overview.recentTransactions.map((tx) => (
                          <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold">
                                سفارش <span dir="ltr">#{tx.order_number}</span> — {tx.customer_name}
                              </p>
                              <p className="text-[#5C574F]">
                                وضعیت: {tx.status} {tx.ref_id ? `· مرجع: ${tx.ref_id}` : ''}
                              </p>
                            </div>
                            <span className="font-bold tabular-nums">
                              {formatToman(tx.amount_toman)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 2 & 3. PRODUCTS & INLINE VARIANT MANAGER TAB */}
            {tab === 'products' && (
              <motion.div
                key="admin-tab-products"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-6"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 divide-y divide-[#171614]/12">
                  {adminProducts.map((p) => {
                    const isExpanded = expandedVariantProdId === p.id;
                    return (
                      <div key={p.id} className="p-4 md:p-5 space-y-4">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <img
                              src={p.imageUrl}
                              alt={p.nameFa}
                              className="w-12 h-12 object-cover bg-[#DFD8CC] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-[#171614]">{p.nameFa}</p>
                              <p className="text-xs text-[#5C574F] truncate" dir="ltr">
                                {p.nameEn}
                              </p>
                              <p className="text-[11px] text-[#5C574F] mt-0.5">
                                {p.subTypeFa} · {toPersianDigits(p.variants.length)} تنوع · یادداشت: {p.stockNoteFa}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <div className="tabular-nums text-left pl-2">
                              <span className="font-bold block">
                                {formatToman(p.effectivePriceToman)}
                              </span>
                              {p.discountPriceToman && (
                                <span className="line-through text-[#5C574F]">
                                  {formatToman(p.priceToman)}
                                </span>
                              )}
                            </div>

                            <span className="font-bold tabular-nums px-2.5 py-1 bg-[#EAE5DC] border border-[#171614]/10">
                              {toPersianDigits(p.totalStock)} عدد
                            </span>

                            <button
                              type="button"
                              onClick={() => handleToggleProductFlags(p, { isActive: !p.isActive })}
                              className={`px-2.5 py-1 border text-[11px] font-semibold cursor-pointer ${
                                p.isActive
                                  ? 'bg-[#2C5E3B]/10 border-[#2C5E3B]/30 text-[#2C5E3B]'
                                  : 'bg-neutral-200 border-neutral-300 text-neutral-600'
                              }`}
                            >
                              {p.isActive ? 'فعال' : 'غیرفعال'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleProductFlags(p, { isFeatured: !p.isFeatured })}
                              className={`px-2.5 py-1 border text-[11px] font-semibold cursor-pointer ${
                                p.isFeatured
                                  ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                                  : 'border-[#171614]/20 text-[#5C574F]'
                              }`}
                            >
                              {p.isFeatured ? 'منتخب صفحه اول' : 'عادی'}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVariantProdId(isExpanded ? null : p.id)
                              }
                              className={`px-2.5 py-1 border text-[11px] font-semibold cursor-pointer ${
                                isExpanded
                                  ? 'bg-[#8B7152] text-white border-[#8B7152]'
                                  : 'border-[#171614]/20 hover:border-[#171614]'
                              }`}
                            >
                              {isExpanded ? 'بستن تنوع‌ها' : 'مدیریت سایز و رنگ'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              aria-label={`ویرایش محصول ${p.nameFa}`}
                              className="p-1.5 border border-[#171614]/20 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
                              title="ویرایش محصول و تصاویر"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveProduct(p.id)}
                              aria-label={`بایگانی محصول ${p.nameFa}`}
                              className="p-1.5 border border-[#9B2C2C]/30 text-[#9B2C2C] hover:bg-[#9B2C2C] hover:text-white cursor-pointer"
                              title="بایگانی محصول"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Expanded Variant Editor Matrix */}
                        {isExpanded && (
                          <div className="bg-[#EAE5DC]/75 border border-[#171614]/12 p-4 space-y-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-bold text-[#171614]">
                                تنوع‌های سایز و رنگ ({p.nameFa})
                              </p>
                              <span className="text-[11px] text-[#5C574F]">
                                امکان ویرایش سایز، رنگ، موجودی، آستانه هشدار و فعال/غیرفعال‌سازی
                              </span>
                            </div>

                            <div className="divide-y divide-[#171614]/10 bg-[#F4F0E8] border border-[#171614]/10">
                              {p.variants.map((v) =>
                                editingVariantId === v.id ? (
                                  <form
                                    key={v.id}
                                    onSubmit={handleSaveVariantEdit}
                                    className="p-3 grid grid-cols-2 sm:grid-cols-7 gap-2 items-center bg-white"
                                  >
                                    <input
                                      type="text"
                                      required
                                      aria-label="سایز تنوع"
                                      value={editVarSize}
                                      onChange={(e) => setEditVarSize(e.target.value)}
                                      placeholder="سایز"
                                      className="border border-[#171614]/25 px-2 py-1.5"
                                    />
                                    <input
                                      type="text"
                                      required
                                      aria-label="نام رنگ تنوع"
                                      value={editVarColor}
                                      onChange={(e) => setEditVarColor(e.target.value)}
                                      placeholder="رنگ"
                                      className="border border-[#171614]/25 px-2 py-1.5"
                                    />
                                    <input
                                      type="color"
                                      aria-label="کد رنگ تنوع"
                                      value={editVarHex}
                                      onChange={(e) => setEditVarHex(e.target.value)}
                                      className="w-full h-8 border border-[#171614]/25"
                                    />
                                    <input
                                      type="number"
                                      min={0}
                                      aria-label="موجودی تنوع"
                                      value={editVarStock}
                                      onChange={(e) => setEditVarStock(e.target.value)}
                                      placeholder="موجودی"
                                      className="border border-[#171614]/25 px-2 py-1.5"
                                    />
                                    <input
                                      type="number"
                                      min={1}
                                      aria-label="آستانه هشدار موجودی"
                                      value={editVarThreshold}
                                      onChange={(e) => setEditVarThreshold(e.target.value)}
                                      placeholder="آستانه هشدار"
                                      className="border border-[#171614]/25 px-2 py-1.5"
                                    />
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={editVarActive}
                                        onChange={(e) => setEditVarActive(e.target.checked)}
                                      />
                                      <span>فعال</span>
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="submit"
                                        disabled={savingVariant}
                                        className="px-2.5 py-1.5 bg-[#171614] text-[#F4F0E8] font-semibold cursor-pointer"
                                      >
                                        ذخیره
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingVariantId(null)}
                                        className="px-2 py-1.5 border border-[#171614]/25 cursor-pointer"
                                      >
                                        لغو
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <div
                                    key={v.id}
                                    className="p-3 flex flex-wrap items-center justify-between gap-3"
                                  >
                                    <div className="flex flex-wrap items-center gap-3">
                                      <span className="font-mono text-[11px] text-[#5C574F]" dir="ltr">
                                        {v.sku}
                                      </span>
                                      <span className="font-bold">سایز {v.size}</span>
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className="w-3 h-3 rounded-full border border-[#171614]/30"
                                          style={{ backgroundColor: v.colorHex }}
                                        />
                                        {v.colorNameFa}
                                      </span>
                                      <span
                                        className={`font-bold tabular-nums ${
                                          v.stockQty <= v.lowStockThreshold
                                            ? 'text-[#9B2C2C]'
                                            : 'text-[#171614]'
                                        }`}
                                      >
                                        موجودی: {toPersianDigits(v.stockQty)} (آستانه {toPersianDigits(v.lowStockThreshold)})
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleQuickToggleVariantActive(v)}
                                        className={`px-2 py-1 border text-[11px] cursor-pointer ${
                                          v.isActive
                                            ? 'bg-[#2C5E3B]/10 border-[#2C5E3B]/30 text-[#2C5E3B]'
                                            : 'bg-neutral-200 border-neutral-300 text-neutral-600'
                                        }`}
                                      >
                                        {v.isActive ? 'فعال' : 'غیرفعال'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => startEditVariant(v)}
                                        className="px-2.5 py-1 border border-[#171614]/25 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
                                      >
                                        ویرایش تنوع
                                      </button>
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* 4. CATEGORIES MANAGEMENT TAB */}
            {tab === 'categories' && (
              <motion.div
                key="admin-tab-categories"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {adminCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="bg-[#F4F0E8] border border-[#171614]/12 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-[16/9] bg-[#DFD8CC] overflow-hidden relative">
                          <img
                            src={cat.showcaseImage}
                            alt={cat.labelEn}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-3 left-3 bg-[#171614] text-[#F4F0E8] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">
                            Chapter {cat.chapterNumber}
                          </span>
                        </div>
                        <div className="p-5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-bold text-[#171614]">{cat.labelFa}</h3>
                            <span className="font-mono text-[#5C574F]" dir="ltr">
                              {cat.labelEn}
                            </span>
                          </div>
                          <p className="text-[#5C574F] line-clamp-2" dir="ltr">
                            {cat.taglineEn || cat.descriptionEn}
                          </p>
                          <p className="text-[11px] font-semibold text-[#8B7152] tabular-nums">
                            {toPersianDigits(cat.productCount)} محصول متصل · شناسه:{' '}
                            <span dir="ltr">{cat.id}</span>
                          </p>
                        </div>
                      </div>

                      <div className="px-5 py-3.5 border-t border-[#171614]/10 bg-[#EAE5DC]/50 flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#171614]/25 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer font-semibold"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>ویرایش</span>
                        </button>

                        {catDeleteConfirmId === cat.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="px-2.5 py-1 bg-[#9B2C2C] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              تایید حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatDeleteConfirmId(null)}
                              className="px-2 py-1 border border-[#171614]/20 text-[11px] cursor-pointer"
                            >
                              انصراف
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCatDeleteConfirmId(cat.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#9B2C2C]/30 text-[#9B2C2C] hover:bg-[#9B2C2C] hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* 5. INVENTORY TAB */}
            {tab === 'inventory' && (
              <motion.div
                key="admin-tab-inventory"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-8"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5">
                  <h2 className="text-sm font-bold mb-4">موجودی به تفکیک سایز و رنگ</h2>
                  <table className="hidden md:table w-full text-right text-xs">
                    <thead className="bg-[#EAE5DC] border-b border-[#171614]/12 text-[#5C574F]">
                      <tr>
                        <th className="py-2.5 px-3">محصول</th>
                        <th className="py-2.5 px-3">SKU</th>
                        <th className="py-2.5 px-3">سایز</th>
                        <th className="py-2.5 px-3">رنگ</th>
                        <th className="py-2.5 px-3">وضعیت</th>
                        <th className="py-2.5 px-3">موجودی فعلی</th>
                        <th className="py-2.5 px-3">تغییر دستی</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#171614]/10">
                      {adminProducts.flatMap((prod) =>
                        prod.variants.map((v) => (
                          <tr key={v.id}>
                            <td className="py-2.5 px-3 font-semibold">{prod.nameFa}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px]" dir="ltr">
                              {v.sku}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{v.size}</td>
                            <td className="py-2.5 px-3">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="w-3 h-3 rounded-full border border-[#171614]/30"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                                {v.colorNameFa}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`text-[11px] font-semibold ${
                                  v.isActive ? 'text-[#2C5E3B]' : 'text-[#9B2C2C]'
                                }`}
                              >
                                {v.isActive ? 'فعال' : 'غیرفعال'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums font-bold">
                              <span
                                className={
                                  v.stockQty <= v.lowStockThreshold
                                    ? 'text-[#9B2C2C]'
                                    : 'text-[#171614]'
                                }
                              >
                                {toPersianDigits(v.stockQty)} عدد
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAdjustStock(v.id, 1, 'افزایش دستی انبار')
                                  }
                                  className="px-2 py-1 border border-[#171614]/25 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
                                >
                                  +۱
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAdjustStock(v.id, 5, 'شارژ انبار (+۵)')
                                  }
                                  className="px-2 py-1 border border-[#171614]/25 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
                                >
                                  +۵
                                </button>
                                <button
                                  type="button"
                                  disabled={v.stockQty <= 0}
                                  onClick={() =>
                                    handleAdjustStock(v.id, -1, 'کاهش دستی انبار')
                                  }
                                  className="px-2 py-1 border border-[#171614]/25 hover:bg-[#9B2C2C] hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  -۱
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>

                  {/* Mobile Inventory Cards */}
                  <div className="md:hidden divide-y divide-[#171614]/10 text-xs">
                    {adminProducts.flatMap((prod) =>
                      prod.variants.map((v) => (
                        <div key={v.id} className="py-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#171614]">{prod.nameFa}</p>
                              <p className="text-[#5C574F] font-mono text-[11px]" dir="ltr">
                                {v.sku}
                              </p>
                            </div>
                            <span
                              className={`font-bold tabular-nums shrink-0 ${
                                v.stockQty <= v.lowStockThreshold
                                  ? 'text-[#9B2C2C]'
                                  : 'text-[#171614]'
                              }`}
                            >
                              {toPersianDigits(v.stockQty)} عدد
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#5C574F]">
                              <span>سایز {v.size}</span>
                              <span>·</span>
                              <span>{v.colorNameFa}</span>
                            </span>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(v.id, 1, 'افزایش دستی انبار')}
                                className="px-2 py-1 border border-[#171614]/25 cursor-pointer"
                              >
                                +۱
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(v.id, 5, 'شارژ انبار (+۵)')}
                                className="px-2 py-1 border border-[#171614]/25 cursor-pointer"
                              >
                                +۵
                              </button>
                              <button
                                type="button"
                                disabled={v.stockQty <= 0}
                                onClick={() => handleAdjustStock(v.id, -1, 'کاهش دستی انبار')}
                                className="px-2 py-1 border border-[#171614]/25 disabled:opacity-35 cursor-pointer"
                              >
                                -۱
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Add Variant Quick Panel */}
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5">
                  <h3 className="text-sm font-bold mb-3">افزودن سایز و رنگ جدید به محصول</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                    <select
                      aria-label="انتخاب محصول برای افزودن تنوع"
                      value={variantTargetProdId}
                      onChange={(e) => setVariantTargetProdId(e.target.value)}
                      className="sm:col-span-2 lg:col-span-2 w-full min-w-0 bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                    >
                      {adminProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nameFa}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      aria-label="سایز جدید"
                      value={newVarSize}
                      onChange={(e) => setNewVarSize(e.target.value)}
                      placeholder="سایز"
                      className="min-w-0 bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2 min-w-0">
                      <input
                        type="text"
                        aria-label="نام رنگ جدید"
                        value={newVarColor}
                        onChange={(e) => setNewVarColor(e.target.value)}
                        placeholder="نام رنگ"
                        className="flex-1 min-w-0 bg-[#EAE5DC]/60 border border-[#171614]/20 px-2 py-2 text-xs"
                      />
                      <input
                        type="color"
                        aria-label="انتخاب رنگ جدید"
                        value={newVarHex}
                        onChange={(e) => setNewVarHex(e.target.value)}
                        className="w-9 h-9 shrink-0 border border-[#171614]/20 cursor-pointer"
                      />
                    </div>
                    <div className="flex gap-2 min-w-0">
                      <input
                        type="number"
                        min={0}
                        aria-label="تعداد موجودی اولیه"
                        value={newVarStock}
                        onChange={(e) => setNewVarStock(e.target.value)}
                        placeholder="تعداد"
                        className="w-20 min-w-0 bg-[#EAE5DC]/60 border border-[#171614]/20 px-2 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (variantTargetProdId) handleAddVariantToExisting(variantTargetProdId);
                        }}
                        className="px-4 py-2 bg-[#171614] text-[#F4F0E8] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        افزودن
                      </button>
                    </div>
                  </div>
                </div>

                {/* Searchable + Paginated Inventory Movements Ledger */}
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-sm font-bold">تاریخچه گردش انبار</h3>
                    <div className="relative w-full sm:w-72">
                      <Search className="w-3.5 h-3.5 text-[#5C574F] absolute right-3 top-2.5" />
                      <input
                        type="text"
                        aria-label="جستجو در تاریخچه گردش انبار"
                        value={movSearch}
                        onChange={(e) => {
                          setMovSearch(e.target.value);
                          setMovPage(1);
                        }}
                        placeholder="جستجو در نام محصول، SKU، علت یا مرجع..."
                        className="w-full bg-white border border-[#171614]/20 pr-8 pl-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <table className="hidden md:table w-full text-right text-xs">
                    <thead className="bg-[#EAE5DC] border-b border-[#171614]/12 text-[#5C574F]">
                      <tr>
                        <th className="py-2 px-3">تاریخ</th>
                        <th className="py-2 px-3">محصول و تنوع</th>
                        <th className="py-2 px-3">تغییر</th>
                        <th className="py-2 px-3">موجودی جدید</th>
                        <th className="py-2 px-3">علت / مرجع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#171614]/10">
                      {movements.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 text-[#5C574F] tabular-nums">
                            {new Date(m.created_at).toLocaleDateString('fa-IR')}
                          </td>
                          <td className="py-2 px-3">
                            {m.name_fa} ({m.size} · {m.color_name_fa})
                          </td>
                          <td
                            className={`py-2 px-3 font-bold tabular-nums ${
                              m.delta_qty > 0 ? 'text-[#2C5E3B]' : 'text-[#9B2C2C]'
                            }`}
                            dir="ltr"
                          >
                            {m.delta_qty > 0 ? `+${m.delta_qty}` : m.delta_qty}
                          </td>
                          <td className="py-2 px-3 tabular-nums font-semibold">
                            {toPersianDigits(m.new_qty)}
                          </td>
                          <td className="py-2 px-3 text-[#5C574F]">
                            {m.reason} {m.reference_id ? `(${m.reference_id})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {movTotalPages > 1 && (
                    <div className="flex items-center justify-between pt-3 border-t border-[#171614]/10 text-xs">
                      <span className="text-[#5C574F] tabular-nums">
                        صفحه {toPersianDigits(movPage)} از {toPersianDigits(movTotalPages)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={movPage <= 1}
                          onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                        >
                          قبلی
                        </button>
                        <button
                          type="button"
                          disabled={movPage >= movTotalPages}
                          onClick={() => setMovPage((p) => Math.min(movTotalPages, p + 1))}
                          className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                        >
                          بعدی
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* 6. ORDERS TAB */}
            {tab === 'orders' && (
              <motion.div
                key="admin-tab-orders"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-6"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-4 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#5C574F] absolute right-3 top-2.5" />
                    <input
                      type="text"
                      aria-label="جستجوی سفارشات"
                      value={orderSearch}
                      onChange={(e) => {
                        setOrderSearch(e.target.value);
                        setOrderPage(1);
                      }}
                      placeholder="جستجو با کد سفارش، نام مشتری، ایمیل یا موبایل..."
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 pr-9 pl-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    aria-label="فیلتر وضعیت سفارش"
                    value={orderStatusFilter}
                    onChange={(e) => {
                      setOrderStatusFilter(e.target.value);
                      setOrderPage(1);
                    }}
                    className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                  >
                    <option value="all">همه وضعیت‌ها</option>
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelFa}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-[#F4F0E8] border border-[#171614]/12 flex flex-col justify-between">
                    <div>
                      <table className="hidden xl:table w-full text-right text-xs">
                        <thead className="bg-[#EAE5DC] border-b border-[#171614]/12 text-[#5C574F]">
                          <tr>
                            <th className="py-3 px-3">شماره سفارش</th>
                            <th className="py-3 px-3">مشتری</th>
                            <th className="py-3 px-3">مبلغ</th>
                            <th className="py-3 px-3">وضعیت</th>
                            <th className="py-3 px-3">پرداخت</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#171614]/10">
                          {orders.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-[#5C574F]">
                                سفارشی مطابق فیلتر یافت نشد.
                              </td>
                            </tr>
                          ) : (
                            orders.map((o) => (
                              <tr
                                key={o.id}
                                onClick={() => handleOpenOrder(o.id)}
                                className={`cursor-pointer hover:bg-[#EAE5DC]/60 transition-colors ${
                                  selectedOrder?.order.id === o.id ? 'bg-[#EAE5DC]' : ''
                                }`}
                              >
                                <td className="py-3 px-3 font-bold tabular-nums" dir="ltr">
                                  #{o.order_number}
                                </td>
                                <td className="py-3 px-3">
                                  <p className="font-semibold">{o.customer_name}</p>
                                  <p className="text-[#5C574F]" dir="ltr">
                                    {o.customer_phone}
                                  </p>
                                </td>
                                <td className="py-3 px-3 tabular-nums font-bold">
                                  {formatToman(o.total_toman)}
                                </td>
                                <td className="py-3 px-3">{o.status}</td>
                                <td className="py-3 px-3">{o.payment_status}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>

                      <div className="xl:hidden divide-y divide-[#171614]/10 text-xs">
                        {orders.length === 0 ? (
                          <p className="py-8 text-center text-[#5C574F]">
                            سفارشی مطابق فیلتر یافت نشد.
                          </p>
                        ) : (
                          orders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => handleOpenOrder(o.id)}
                              className={`w-full text-right p-4 space-y-2 hover:bg-[#EAE5DC]/60 transition-colors cursor-pointer block ${
                                selectedOrder?.order.id === o.id ? 'bg-[#EAE5DC]' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold tabular-nums" dir="ltr">
                                  #{o.order_number}
                                </span>
                                <span className="tabular-nums font-bold">
                                  {formatToman(o.total_toman)}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[#5C574F]">
                                <span>
                                  {o.customer_name} · <span dir="ltr">{o.customer_phone}</span>
                                </span>
                                <span>
                                  {o.status} / {o.payment_status}
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {orderTotalPages > 1 && (
                      <div className="p-3 border-t border-[#171614]/12 flex items-center justify-between text-xs">
                        <span className="text-[#5C574F] tabular-nums">
                          صفحه {toPersianDigits(orderPage)} از {toPersianDigits(orderTotalPages)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={orderPage <= 1}
                            onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                          >
                            قبلی
                          </button>
                          <button
                            type="button"
                            disabled={orderPage >= orderTotalPages}
                            onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                            className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                          >
                            بعدی
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Selected Order Detail & Printable Packing Slip */}
                  <div className="lg:col-span-5 bg-[#F4F0E8] border border-[#171614]/12 p-5">
                    {!selectedOrder ? (
                      <p className="text-xs text-[#5C574F] py-12 text-center">
                        برای مشاهده جزئیات، تغییر وضعیت یا چاپ برگه بسته‌بندی، روی یک سفارش کلیک کنید.
                      </p>
                    ) : (
                      <div className="space-y-5 text-xs">
                        <div className="border-b border-[#171614]/12 pb-3 flex items-center justify-between gap-2">
                          <div>
                            <strong className="text-sm" dir="ltr">
                              #{selectedOrder.order.order_number}
                            </strong>
                            <p className="text-[#5C574F] mt-0.5">
                              {new Date(selectedOrder.order.created_at).toLocaleDateString('fa-IR')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPackingSlipOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors font-semibold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>چاپ برگه بسته‌بندی</span>
                          </button>
                        </div>

                        <div className="space-y-1 bg-[#EAE5DC]/60 p-3">
                          <p>
                            مشتری: <strong>{selectedOrder.order.customer_name}</strong> (
                            <span dir="ltr">{selectedOrder.order.customer_phone}</span>)
                          </p>
                          {selectedOrder.order.customer_email && (
                            <p>
                              ایمیل: <span dir="ltr">{selectedOrder.order.customer_email}</span>
                            </p>
                          )}
                          <p>
                            آدرس: {selectedOrder.order.shipping_province}،{' '}
                            {selectedOrder.order.shipping_city}،{' '}
                            {selectedOrder.order.shipping_address}
                            {selectedOrder.order.postal_code
                              ? ` (کد پستی: ${selectedOrder.order.postal_code})`
                              : ''}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <p className="font-bold">اقلام سفارش:</p>
                          {selectedOrder.items.map((item) => (
                            <div key={item.id} className="flex justify-between">
                              <span>
                                {item.product_name_fa} ({item.size} · {item.color_name_fa}) ×{' '}
                                {toPersianDigits(item.quantity)}
                              </span>
                              <span className="tabular-nums font-semibold">
                                {formatToman(item.line_total_toman)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <form
                          onSubmit={handleSaveOrderUpdate}
                          className="space-y-3 pt-3 border-t border-[#171614]/12"
                        >
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="admin-order-status" className="block font-semibold mb-1">
                                وضعیت سفارش
                              </label>
                              <select
                                id="admin-order-status"
                                value={editOrderStatus}
                                onChange={(e) => setEditOrderStatus(e.target.value)}
                                className="w-full bg-white border border-[#171614]/20 px-2 py-2"
                              >
                                {STATUS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.labelFa}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label htmlFor="admin-order-pay-status" className="block font-semibold mb-1">
                                وضعیت پرداخت
                              </label>
                              <select
                                id="admin-order-pay-status"
                                value={editPayStatus}
                                onChange={(e) => setEditPayStatus(e.target.value)}
                                className="w-full bg-white border border-[#171614]/20 px-2 py-2"
                              >
                                <option value="pending">در انتظار</option>
                                <option value="paid">پرداخت شده</option>
                                <option value="failed">ناموفق</option>
                                <option value="refunded">مسترد شده</option>
                              </select>
                            </div>
                          </div>

                          {(editOrderStatus === 'cancelled' || editOrderStatus === 'refunded') && (
                            <p className="text-[11px] bg-[#EAE5DC] border border-[#8B7152]/35 text-[#8B7152] p-2">
                              با ثبت وضعیت لغو یا مسترد، موجودی اقلام این سفارش به‌صورت خودکار و یک‌باره به انبار بازگردانده می‌شود.
                            </p>
                          )}

                          <div>
                            <label htmlFor="admin-order-tracking" className="block font-semibold mb-1">
                              کد رهگیری پستی
                            </label>
                            <input
                              id="admin-order-tracking"
                              type="text"
                              dir="ltr"
                              value={editTracking}
                              onChange={(e) => setEditTracking(e.target.value)}
                              placeholder="مثلاً 19485000123456"
                              className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                            />
                          </div>
                          <div>
                            <label htmlFor="admin-order-note" className="block font-semibold mb-1">
                              یادداشت تاریخچه
                            </label>
                            <input
                              id="admin-order-note"
                              type="text"
                              value={editOrderNote}
                              onChange={(e) => setEditOrderNote(e.target.value)}
                              placeholder="توضیح اختیاری برای ثبت در سوابق"
                              className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                            />
                          </div>
                          <motion.button
                            type="submit"
                            disabled={savingOrder}
                            whileTap={{ scale: 0.985 }}
                            className="w-full py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                          >
                            {savingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>ذخیره تغییرات سفارش</span>
                          </motion.button>
                        </form>

                        <div className="space-y-1.5 pt-3 border-t border-[#171614]/12">
                          <p className="font-bold">تاریخچه سفارش:</p>
                          {selectedOrder.history.map((h) => (
                            <p key={h.id} className="text-[#5C574F]">
                              {new Date(h.created_at).toLocaleDateString('fa-IR')} — {h.note_fa}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 7. CUSTOMERS DIRECTORY TAB */}
            {tab === 'customers' && (
              <motion.div
                key="admin-tab-customers"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-6"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-4 flex items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#5C574F] absolute right-3 top-2.5" />
                    <input
                      type="text"
                      aria-label="جستجوی مشتریان"
                      value={custSearch}
                      onChange={(e) => {
                        setCustSearch(e.target.value);
                        setCustPage(1);
                      }}
                      placeholder="جستجو در نام، ایمیل یا موبایل مشتریان..."
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 pr-9 pl-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-[#F4F0E8] border border-[#171614]/12">
                    <table className="hidden md:table w-full text-right text-xs">
                      <thead className="bg-[#EAE5DC] border-b border-[#171614]/12 text-[#5C574F]">
                        <tr>
                          <th className="py-3 px-4">مشتری</th>
                          <th className="py-3 px-4">تماس</th>
                          <th className="py-3 px-4">سفارشات</th>
                          <th className="py-3 px-4">مجموع خرید تایید شده</th>
                          <th className="py-3 px-4">تاریخ عضویت</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#171614]/10">
                        {customers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-[#5C574F]">
                              مشتری ثبت‌نام‌شده‌ای یافت نشد.
                            </td>
                          </tr>
                        ) : (
                          customers.map((c) => (
                            <tr
                              key={c.id}
                              onClick={() => handleOpenCustomerDetail(c.id)}
                              className={`cursor-pointer hover:bg-[#EAE5DC]/60 transition-colors ${
                                selectedCustomer?.customer.id === c.id ? 'bg-[#EAE5DC]' : ''
                              }`}
                            >
                              <td className="py-3 px-4 font-bold">{c.full_name}</td>
                              <td className="py-3 px-4">
                                <p dir="ltr">{c.email}</p>
                                {c.phone && (
                                  <p dir="ltr" className="text-[#5C574F]">
                                    {c.phone}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 tabular-nums font-semibold">
                                {toPersianDigits(c.order_count)} سفارش
                              </td>
                              <td className="py-3 px-4 tabular-nums font-bold">
                                {formatToman(c.total_spent_toman)}
                              </td>
                              <td className="py-3 px-4 text-[#5C574F] tabular-nums">
                                {new Date(c.created_at).toLocaleDateString('fa-IR')}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>

                    <div className="md:hidden divide-y divide-[#171614]/10 text-xs">
                      {customers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleOpenCustomerDetail(c.id)}
                          className="w-full text-right p-4 space-y-1.5 cursor-pointer hover:bg-[#EAE5DC]/50"
                        >
                          <div className="flex justify-between font-bold">
                            <span>{c.full_name}</span>
                            <span>{formatToman(c.total_spent_toman)}</span>
                          </div>
                          <p dir="ltr" className="text-[#5C574F] text-right">
                            {c.email}
                          </p>
                          <p className="text-[#5C574F]">
                            {toPersianDigits(c.order_count)} سفارش
                          </p>
                        </button>
                      ))}
                    </div>

                    {custTotalPages > 1 && (
                      <div className="p-3 border-t border-[#171614]/12 flex items-center justify-between text-xs">
                        <span className="text-[#5C574F] tabular-nums">
                          صفحه {toPersianDigits(custPage)} از {toPersianDigits(custTotalPages)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={custPage <= 1}
                            onClick={() => setCustPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                          >
                            قبلی
                          </button>
                          <button
                            type="button"
                            disabled={custPage >= custTotalPages}
                            onClick={() => setCustPage((p) => Math.min(custTotalPages, p + 1))}
                            className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                          >
                            بعدی
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Customer Detail Card */}
                  <div className="lg:col-span-5 bg-[#F4F0E8] border border-[#171614]/12 p-5">
                    {!selectedCustomer ? (
                      <p className="text-xs text-[#5C574F] py-12 text-center">
                        برای مشاهده آدرس‌ها و سابقه خرید، روی یک مشتری کلیک کنید.
                      </p>
                    ) : (
                      <div className="space-y-5 text-xs">
                        <div className="border-b border-[#171614]/12 pb-3">
                          <h3 className="text-sm font-bold">{selectedCustomer.customer.full_name}</h3>
                          <p className="text-[#5C574F] mt-1" dir="ltr">
                            {selectedCustomer.customer.email}
                            {selectedCustomer.customer.phone
                              ? ` · ${selectedCustomer.customer.phone}`
                              : ''}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <p className="font-bold">آدرس‌های ثبت‌شده:</p>
                          {selectedCustomer.addresses.length === 0 ? (
                            <p className="text-[#5C574F]">آدرسی ثبت نشده است.</p>
                          ) : (
                            selectedCustomer.addresses.map((a) => (
                              <div key={a.id} className="bg-[#EAE5DC]/60 p-3 space-y-1">
                                <p className="font-semibold">
                                  {a.label} — {a.recipient_name}{' '}
                                  {a.is_default === 1 && (
                                    <span className="text-[#2C5E3B]">(پیش‌فرض)</span>
                                  )}
                                </p>
                                <p className="text-[#5C574F]">
                                  {a.province}، {a.city}، {a.address_line}
                                </p>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[#171614]/12">
                          <p className="font-bold">سفارشات مشتری:</p>
                          {selectedCustomer.orders.length === 0 ? (
                            <p className="text-[#5C574F]">هنوز سفارشی ثبت نشده است.</p>
                          ) : (
                            selectedCustomer.orders.map((ord) => (
                              <div
                                key={ord.id}
                                className="flex items-center justify-between py-2 border-b border-[#171614]/8"
                              >
                                <div>
                                  <p className="font-bold tabular-nums" dir="ltr">
                                    #{ord.order_number}
                                  </p>
                                  <p className="text-[#5C574F]">
                                    {ord.status} · {ord.payment_status}
                                  </p>
                                </div>
                                <span className="font-bold tabular-nums">
                                  {formatToman(ord.total_toman)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 8. PAYMENTS LEDGER TAB */}
            {tab === 'payments' && (
              <motion.div
                key="admin-tab-payments"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-6"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-4 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#5C574F] absolute right-3 top-2.5" />
                    <input
                      type="text"
                      aria-label="جستجوی تراکنش‌های پرداخت"
                      value={paySearch}
                      onChange={(e) => {
                        setPaySearch(e.target.value);
                        setPayPage(1);
                      }}
                      placeholder="جستجو با شماره سفارش، کد Authority، کد مرجع RefID یا مشتری..."
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 pr-9 pl-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    aria-label="فیلتر وضعیت پرداخت"
                    value={payStatusFilter}
                    onChange={(e) => {
                      setPayStatusFilter(e.target.value);
                      setPayPage(1);
                    }}
                    className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                  >
                    <option value="all">همه وضعیت‌های پرداخت</option>
                    <option value="verified">تایید شده (Verified)</option>
                    <option value="pending">در انتظار (Pending)</option>
                    <option value="cancelled">لغو شده (Cancelled)</option>
                    <option value="failed">ناموفق (Failed)</option>
                  </select>
                </div>

                <div className="bg-[#F4F0E8] border border-[#171614]/12 overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#EAE5DC] border-b border-[#171614]/12 text-[#5C574F]">
                      <tr>
                        <th className="py-3 px-4">شماره سفارش</th>
                        <th className="py-3 px-4">مشتری</th>
                        <th className="py-3 px-4">درگاه / روش</th>
                        <th className="py-3 px-4">Authority / مرجع</th>
                        <th className="py-3 px-4">مبلغ</th>
                        <th className="py-3 px-4">وضعیت</th>
                        <th className="py-3 px-4">تاریخ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#171614]/10">
                      {paymentsList.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#5C574F]">
                            تراکنشی مطابق فیلتر یافت نشد.
                          </td>
                        </tr>
                      ) : (
                        paymentsList.map((p) => (
                          <tr key={p.id} className="hover:bg-[#EAE5DC]/40">
                            <td className="py-3 px-4 font-bold tabular-nums" dir="ltr">
                              #{p.order_number}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold">{p.customer_name}</p>
                              <p className="text-[#5C574F]" dir="ltr">
                                {p.customer_phone}
                              </p>
                            </td>
                            <td className="py-3 px-4 uppercase">{p.gateway}</td>
                            <td className="py-3 px-4 font-mono text-[11px]" dir="ltr">
                              <div>Auth: {p.authority || '—'}</div>
                              {p.ref_id && <div className="text-[#2C5E3B]">RefID: {p.ref_id}</div>}
                              {p.card_pan && <div className="text-[#5C574F]">Card: {p.card_pan}</div>}
                            </td>
                            <td className="py-3 px-4 tabular-nums font-bold">
                              {formatToman(p.amount_toman)}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold border ${
                                  p.status === 'verified'
                                    ? 'bg-[#2C5E3B]/10 border-[#2C5E3B]/30 text-[#2C5E3B]'
                                    : p.status === 'pending'
                                    ? 'bg-[#EAE5DC] border-[#8B7152]/40 text-[#8B7152]'
                                    : 'bg-[#9B2C2C]/10 border-[#9B2C2C]/30 text-[#9B2C2C]'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[#5C574F] tabular-nums">
                              {new Date(p.verified_at || p.created_at).toLocaleString('fa-IR')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>

                  {payTotalPages > 1 && (
                    <div className="p-3 border-t border-[#171614]/12 flex items-center justify-between text-xs">
                      <span className="text-[#5C574F] tabular-nums">
                        صفحه {toPersianDigits(payPage)} از {toPersianDigits(payTotalPages)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={payPage <= 1}
                          onClick={() => setPayPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                        >
                          قبلی
                        </button>
                        <button
                          type="button"
                          disabled={payPage >= payTotalPages}
                          onClick={() => setPayPage((p) => Math.min(payTotalPages, p + 1))}
                          className="px-2.5 py-1 border border-[#171614]/20 disabled:opacity-35 cursor-pointer"
                        >
                          بعدی
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* 9. DISCOUNTS TAB */}
            {tab === 'discounts' && (
              <motion.div
                key="admin-tab-discounts"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-6"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-4">
                  <h2 className="text-base font-bold">مدیریت کدهای تخفیف</h2>
                  <div className="divide-y divide-[#171614]/10 text-xs">
                    {discounts.map((d) => (
                      <div key={d.id} className="py-3 flex items-center justify-between">
                        <div>
                          <p className="font-bold font-mono" dir="ltr">
                            {d.code} ({d.percent_off}%)
                          </p>
                          <p className="text-[#5C574F] tabular-nums">
                            استفاده: {toPersianDigits(d.used_count)} از{' '}
                            {toPersianDigits(d.max_uses)} · حداقل سفارش:{' '}
                            {formatToman(d.min_order_toman)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleDiscount(d.id, d.is_active)}
                          className={`px-3 py-1 border text-xs cursor-pointer ${
                            d.is_active ? 'bg-[#171614] text-[#F4F0E8]' : 'text-[#5C574F]'
                          }`}
                        >
                          {d.is_active ? 'فعال' : 'غیرفعال'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-4">
                  <h2 className="text-base font-bold">ایجاد کد تخفیف جدید</h2>
                  <form onSubmit={handleCreateDiscount} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        dir="ltr"
                        required
                        aria-label="کد تخفیف"
                        placeholder="CODE (e.g. WINTER15)"
                        value={discCode}
                        onChange={(e) => setDiscCode(e.target.value)}
                        className="bg-white border border-[#171614]/20 px-3 py-2 text-left"
                      />
                      <input
                        type="number"
                        min={1}
                        max={90}
                        required
                        aria-label="درصد تخفیف"
                        placeholder="درصد تخفیف"
                        value={discPercent}
                        onChange={(e) => setDiscPercent(e.target.value)}
                        className="bg-white border border-[#171614]/20 px-3 py-2"
                      />
                      <input
                        type="number"
                        min={1}
                        aria-label="سقف استفاده"
                        placeholder="سقف استفاده"
                        value={discMaxUses}
                        onChange={(e) => setDiscMaxUses(e.target.value)}
                        className="bg-white border border-[#171614]/20 px-3 py-2"
                      />
                      <input
                        type="number"
                        min={0}
                        aria-label="حداقل مبلغ سفارش به تومان"
                        placeholder="حداقل مبلغ (تومان)"
                        value={discMinOrder}
                        onChange={(e) => setDiscMinOrder(e.target.value)}
                        className="bg-white border border-[#171614]/20 px-3 py-2"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#171614] text-[#F4F0E8] font-bold cursor-pointer"
                    >
                      ثبت کد تخفیف
                    </button>
                  </form>
                </div>
              </motion.div>
            )}

            {/* 10A. CONTACT MESSAGES TAB */}
            {tab === 'messages' && (
              <motion.div
                key="admin-tab-messages"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-4"
              >
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-[#5C574F] absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="جستجو در پیام‌های مشتریان"
                      placeholder="جستجو در نام، ایمیل، موضوع یا متن پیام..."
                      value={msgSearch}
                      onChange={(e) => setMsgSearch(e.target.value)}
                      className="w-full bg-white border border-[#171614]/20 pr-9 pl-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    aria-label="فیلتر وضعیت پیام‌ها"
                    value={msgStatusFilter}
                    onChange={(e) => setMsgStatusFilter(e.target.value)}
                    className="bg-white border border-[#171614]/20 px-3 py-2 text-xs"
                  >
                    <option value="all">همه پیام‌ها</option>
                    <option value="new">جدید (New)</option>
                    <option value="read">خوانده شده (Read)</option>
                    <option value="in_progress">در حال پیگیری (In Progress)</option>
                    <option value="resolved">پاسخ داده‌شده (Resolved)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 bg-[#F4F0E8] border border-[#171614]/12 divide-y divide-[#171614]/10 max-h-[540px] overflow-y-auto">
                    {contactMessages.length === 0 ? (
                      <p className="p-8 text-center text-xs text-[#5C574F]">
                        هنوز پیامی از فرم تماس ثبت نشده است.
                      </p>
                    ) : (
                      contactMessages.map((msg) => {
                        const isSelected = selectedMessage?.id === msg.id;
                        return (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => handleOpenMessage(msg)}
                            className={`w-full text-right p-4 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#171614] text-[#F4F0E8]'
                                : 'hover:bg-[#EAE5DC]/65 text-[#171614]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                {msg.is_read === 0 && (
                                  <span
                                    aria-label="خوانده نشده"
                                    className="w-2 h-2 rounded-full bg-[#8B7152] shrink-0"
                                  />
                                )}
                                <p className="font-bold text-xs truncate">{msg.full_name}</p>
                              </div>
                              <p
                                className={`text-xs font-semibold mt-1 truncate ${
                                  isSelected ? 'text-[#F4F0E8]' : 'text-[#171614]'
                                }`}
                              >
                                {msg.subject}
                              </p>
                              <p
                                className={`text-[11px] mt-1 line-clamp-1 ${
                                  isSelected ? 'text-[#EAE5DC]/75' : 'text-[#5C574F]'
                                }`}
                              >
                                {msg.message}
                              </p>
                            </div>
                            <div className="text-left shrink-0 space-y-1">
                              <span className="inline-block px-2 py-0.5 text-[10px] border border-current/25">
                                {msg.status}
                              </span>
                              <p className="text-[10px] opacity-70">
                                {new Date(msg.created_at).toLocaleDateString('fa-IR')}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="lg:col-span-6 bg-[#F4F0E8] border border-[#171614]/12 p-6">
                    {!selectedMessage ? (
                      <div className="py-16 text-center space-y-2 text-xs text-[#5C574F]">
                        <Mail className="w-6 h-6 mx-auto opacity-50" />
                        <p>برای مشاهده جزئیات، تغییر وضعیت یا حذف، روی یک پیام کلیک کنید.</p>
                      </div>
                    ) : (
                      <div className="space-y-5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#171614]/12">
                          <div>
                            <h3 className="text-sm font-bold text-[#171614]">
                              {selectedMessage.subject}
                            </h3>
                            <p className="text-[#5C574F] mt-1">
                              فرستنده: <strong className="text-[#171614]">{selectedMessage.full_name}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleMessageRead(selectedMessage)}
                              className="px-2.5 py-1.5 border border-[#171614]/25 hover:border-[#171614] text-[11px] font-semibold cursor-pointer"
                            >
                              {selectedMessage.is_read === 1
                                ? 'علامت به عنوان خوانده‌نشده'
                                : 'علامت به عنوان خوانده‌شده'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(selectedMessage.id)}
                              aria-label="حذف پیام"
                              title="حذف پیام"
                              className="p-1.5 border border-[#9B2C2C]/35 text-[#9B2C2C] hover:bg-[#9B2C2C] hover:text-white transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="bg-[#EAE5DC]/65 p-3.5 space-y-1">
                          <p>
                            ایمیل:{' '}
                            <a href={`mailto:${selectedMessage.email}`} dir="ltr" className="font-semibold underline">
                              {selectedMessage.email}
                            </a>
                          </p>
                          {selectedMessage.phone && (
                            <p>
                              شماره تماس:{' '}
                              <span dir="ltr" className="font-semibold tabular-nums">
                                {selectedMessage.phone}
                              </span>
                            </p>
                          )}
                        </div>

                        <div
                          dir="auto"
                          className="bg-white border border-[#171614]/12 p-4 leading-relaxed text-[#171614] whitespace-pre-wrap"
                        >
                          {selectedMessage.message}
                        </div>

                        <form
                          onSubmit={handleUpdateMessage}
                          className="space-y-3 pt-3 border-t border-[#171614]/12"
                        >
                          <div>
                            <label htmlFor="admin-msg-status" className="block font-semibold mb-1">
                              وضعیت پیگیری
                            </label>
                            <select
                              id="admin-msg-status"
                              value={editMsgStatus}
                              onChange={(e) =>
                                setEditMsgStatus(
                                  e.target.value as 'new' | 'read' | 'in_progress' | 'resolved'
                                )
                              }
                              className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                            >
                              <option value="new">جدید (New)</option>
                              <option value="read">خوانده شده (Read)</option>
                              <option value="in_progress">در حال پیگیری (In Progress)</option>
                              <option value="resolved">پاسخ داده‌شده (Resolved)</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="admin-msg-note" className="block font-semibold mb-1">
                              یادداشت داخلی مدیر
                            </label>
                            <textarea
                              id="admin-msg-note"
                              rows={2}
                              value={editMsgNote}
                              onChange={(e) => setEditMsgNote(e.target.value)}
                              placeholder="توضیحات پیگیری داخلی..."
                              className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={savingMsg}
                            className="w-full py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                          >
                            {savingMsg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>بروزرسانی وضعیت پیام</span>
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 10B. STORE CONFIGURATION, SYSTEM HEALTH & BACKUP TAB */}
            {tab === 'settings' && (
              <motion.div
                key="admin-tab-settings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="space-y-8"
              >
                {/* Database Persistence & Downloadable Backup */}
                {systemHealth && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-4 text-xs">
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#171614]/12">
                        <h2 className="text-base font-bold flex items-center gap-2">
                          <Database className="w-4 h-4" />
                          سلامت پایگاه داده و فضای ذخیره‌سازی
                        </h2>
                        <button
                          type="button"
                          disabled={downloadingBackup}
                          onClick={handleDownloadBackup}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-50 font-bold cursor-pointer"
                        >
                          {downloadingBackup ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>دانلود بکاپ SQLite</span>
                        </button>
                      </div>

                      {systemHealth.db.ephemeralWarning && (
                        <div className="p-3 bg-[#FFF8E7] border border-[#D97706]/40 text-[#92400E] leading-relaxed">
                          <strong>هشدار پایداری ذخیره‌سازی:</strong> مسیر پیش‌فرض محلی برای پایگاه داده استفاده شده است (`DATA_DIR` تنظیم نشده). در سرویس‌های ابری با دیسک موقت، حتماً یک Persistent Volume متصل کرده و `DATA_DIR` را به آن مسیر بدهید یا به‌طور منظم فایل بکاپ را دانلود کنید.
                        </div>
                      )}

                      <div className="space-y-1.5 bg-[#EAE5DC]/65 p-3.5 font-mono text-[11px]" dir="ltr">
                        <div>DB Path: {systemHealth.db.dbPath}</div>
                        <div>Uploads Dir: {systemHealth.db.uploadsDirectory}</div>
                        <div>
                          DB Size: {(systemHealth.db.dbSizeBytes / 1024).toFixed(1)} KB · Uploaded files:{' '}
                          {systemHealth.db.uploadedFilesCount}
                        </div>
                        <div>
                          Records — Users: {systemHealth.db.counts.users} | Categories:{' '}
                          {systemHealth.db.counts.categories} | Products: {systemHealth.db.counts.products} |
                          Orders: {systemHealth.db.counts.orders} | Payments: {systemHealth.db.counts.payments}
                        </div>
                      </div>
                    </div>

                    {/* Environment Readiness Matrix */}
                    <div className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-4 text-xs">
                      <h2 className="text-base font-bold pb-3 border-b border-[#171614]/12">
                        وضعیت متغیرهای محیطی و سرویس‌های بیرونی
                      </h2>
                      <div className="space-y-2">
                        {[
                          {
                            label: 'SESSION_SECRET (پایداری نشست کاربران)',
                            ok: systemHealth.env.sessionSecretConfigured,
                          },
                          {
                            label: 'ADMIN_PASSCODE (رمز عبور محیطی مدیر)',
                            ok: systemHealth.env.adminPasscodeConfigured,
                          },
                          {
                            label: `ZARINPAL_MERCHANT_ID (${
                              systemHealth.env.zarinpalSandbox ? 'سندباکس' : 'عملیاتی'
                            })`,
                            ok: systemHealth.env.zarinpalConfigured,
                          },
                          {
                            label: `سرویس بازیابی رمز (${systemHealth.env.recoveryChannel})`,
                            ok: systemHealth.env.recoveryProviderConfigured,
                          },
                          {
                            label: `APP_URL (${systemHealth.env.appUrl || 'پیش‌فرض هدر درخواست'})`,
                            ok: systemHealth.env.appUrlConfigured,
                          },
                          {
                            label: 'DATA_DIR / DB_PATH (دیسک دائمی)',
                            ok: systemHealth.env.dataDirConfigured,
                          },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center justify-between gap-3 py-2 border-b border-[#171614]/8"
                          >
                            <span dir="ltr" className="font-mono text-[11px] min-w-0 break-all">
                              {row.label}
                            </span>
                            {row.ok ? (
                              <span className="inline-flex items-center gap-1 text-[#2C5E3B] font-bold whitespace-nowrap shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>پیکربندی شده</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#D97706] font-bold whitespace-nowrap shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>تنظیم نشده</span>
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Editable Store Contact Information */}
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#171614]/12">
                    <div>
                      <h2 className="text-base font-bold">تنظیمات اطلاعات تماس فروشگاه (/contact)</h2>
                      <p className="text-xs text-[#5C574F] mt-0.5">
                        مقادیر ثبت‌شده در این بخش مستقیماً در صفحه Contact Us نمایش داده می‌شوند.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/contact')}
                      className="text-xs underline text-[#171614] cursor-pointer"
                    >
                      مشاهده صفحه تماس
                    </button>
                  </div>

                  <form onSubmit={handleSaveContactSettings} className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="admin-setting-phone" className="block font-semibold mb-1">
                          شماره تماس رسمی
                        </label>
                        <input
                          id="admin-setting-phone"
                          type="text"
                          dir="ltr"
                          value={contactSettings.phone}
                          onChange={(e) =>
                            setContactSettings((prev) => ({ ...prev, phone: e.target.value }))
                          }
                          placeholder="شماره تلفن واقعی فروشگاه"
                          className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-setting-email" className="block font-semibold mb-1">
                          ایمیل رسمی پشتیبانی
                        </label>
                        <input
                          id="admin-setting-email"
                          type="email"
                          dir="ltr"
                          value={contactSettings.email}
                          onChange={(e) =>
                            setContactSettings((prev) => ({ ...prev, email: e.target.value }))
                          }
                          placeholder="ایمیل واقعی فروشگاه"
                          className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-setting-instagram" className="block font-semibold mb-1">
                          اینستاگرام (آیدی یا لینک کامل)
                        </label>
                        <input
                          id="admin-setting-instagram"
                          type="text"
                          dir="ltr"
                          value={contactSettings.instagram}
                          onChange={(e) =>
                            setContactSettings((prev) => ({ ...prev, instagram: e.target.value }))
                          }
                          placeholder="@gholamian..."
                          className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-setting-hours" className="block font-semibold mb-1">
                          ساعات کاری
                        </label>
                        <input
                          id="admin-setting-hours"
                          type="text"
                          dir="auto"
                          value={contactSettings.hours}
                          onChange={(e) =>
                            setContactSettings((prev) => ({ ...prev, hours: e.target.value }))
                          }
                          placeholder="مثلاً شنبه تا پنج‌شنبه ۱۰ تا ۲۱"
                          className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="admin-setting-address" className="block font-semibold mb-1">
                        نشانی فیزیکی فروشگاه / شوروم
                      </label>
                      <input
                        id="admin-setting-address"
                        type="text"
                        dir="auto"
                        value={contactSettings.address}
                        onChange={(e) =>
                          setContactSettings((prev) => ({ ...prev, address: e.target.value }))
                        }
                        placeholder="نشانی دقیق بوتیک یا شوروم"
                        className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-setting-response-note" className="block font-semibold mb-1">
                        توضیح کوتاه پاسخگویی (اختیاری)
                      </label>
                      <input
                        id="admin-setting-response-note"
                        type="text"
                        dir="auto"
                        value={contactSettings.responseNote}
                        onChange={(e) =>
                          setContactSettings((prev) => ({
                            ...prev,
                            responseNote: e.target.value,
                          }))
                        }
                        placeholder="یادداشت کوتاه درباره زمان پاسخگویی یا مراجعه حضوری"
                        className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingContactSettings}
                      className="px-6 py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 font-bold cursor-pointer inline-flex items-center gap-2"
                    >
                      {savingContactSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>ذخیره اطلاعات تماس</span>
                    </button>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* PRINTABLE PACKING SLIP (Rendered cleanly during print or preview modal) */}
      {packingSlipOpen && selectedOrder && (
        <div
          dir="rtl"
          className="font-persian fixed inset-0 z-50 bg-[#171614]/55 flex items-center justify-center p-4 print:static print:bg-white print:p-0 print:block"
        >
          <div className="w-full max-w-2xl bg-white text-[#171614] border border-[#171614]/20 p-6 md:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto print:shadow-none print:border-0 print:max-w-none print:p-0">
            <div className="flex items-start justify-between border-b-2 border-[#171614] pb-4">
              <div>
                <p className="font-display text-lg font-bold tracking-[0.2em]">GHOLAMIAN</p>
                <p className="text-xs text-[#5C574F] mt-1">برگه بسته‌بندی و ارسال سفارش</p>
              </div>
              <div className="text-left text-xs tabular-nums">
                <p className="font-bold text-sm" dir="ltr">
                  #{selectedOrder.order.order_number}
                </p>
                <p className="text-[#5C574F]">
                  {new Date(selectedOrder.order.created_at).toLocaleDateString('fa-IR')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#F4F0E8] p-4 border border-[#171614]/15">
              <div className="space-y-1">
                <p className="font-bold text-[#5C574F]">مشخصات گیرنده:</p>
                <p className="font-bold text-sm">{selectedOrder.order.customer_name}</p>
                <p dir="ltr" className="text-right tabular-nums">
                  {selectedOrder.order.customer_phone}
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-bold text-[#5C574F]">نشانی پستی:</p>
                <p>
                  {selectedOrder.order.shipping_province}، {selectedOrder.order.shipping_city}،{' '}
                  {selectedOrder.order.shipping_address}
                </p>
                {selectedOrder.order.postal_code && (
                  <p className="tabular-nums">کد پستی: {selectedOrder.order.postal_code}</p>
                )}
              </div>
            </div>

            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#171614]/30 text-[#5C574F]">
                  <th className="py-2">ردیف</th>
                  <th className="py-2">شرح کالا</th>
                  <th className="py-2">سایز / رنگ</th>
                  <th className="py-2">تعداد</th>
                  <th className="py-2">مبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171614]/12">
                {selectedOrder.items.map((it, i) => (
                  <tr key={it.id}>
                    <td className="py-2.5 tabular-nums">{toPersianDigits(i + 1)}</td>
                    <td className="py-2.5 font-semibold">{it.product_name_fa}</td>
                    <td className="py-2.5">
                      {it.size} · {it.color_name_fa}
                    </td>
                    <td className="py-2.5 tabular-nums">{toPersianDigits(it.quantity)}</td>
                    <td className="py-2.5 tabular-nums font-bold">
                      {formatToman(it.line_total_toman)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-[#171614]/25 pt-4 flex items-center justify-between text-xs">
              <div>
                <p>
                  روش پرداخت:{' '}
                  <strong>
                    {selectedOrder.order.payment_method === 'cod'
                      ? 'پرداخت در محل (COD)'
                      : 'پرداخت آنلاین زرین‌پال'}
                  </strong>
                </p>
                {selectedOrder.order.tracking_code && (
                  <p className="mt-1">
                    کد رهگیری پستی: <strong dir="ltr">{selectedOrder.order.tracking_code}</strong>
                  </p>
                )}
              </div>
              <div className="text-left">
                <p className="text-[#5C574F]">مبلغ کل سفارش</p>
                <p className="text-base font-bold tabular-nums">
                  {formatToman(selectedOrder.order.total_toman)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#171614]/12 print:hidden">
              <button
                type="button"
                onClick={() => setPackingSlipOpen(false)}
                className="px-4 py-2 border border-[#171614]/25 text-xs font-semibold cursor-pointer"
              >
                بستن
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2 bg-[#171614] text-[#F4F0E8] text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ فاکتور / برگه بسته‌بندی</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      <ModalShell
        isOpen={productEditorOpen}
        onClose={() => setProductEditorOpen(false)}
        ariaLabel={editingProductId ? 'ویرایش محصول' : 'افزودن محصول جدید'}
        maxWidthClass="max-w-2xl"
      >
        <div
          dir="rtl"
          className="font-persian w-full bg-[#F4F0E8] border border-[#171614]/15 p-6 md:p-8 max-h-[90vh] overflow-y-auto space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#171614]/12 pb-3">
            <h2 className="text-lg font-bold">
              {editingProductId ? 'ویرایش محصول' : 'افزودن محصول جدید'}
            </h2>
            <motion.button
              type="button"
              aria-label="بستن پنجره محصول"
              whileTap={{ scale: 0.92 }}
              onClick={() => setProductEditorOpen(false)}
              className="p-1.5 border border-[#171614]/20 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </motion.button>
          </div>

          <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-prod-cat" className="block font-semibold mb-1">
                  دسته‌بندی *
                </label>
                <select
                  id="admin-prod-cat"
                  value={pCatId}
                  onChange={(e) => setPCatId(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                >
                  {adminCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelFa} ({c.labelEn})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="admin-prod-name-fa" className="block font-semibold mb-1">
                  نام فارسی محصول *
                </label>
                <input
                  id="admin-prod-name-fa"
                  type="text"
                  required
                  value={pNameFa}
                  onChange={(e) => setPNameFa(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-name-en" className="block font-semibold mb-1">
                  نام انگلیسی محصول *
                </label>
                <input
                  id="admin-prod-name-en"
                  type="text"
                  dir="ltr"
                  required
                  value={pNameEn}
                  onChange={(e) => setPNameEn(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-subtype-fa" className="block font-semibold mb-1">
                  نوع زیرگروه (فارسی)
                </label>
                <input
                  id="admin-prod-subtype-fa"
                  type="text"
                  value={pSubTypeFa}
                  onChange={(e) => setPSubTypeFa(e.target.value)}
                  placeholder="مثلاً پیراهن رسمی"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-subtype-en" className="block font-semibold mb-1">
                  نوع زیرگروه (انگلیسی)
                </label>
                <input
                  id="admin-prod-subtype-en"
                  type="text"
                  dir="ltr"
                  value={pSubTypeEn}
                  onChange={(e) => setPSubTypeEn(e.target.value)}
                  placeholder="e.g. Formal Shirt"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-fabric" className="block font-semibold mb-1">
                  جنس و پارچه
                </label>
                <input
                  id="admin-prod-fabric"
                  type="text"
                  value={pFabricFa}
                  onChange={(e) => setPFabricFa(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-fit" className="block font-semibold mb-1">
                  تن‌خور / فیت
                </label>
                <input
                  id="admin-prod-fit"
                  type="text"
                  value={pFitFa}
                  onChange={(e) => setPFitFa(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-stock-note" className="block font-semibold mb-1">
                  یادداشت موجودی (مثلاً موجود / تولید محدود)
                </label>
                <input
                  id="admin-prod-stock-note"
                  type="text"
                  value={pStockNoteFa}
                  onChange={(e) => setPStockNoteFa(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-price" className="block font-semibold mb-1">
                  قیمت اصلی (تومان) *
                </label>
                <input
                  id="admin-prod-price"
                  type="number"
                  required
                  min={1000}
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-prod-discount" className="block font-semibold mb-1">
                  قیمت با تخفیف (تومان - اختیاری)
                </label>
                <input
                  id="admin-prod-discount"
                  type="number"
                  min={0}
                  value={pDiscountPrice}
                  onChange={(e) => setPDiscountPrice(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-prod-desc-en" className="block font-semibold mb-1">
                توضیحات انگلیسی ویترین
              </label>
              <textarea
                id="admin-prod-desc-en"
                rows={2}
                dir="ltr"
                value={pDescEn}
                onChange={(e) => setPDescEn(e.target.value)}
                className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
              />
            </div>

            {/* Multi-image Upload, URL Add & Reorder / Primary Selection */}
            <div className="p-3.5 bg-[#EAE5DC] border border-[#171614]/12 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">گالری تصاویر محصول (اولین تصویر، تصویر اصلی است)</span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171614] text-[#F4F0E8] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImages ? 'در حال آپلود...' : 'آپلود تصویر'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  aria-label="لینک تصویر جدید محصول"
                  value={pNewImageUrl}
                  onChange={(e) => setPNewImageUrl(e.target.value)}
                  placeholder="https://... یا /uploads/..."
                  className="flex-1 bg-white border border-[#171614]/20 px-2.5 py-1.5 text-left"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!pNewImageUrl.trim()) return;
                    setPImages((prev) => [...prev, pNewImageUrl.trim()]);
                    setPNewImageUrl('');
                  }}
                  className="px-3 py-1.5 border border-[#171614]/30 bg-white hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
                >
                  افزودن لینک
                </button>
              </div>

              {pImages.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {pImages.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className={`relative w-24 border bg-white p-1 space-y-1 ${
                        idx === 0 ? 'border-[#171614] ring-1 ring-[#171614]' : 'border-[#171614]/20'
                      }`}
                    >
                      <div className="relative h-20 overflow-hidden bg-[#DFD8CC]">
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        {idx === 0 && (
                          <span className="absolute bottom-0 inset-x-0 bg-[#171614]/85 text-[#F4F0E8] text-[9px] text-center py-0.5">
                            اصلی
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          title="جابه‌جایی به راست"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, -1)}
                          className="p-0.5 border border-[#171614]/15 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="انتخاب به عنوان تصویر اصلی"
                          onClick={() => setPrimaryImage(idx)}
                          className={`p-0.5 border border-[#171614]/15 cursor-pointer ${
                            idx === 0 ? 'text-[#8B7152]' : ''
                          }`}
                        >
                          <Star className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="جابه‌جایی به چپ"
                          disabled={idx === pImages.length - 1}
                          onClick={() => moveImage(idx, 1)}
                          className="p-0.5 border border-[#171614]/15 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="حذف تصویر"
                          onClick={() => setPImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-0.5 bg-[#9B2C2C] text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!editingProductId && (
              <div className="p-3 bg-[#EAE5DC] border border-[#171614]/12 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">تنوع سایز و رنگ اولیه</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPVariantsDraft((prev) => [
                        ...prev,
                        { size: 'XL', colorNameFa: 'ذغالی', colorHex: '#2B2B2B', stockQty: 5 },
                      ])
                    }
                    className="underline cursor-pointer"
                  >
                    + ردیف تنوع جدید
                  </button>
                </div>
                {pVariantsDraft.map((vd, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-2">
                    <input
                      type="text"
                      aria-label={`سایز ردیف ${idx + 1}`}
                      value={vd.size}
                      onChange={(e) => {
                        const next = [...pVariantsDraft];
                        next[idx].size = e.target.value;
                        setPVariantsDraft(next);
                      }}
                      placeholder="سایز"
                      className="bg-white border border-[#171614]/20 px-2 py-1.5"
                    />
                    <input
                      type="text"
                      aria-label={`نام رنگ ردیف ${idx + 1}`}
                      value={vd.colorNameFa}
                      onChange={(e) => {
                        const next = [...pVariantsDraft];
                        next[idx].colorNameFa = e.target.value;
                        setPVariantsDraft(next);
                      }}
                      placeholder="نام رنگ"
                      className="bg-white border border-[#171614]/20 px-2 py-1.5"
                    />
                    <input
                      type="color"
                      aria-label={`کد رنگ ردیف ${idx + 1}`}
                      value={vd.colorHex}
                      onChange={(e) => {
                        const next = [...pVariantsDraft];
                        next[idx].colorHex = e.target.value;
                        setPVariantsDraft(next);
                      }}
                      className="w-full h-8 border border-[#171614]/20"
                    />
                    <input
                      type="number"
                      min={0}
                      aria-label={`موجودی ردیف ${idx + 1}`}
                      value={vd.stockQty}
                      onChange={(e) => {
                        const next = [...pVariantsDraft];
                        next[idx].stockQty = Number(e.target.value) || 0;
                        setPVariantsDraft(next);
                      }}
                      placeholder="موجودی"
                      className="bg-white border border-[#171614]/20 px-2 py-1.5"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-6">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pIsActive}
                  onChange={(e) => setPIsActive(e.target.checked)}
                />
                <span>محصول فعال (قابل نمایش در فروشگاه)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pIsFeatured}
                  onChange={(e) => setPIsFeatured(e.target.checked)}
                />
                <span>نمایش به عنوان منتخب در صفحه اول</span>
              </label>
            </div>

            <motion.button
              type="submit"
              disabled={savingProduct}
              whileTap={{ scale: 0.985 }}
              className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors font-bold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {savingProduct && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>ذخیره محصول</span>
            </motion.button>
          </form>
        </div>
      </ModalShell>

      {/* Create / Edit Category Modal */}
      <ModalShell
        isOpen={categoryEditorOpen}
        onClose={() => setCategoryEditorOpen(false)}
        ariaLabel={editingCategoryId ? 'ویرایش دسته‌بندی' : 'ایجاد دسته‌بندی'}
        maxWidthClass="max-w-xl"
      >
        <div
          dir="rtl"
          className="font-persian w-full bg-[#F4F0E8] border border-[#171614]/15 p-6 md:p-7 max-h-[90vh] overflow-y-auto space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#171614]/12 pb-3">
            <h2 className="text-lg font-bold">
              {editingCategoryId ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}
            </h2>
            <button
              type="button"
              aria-label="بستن پنجره دسته‌بندی"
              onClick={() => setCategoryEditorOpen(false)}
              className="p-1.5 border border-[#171614]/20 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-cat-id" className="block font-semibold mb-1">
                  شناسه یکتا (Slug انگلیسی) *
                </label>
                <input
                  id="admin-cat-id"
                  type="text"
                  dir="ltr"
                  required
                  disabled={Boolean(editingCategoryId)}
                  value={cId}
                  onChange={(e) => setCId(e.target.value)}
                  placeholder="knitwear"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="admin-cat-chapter" className="block font-semibold mb-1">
                  شماره فصل (Chapter)
                </label>
                <input
                  id="admin-cat-chapter"
                  type="text"
                  dir="ltr"
                  value={cChapter}
                  onChange={(e) => setCChapter(e.target.value)}
                  placeholder="07"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
              <div>
                <label htmlFor="admin-cat-label-fa" className="block font-semibold mb-1">
                  نام فارسی *
                </label>
                <input
                  id="admin-cat-label-fa"
                  type="text"
                  required
                  value={cLabelFa}
                  onChange={(e) => setCLabelFa(e.target.value)}
                  placeholder="بافت و ژاکت"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="admin-cat-label-en" className="block font-semibold mb-1">
                  نام انگلیسی *
                </label>
                <input
                  id="admin-cat-label-en"
                  type="text"
                  dir="ltr"
                  required
                  value={cLabelEn}
                  onChange={(e) => setCLabelEn(e.target.value)}
                  placeholder="Knitwear"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-cat-tagline" className="block font-semibold mb-1">
                  شعار انگلیسی (Tagline)
                </label>
                <input
                  id="admin-cat-tagline"
                  type="text"
                  dir="ltr"
                  value={cTaglineEn}
                  onChange={(e) => setCTaglineEn(e.target.value)}
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
              <div>
                <label htmlFor="admin-cat-material" className="block font-semibold mb-1">
                  یادداشت متریال
                </label>
                <input
                  id="admin-cat-material"
                  type="text"
                  dir="ltr"
                  value={cMaterialNote}
                  onChange={(e) => setCMaterialNote(e.target.value)}
                  placeholder="Merino Wool / Cashmere"
                  className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-cat-desc" className="block font-semibold mb-1">
                توضیحات انگلیسی
              </label>
              <textarea
                id="admin-cat-desc"
                rows={2}
                dir="ltr"
                value={cDescEn}
                onChange={(e) => setCDescEn(e.target.value)}
                className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
              />
            </div>

            <div className="space-y-2 p-3 bg-[#EAE5DC] border border-[#171614]/12">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-cat-image-url" className="font-semibold">
                  تصویر دسته‌بندی
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#171614] text-[#F4F0E8] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>آپلود تصویر</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadCategoryImage}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                id="admin-cat-image-url"
                type="text"
                dir="ltr"
                value={cImage}
                onChange={(e) => setCImage(e.target.value)}
                className="w-full bg-white border border-[#171614]/20 px-3 py-2 text-left"
              />
            </div>

            <button
              type="submit"
              disabled={savingCategory}
              className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 font-bold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {savingCategory && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>ذخیره دسته‌بندی</span>
            </button>
          </form>
        </div>
      </ModalShell>
    </div>
  );
}
