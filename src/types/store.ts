export interface ProductVariantDto {
  id: number;
  productId: string;
  size: string;
  colorNameFa: string;
  colorHex: string;
  sku: string;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface ProductImageDto {
  id: number;
  url: string;
  focusClass: string;
  isPrimary: boolean;
}

export interface ProductDto {
  id: string;
  categoryId: string;
  subTypeEn: string;
  subTypeFa: string;
  nameEn: string;
  nameFa: string;
  descriptionEn: string;
  fabricFa: string;
  fitFa: string;
  priceToman: number;
  discountPriceToman: number | null;
  effectivePriceToman: number;
  isActive: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  stockNoteFa: string;
  imageUrl: string;
  imageFocusClass: string;
  images: ProductImageDto[];
  variants: ProductVariantDto[];
  totalStock: number;
}

export interface CategoryDto {
  id: string;
  chapterNumber: string;
  labelEn: string;
  labelFa: string;
  taglineEn: string;
  descriptionEn: string;
  showcaseImage: string;
  materialNote: string;
}

export interface CartItemDto {
  cartItemId: number;
  productId: string;
  variantId: number;
  nameFa: string;
  nameEn: string;
  size: string;
  colorNameFa: string;
  colorHex: string;
  unitPriceToman: number;
  originalPriceToman: number;
  quantity: number;
  lineTotalToman: number;
  stockQty: number;
  isAvailable: boolean;
  imageUrl: string;
  imageFocusClass: string;
}

export interface AuthUser {
  id: number;
  email: string;
  phone: string;
  fullName: string;
  role: 'customer' | 'admin';
}

export interface ShippingAddressDto {
  id: number;
  label: string;
  recipient_name: string;
  phone: string;
  province: string;
  city: string;
  address_line: string;
  postal_code: string;
  is_default: number;
}

export interface OrderSummaryDto {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_city: string;
  shipping_address: string;
  subtotal_toman: number;
  discount_toman: number;
  shipping_toman: number;
  total_toman: number;
  status: string;
  payment_status: string;
  payment_method: string;
  tracking_code: string;
  created_at: string;
}

export interface ShopProductsResponse {
  categories: CategoryDto[];
  products: ProductDto[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  priceBounds: {
    minToman: number;
    maxToman: number;
  };
}

export interface StoreContactInfoDto {
  phone: string;
  email: string;
  address: string;
  instagram: string;
  hours: string;
  responseNote: string;
}

export interface ContactMessageDto {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'in_progress' | 'resolved';
  is_read: number;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface AdminCategoryDto extends CategoryDto {
  productCount: number;
}

export interface AdminCustomerRow {
  id: number;
  email: string;
  phone: string;
  full_name: string;
  role: 'customer' | 'admin';
  created_at: string;
  order_count: number;
  total_spent_toman: number;
  last_order_at: string | null;
}

export interface AdminPaymentRow {
  id: number;
  order_id: number;
  gateway: string;
  amount_toman: number;
  authority: string | null;
  ref_id: string;
  card_pan: string;
  status: 'pending' | 'verified' | 'failed' | 'cancelled';
  raw_message: string;
  verified_at: string | null;
  created_at: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  payment_method: string;
}

export interface SystemHealthInfo {
  db: {
    dbPath: string;
    uploadsDirectory: string;
    dbSizeBytes: number;
    uploadedFilesCount: number;
    customDataDirConfigured: boolean;
    ephemeralWarning: boolean;
    counts: {
      users: number;
      categories: number;
      products: number;
      variants: number;
      orders: number;
      payments: number;
    };
  };
  env: {
    nodeEnv: string;
    sessionSecretConfigured: boolean;
    adminPasscodeConfigured: boolean;
    zarinpalConfigured: boolean;
    zarinpalSandbox: boolean;
    appUrlConfigured: boolean;
    appUrl: string;
    dataDirConfigured: boolean;
    recoveryProviderConfigured: boolean;
    recoveryChannel: string;
    warnings: string[];
  };
}


