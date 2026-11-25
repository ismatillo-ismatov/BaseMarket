import axios, { type InternalAxiosRequestConfig } from "axios";

function resolveApiBaseUrl(): string {
  const rawUrl = (
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    "http://localhost:8001/api"
  )
    .trim()
    .replace(/\/+$/, "");

  // Normalize legacy port 8000 or internal container hostnames to external port 8001
  let normalized = rawUrl
    .replace(/^http:\/\/(backend|base_market):8000\b/i, "http://localhost:8001")
    .replace(/^http:\/\/(localhost|127\.0\.0\.1):8000\b/i, "http://$1:8001")
    .replace(/\/api\/v1$/i, "/api");

  if (typeof window !== "undefined") {
    const browserHost = window.location.hostname;
    if (browserHost === "127.0.0.1" && normalized.includes("://localhost:")) {
      normalized = normalized.replace("://localhost:", "://127.0.0.1:");
    } else if (
      browserHost === "localhost" &&
      normalized.includes("://127.0.0.1:")
    ) {
      normalized = normalized.replace("://127.0.0.1:", "://localhost:");
    } else if (
      browserHost &&
      browserHost !== "localhost" &&
      browserHost !== "127.0.0.1"
    ) {
      // When accessed from a mobile phone via LAN IP or tunnel, use Vite's same-origin /api proxy
      return "/api";
    }
  }

  return normalized;
}

export const API_BASE_URL = resolveApiBaseUrl();
export const APP_NAME = import.meta.env.VITE_APP_NAME || "BaseMarket";

