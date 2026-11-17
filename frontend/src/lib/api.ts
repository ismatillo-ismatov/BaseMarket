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
    }
  }

  return normalized;
}

export const API_BASE_URL = resolveApiBaseUrl();
export const APP_NAME = import.meta.env.VITE_APP_NAME || "BaseMarket";

// Pure in-memory token storage (strictly no localStorage / sessionStorage per GEMINI.md)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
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
        const { data } = await apiClient.post<{ access: string }>(
          "/accounts/token/refresh/",
          {}
        );
        if (data?.access) {
          setAccessToken(data.access);
          originalRequest.headers.Authorization = `Bearer ${data.access}`;
          return apiClient(originalRequest);
        }
      } catch {
        setAccessToken(null);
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
  role: "SELLER" | "WAREHOUSE_MANAGER" | "ADMIN";
  is_verified_seller: boolean;
  store_profile: StoreProfileDTO | null;
  seller_profile: StoreProfileDTO | null;
}

export interface AuthResponseDTO {
  access: string;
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

export interface ProductVariantDTO {
  id: number;
  product: number;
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
  title: string;
  category_name?: string;
  mxik_code: string;
  external_lider_id: string | null;
  base_seller_price: string;
  platform_commission_rate: string;
  offer_price: string;
  net_seller_payout: string;
  final_customer_price: string;
  sync_status: "PENDING" | "SYNCED" | "FAILED";
  last_synced_at: string | null;
  variants: ProductVariantDTO[];
}

export interface PriceBreakdownDTO {
  base_seller_price: string;
  platform_commission_rate: string;
  platform_commission_amount: string;
  net_seller_payout: string;
  offer_price: string;
  final_customer_price: string;
}

export interface StockInInvoiceDTO {
  id: number;
  invoice_number: string;
  status: "DRAFT" | "SUBMITTED" | "ACCEPTED" | "CANCELLED";
  warehouse_location: string;
  expected_delivery_date: string | null;
  created_at: string;
  items: {
    id: number;
    sku_code: string;
    product_title: string;
    declared_quantity: number;
    accepted_quantity: number;
  }[];
}

export interface StockMovementDTO {
  id: number;
  variant: number;
  sku_code: string;
  product_title: string;
  movement_type: string;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reference_id: string;
  notes: string;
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
    return data;
  },
  register: async (payload: SellerRegisterPayloadDTO) => {
    const { data } = await apiClient.post<AuthResponseDTO>(
      "/accounts/register/",
      payload
    );
    setAccessToken(data.access);
    return data;
  },
  logout: async () => {
    try {
      await apiClient.post("/accounts/logout/", {});
    } finally {
      setAccessToken(null);
    }
  },
  getMe: async () => {
    const { data } = await apiClient.get<UserProfileDTO>("/accounts/me/");
    return data;
  },
};

export const catalogApi = {
  calculatePrice: async (payload: {
    base_seller_price: number;
    offer_price: number;
    platform_commission_rate?: number | null;
  }) => {
    const { data } = await apiClient.post<PriceBreakdownDTO>(
      "/catalog/calculate-price/",
      payload
    );
    return data;
  },
  listProducts: async () => {
    const { data } = await apiClient.get<{ results: ProductDTO[] }>(
      "/catalog/products/"
    );
    return data.results ?? [];
  },
};

export const warehouseApi = {
  listInvoices: async () => {
    const { data } = await apiClient.get<{ results: StockInInvoiceDTO[] }>(
      "/warehouse/invoices/"
    );
    return data.results ?? [];
  },
  listMovements: async () => {
    const { data } = await apiClient.get<{ results: StockMovementDTO[] }>(
      "/warehouse/movements/"
    );
    return data.results ?? [];
  },
  listDeficits: async () => {
    const { data } = await apiClient.get<{ results: DeficitForecastDTO[] }>(
      "/warehouse/deficit-forecasts/"
    );
    return data.results ?? [];
  },
};

export const financeApi = {
  getBalance: async () => {
    const { data } = await apiClient.get<SellerBalanceDTO>("/finance/balance/");
    return data;
  },
  listTransactions: async () => {
    const { data } = await apiClient.get<{ results: BalanceTransactionDTO[] }>(
      "/finance/transactions/"
    );
    return data.results ?? [];
  },
  listPayouts: async () => {
    const { data } = await apiClient.get<{ results: PayoutRequestDTO[] }>(
      "/finance/payouts/"
    );
    return data.results ?? [];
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
