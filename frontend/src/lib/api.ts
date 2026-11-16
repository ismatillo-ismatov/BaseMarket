import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
export const APP_NAME = import.meta.env.VITE_APP_NAME || "BaseMarket";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("basemarket_access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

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
  store_name: string;
  available_balance: string;
  hold_balance: string;
  total_earned: string;
  total_withdrawn: string;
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