// Pure in-memory token storage (strictly no localStorage / sessionStorage per GEMINI.md)
let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setRefreshToken(token: string | null): void {
  inMemoryRefreshToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = originalRequest?.url || "";
    const isAuthEndpoint =
      requestUrl.includes("/accounts/login/") ||
      requestUrl.includes("/accounts/register/") ||
      requestUrl.includes("/accounts/logout/") ||
      requestUrl.includes("/accounts/token/refresh/");

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      try {
        const { data } = await apiClient.post<{
          access: string;
          refresh?: string;
        }>(
          "/accounts/token/refresh/",
          inMemoryRefreshToken ? { refresh: inMemoryRefreshToken } : {}
        );
        if (data?.access) {
          setAccessToken(data.access);
          if (data.refresh) {
            setRefreshToken(data.refresh);
          }
          originalRequest.headers.Authorization = `Bearer ${data.access}`;
          return apiClient(originalRequest);
        }
      } catch {
        setAccessToken(null);
        setRefreshToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export interface StoreProfileDTO {
  id: number;
  store_name: string;
  shop_name: string;
  slug: string;
  legal_company_name: string;
  inn_pinfl: string;
  external_lider_seller_id: string | null;
  rating: string;
  is_active: boolean;
}

export interface UserProfileDTO {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  role: "SELLER" | "WAREHOUSE_MANAGER" | "ADMIN" | "warehouse" | string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_warehouse_manager?: boolean;
  is_verified_seller: boolean;
  store_profile: StoreProfileDTO | null;
  seller_profile: StoreProfileDTO | null;
}

export function isWarehouseManagerUser(user?: UserProfileDTO | null): boolean {
  if (!user) return false;
  const roleUpper = (user.role || "").toUpperCase();
  return Boolean(
    user.is_warehouse_manager ||
      user.is_staff ||
      user.is_superuser ||
      roleUpper === "WAREHOUSE_MANAGER" ||
      roleUpper === "WAREHOUSE" ||
      roleUpper === "ADMIN"
  );
}

export interface AuthResponseDTO {
  access: string;
  refresh?: string;
  user: UserProfileDTO;
}

export interface SellerRegisterPayloadDTO {
  username: string;
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  store_name: string;
  legal_company_name?: string;
  inn_pinfl?: string;
}

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  default_commission_rate: string;
  external_lider_category_id: string | null;
  is_active: boolean;
}

export interface ProductVariantDTO {
  id: number;
  product: number;
  product_title?: string;
  sku_code: string;
  color: string;
  size: string;
  barcode: string;
  in_stock: number;
  in_transit: number;
  reserved: number;
  sellable_stock: number;
  external_lider_sku_id: string | null;
}

export interface ProductDTO {
  id: number;
  seller?: number;
  seller_store_name?: string;
  seller_username?: string;
  title: string;
  description?: string;
  category?: number | null;
  category_name?: string;
  category_commission_rate?: string | null;
  mxik_code: string;
  external_lider_id: string | null;
  base_seller_price: string;
  base_price?: string;
  cost_price?: string;
  platform_commission_rate: string;
  platform_commission_amount?: string;
  offer_price: string;
  affiliate_fee?: string;
  targetolog_bonus?: string;
  net_seller_payout: string;
  net_seller_percentage?: string;
  direct_customer_price?: string;
  final_customer_price: string;
  sync_status: "PENDING" | "SYNCED" | "FAILED";
  last_synced_at: string | null;
  is_active?: boolean;
  variants: ProductVariantDTO[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateProductVariantInputDTO {
  sku_code: string;
  color?: string;
  size?: string;
  barcode?: string;
}

export interface CreateProductPayloadDTO {
  title: string;
  mxik_code: string;
  category?: number | null;
  cost_price?: number | string;
  base_seller_price?: number | string;
  base_price?: number | string;
  offer_price?: number | string;
  affiliate_fee?: number | string;
  targetolog_bonus?: number | string;
  description?: string;
  variants: CreateProductVariantInputDTO[];
}

export interface UpdateProductPayloadDTO {
  title?: string;
  description?: string;
  category?: number | null;
  base_seller_price?: number | string;
  base_price?: number | string;
  cost_price?: number | string;
  affiliate_fee?: number | string;
  targetolog_bonus?: number | string;
  offer_price?: number | string;
  is_active?: boolean;
}

export interface CreateStockInInvoiceItemInputDTO {
  variant: number;
  quantity: number;
  declared_quantity?: number;
  declared_unit_cost?: number | string;
}

export interface CreateStockInInvoicePayloadDTO {
  warehouse_location?: string;
  expected_delivery_date?: string | null;
  notes?: string;
  items: CreateStockInInvoiceItemInputDTO[];
}

export interface PriceBreakdownDTO {
  base_seller_price: string;
  base_price?: string;
  platform_commission_rate: string;
  platform_commission_amount: string;
  net_seller_payout: string;
  net_seller_percentage?: string;
  offer_price: string;
  affiliate_fee?: string;
  targetolog_bonus?: string;
  direct_customer_price?: string;
  final_customer_price: string;
}

export interface StockInInvoiceDTO {
  id: number;
  invoice_number: string;
  seller?: number;
  seller_store_name?: string;
  seller_username?: string;
  status: "DRAFT" | "SUBMITTED" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  warehouse_location: string;
  notes?: string;
  expected_delivery_date: string | null;
  accepted_at?: string | null;
  accepted_by?: number | null;
  accepted_by_username?: string | null;
  created_at: string;
  updated_at?: string;
  items: {
    id: number;
    variant?: number;
    sku_code: string;
    product_title: string;
    declared_quantity: number;
    accepted_quantity: number;
    declared_unit_cost?: string;
  }[];
}

export interface AcceptStockInInvoicePayloadDTO {
  notes?: string;
  items?: {
    id: number;
    accepted_quantity: number;
  }[];
}

export interface RejectStockInInvoicePayloadDTO {
  notes?: string;
  reason?: string;
}

export interface StockMovementDTO {
  id: number;
  variant: number;
  sku_code: string;
  product_title: string;
  seller_store_name?: string;
  movement_type: string;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reference_id: string;
  notes: string;
  performed_by?: number | null;
  performed_by_username?: string | null;
  created_at: string;
}

export interface DeficitForecastDTO {
  id: number;
  sku_code: string;
  product_title: string;
  in_stock: number;
  in_transit: number;
  reserved: number;
  sellable_stock: number;
  average_daily_sales: string;
  days_until_stockout: number;
  recommended_restock_quantity: number;
  risk_level: "HEALTHY" | "WARNING" | "CRITICAL" | "OUT_OF_STOCK";
}

export interface SellerBalanceDTO {
  id: number | null;
  seller: number | null;
  store_name: string | null;
  available_balance: string;
  hold_balance: string;
  total_earned: string;
  total_withdrawn: string;
  updated_at: string | null;
}

export interface BalanceTransactionDTO {
  id: number;
  transaction_type: string;
  bucket: "AVAILABLE" | "HOLD";
  amount: string;
  reference_order_id: string;
  description: string;
  created_at: string;
}

export interface PayoutRequestDTO {
  id: number;
  seller: number;
  amount: string;
  destination_card_or_iban: string;
  recipient_name: string;
  status: "PENDING" | "PROCESSING" | "PAID" | "REJECTED";
  rejection_reason: string;
  processed_at: string | null;
  created_at: string;
}

export interface LiderSyncStatusDTO {
  api_url_configured: boolean;
  api_key_configured: boolean;
  webhook_secret_configured: boolean;
  lider_api_url: string | null;
  total_products: number;
  synced_products: number;
  pending_products: number;
  failed_products: number;
  last_synced_at: string | null;
}

export const authApi = {
  login: async (payload: { username: string; password: string }) => {
    const { data } = await apiClient.post<AuthResponseDTO>(
      "/accounts/login/",
      payload
    );
    setAccessToken(data.access);
    setRefreshToken(data.refresh ?? null);
    return data;
  },
  register: async (payload: SellerRegisterPayloadDTO) => {
    const { data } = await apiClient.post<AuthResponseDTO>(
      "/accounts/register/",
      payload
    );
    setAccessToken(data.access);
    setRefreshToken(data.refresh ?? null);
    return data;
  },
  logout: async () => {
    try {
      await apiClient.post("/accounts/logout/", {});
    } finally {
      setAccessToken(null);
      setRefreshToken(null);
    }
  },
  getMe: async () => {
    const { data } = await apiClient.get<UserProfileDTO>("/accounts/me/");
    return data;
  },
};

function unwrapPaginatedResults<T>(data: { results?: T[] } | T[]): T[] {
  if (Array.isArray(data)) {
    return data;
  }
  return data?.results ?? [];
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return `Backend server bilan aloqa o'rnatib bo'lmadi (${API_BASE_URL}).`;
    }
    const data = err.response.data;
    if (data && typeof data === "object") {
      if (typeof data.detail === "string" && data.detail.trim()) {
        return data.detail;
      }
      const messages: string[] = [];
      for (const [key, val] of Object.entries(data)) {
        if (Array.isArray(val) && val.length > 0) {
          const first = val[0];
          if (typeof first === "string") {
            messages.push(`${key}: ${first}`);
          } else if (first && typeof first === "object") {
            messages.push(`${key}: ${JSON.stringify(first)}`);
          }
        } else if (typeof val === "string") {
          messages.push(`${key}: ${val}`);
        } else if (val && typeof val === "object") {
          messages.push(`${key}: ${JSON.stringify(val)}`);
        }
      }
      if (messages.length > 0) {
        return messages.join(" | ");
      }
    }
  }
  return fallback;
}

export const catalogApi = {
  calculatePrice: async (payload: {
    base_seller_price: number;
    offer_price?: number;
    affiliate_fee?: number;
    category?: number | null;
    platform_commission_rate?: number | null;
  }) => {
    const fee = payload.affiliate_fee ?? payload.offer_price ?? 0;
    const { data } = await apiClient.post<PriceBreakdownDTO>(
      "/catalog/calculate-price/",
      {
        ...payload,
        base_price: payload.base_seller_price,
        offer_price: fee,
        affiliate_fee: fee,
      }
    );
    return data;
  },
  listCategories: async () => {
    const { data } = await apiClient.get<{ results?: CategoryDTO[] } | CategoryDTO[]>(
      "/catalog/categories/"
    );
    return unwrapPaginatedResults(data);
  },
  listProducts: async () => {
    const { data } = await apiClient.get<{ results?: ProductDTO[] } | ProductDTO[]>(
      "/catalog/products/"
    );
    return unwrapPaginatedResults(data);
  },
  getProduct: async (productId: number) => {
    const { data } = await apiClient.get<ProductDTO>(
      `/catalog/products/${productId}/`
    );
    return data;
  },
  createProduct: async (payload: CreateProductPayloadDTO) => {
    const basePrice =
      payload.base_seller_price ?? payload.base_price ?? payload.cost_price ?? 0;
    const affiliateFee =
      payload.affiliate_fee ?? payload.targetolog_bonus ?? payload.offer_price ?? 0;
    const { data } = await apiClient.post<ProductDTO>("/catalog/products/", {
      ...payload,
      base_seller_price: basePrice,
      base_price: basePrice,
      cost_price: basePrice,
      affiliate_fee: affiliateFee,
      targetolog_bonus: affiliateFee,
      offer_price: affiliateFee,
    });
    return data;
  },
  updateProduct: async (productId: number, payload: UpdateProductPayloadDTO) => {
    const { data } = await apiClient.patch<ProductDTO>(
      `/catalog/products/${productId}/`,
      payload
    );
    return data;
  },
  listVariants: async () => {
    const { data } = await apiClient.get<
      { results?: ProductVariantDTO[] } | ProductVariantDTO[]
    >("/catalog/variants/");
    return unwrapPaginatedResults(data);
  },
  createVariant: async (
    payload: CreateProductVariantInputDTO & { product: number }
  ) => {
    const { data } = await apiClient.post<ProductVariantDTO>(
      "/catalog/variants/",
      payload
    );
    return data;
  },
};

export const warehouseApi = {
  listInvoices: async () => {
    const { data } = await apiClient.get<
      { results?: StockInInvoiceDTO[] } | StockInInvoiceDTO[]
    >("/warehouse/invoices/");
    return unwrapPaginatedResults(data);
  },
  createInvoice: async (payload: CreateStockInInvoicePayloadDTO) => {
    const normalizedItems = payload.items.map((item) => ({
      ...item,
      quantity: item.quantity,
      declared_quantity: item.declared_quantity ?? item.quantity,
    }));
    const { data } = await apiClient.post<StockInInvoiceDTO>(
      "/warehouse/invoices/",
      {
        warehouse_location:
          payload.warehouse_location?.trim() ||
          "Tashkent Main Fulfillment Hub",
        expected_delivery_date: payload.expected_delivery_date || null,
        notes: payload.notes?.trim() || "",
        items: normalizedItems,
      }
    );
    return data;
  },
  acceptInvoice: async (
    invoiceId: number,
    payload?: AcceptStockInInvoicePayloadDTO | string
  ) => {
    const body: AcceptStockInInvoicePayloadDTO =
      typeof payload === "string" ? { notes: payload } : payload ?? {};
    const { data } = await apiClient.post<StockInInvoiceDTO>(
      `/warehouse/invoices/${invoiceId}/accept/`,
      body
    );
    return data;
  },
  rejectInvoice: async (
    invoiceId: number,
    payload?: RejectStockInInvoicePayloadDTO | string
  ) => {
    const body: RejectStockInInvoicePayloadDTO =
      typeof payload === "string" ? { notes: payload } : payload ?? {};
    const { data } = await apiClient.post<StockInInvoiceDTO>(
      `/warehouse/invoices/${invoiceId}/reject/`,
      body
    );
    return data;
  },
  listMovements: async () => {
    const { data } = await apiClient.get<
      { results?: StockMovementDTO[] } | StockMovementDTO[]
    >("/warehouse/movements/");
    return unwrapPaginatedResults(data);
  },
  listProductMovements: async (productId: number) => {
    const { data } = await apiClient.get<
      { results?: StockMovementDTO[] } | StockMovementDTO[]
    >("/warehouse/movements/", {
      params: { product: productId },
    });
    return unwrapPaginatedResults(data);
  },
  listDeficits: async () => {
    const { data } = await apiClient.get<
      { results?: DeficitForecastDTO[] } | DeficitForecastDTO[]
    >("/warehouse/deficit-forecasts/");
    return unwrapPaginatedResults(data);
  },
};

export interface CreatePayoutRequestPayloadDTO {
  amount: number | string;
  destination_card_or_iban: string;
  recipient_name: string;
}

export const financeApi = {
  getBalance: async () => {
    const { data } = await apiClient.get<SellerBalanceDTO>("/finance/balance/");
    return data;
  },
  listTransactions: async () => {
    const { data } = await apiClient.get<
      { results?: BalanceTransactionDTO[] } | BalanceTransactionDTO[]
    >("/finance/transactions/");
    return unwrapPaginatedResults(data);
  },
  listPayouts: async () => {
    const { data } = await apiClient.get<
      { results?: PayoutRequestDTO[] } | PayoutRequestDTO[]
    >("/finance/payouts/");
    return unwrapPaginatedResults(data);
  },
  createPayout: async (payload: CreatePayoutRequestPayloadDTO) => {
    const { data } = await apiClient.post<PayoutRequestDTO>(
      "/finance/payouts/",
      payload
    );
    return data;
  },
};

export const syncApi = {
  getStatus: async () => {
    const { data } = await apiClient.get<LiderSyncStatusDTO>("/sync/status/");
    return data;
  },
  pullProducts: async () => {
    const { data } = await apiClient.post("/sync/pull-products/");
    return data;
  },
  pushStock: async () => {
    const { data } = await apiClient.post("/sync/push-stock/");
    return data;
  },
};
