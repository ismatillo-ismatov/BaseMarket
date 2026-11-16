import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  SidebarLayout,
  type DashboardSectionKey,
} from "@/components/layout/SidebarLayout";
import { OverviewSection } from "@/components/dashboard/OverviewSection";
import { ProductsSection } from "@/components/dashboard/ProductsSection";
import { WarehouseSection } from "@/components/dashboard/WarehouseSection";
import { FinanceSection } from "@/components/dashboard/FinanceSection";
import { LiderSyncSection } from "@/components/dashboard/LiderSyncSection";
import {
  catalogApi,
  financeApi,
  syncApi,
  warehouseApi,
} from "@/lib/api";

export const App: React.FC = () => {
  const [activeSection, setActiveSection] =
    useState<DashboardSectionKey>("overview");

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: catalogApi.listProducts,
    retry: false,
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices"],
    queryFn: warehouseApi.listInvoices,
    retry: false,
  });

  const { data: deficits = [] } = useQuery({
    queryKey: ["deficits"],
    queryFn: warehouseApi.listDeficits,
    retry: false,
  });

  const { data: balance } = useQuery({
    queryKey: ["balance"],
    queryFn: financeApi.getBalance,
    retry: false,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ["transactions"],
    queryFn: financeApi.listTransactions,
    retry: false,
  });

  const { data: syncStatus, refetch: refetchSyncStatus } = useQuery({
    queryKey: ["lider-sync-status"],
    queryFn: syncApi.getStatus,
    retry: false,
  });

  const storeName = balance?.store_name || "BaseMarket Partner Store";
  const liderConnected = Boolean(
    syncStatus?.api_url_configured && syncStatus?.api_key_configured
  );

  return (
    <SidebarLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      storeName={storeName}
      liderConnected={liderConnected}
    >
      {activeSection === "overview" && (
        <OverviewSection
          balance={balance}
          products={products}
          deficits={deficits}
        />
      )}
      {activeSection === "products" && <ProductsSection products={products} />}
      {activeSection === "warehouse" && (
        <WarehouseSection invoices={invoices} deficits={deficits} />
      )}
      {activeSection === "finance" && (
        <FinanceSection balance={balance} transactions={transactions} />
      )}
      {activeSection === "lider-sync" && (
        <LiderSyncSection
          syncStatus={syncStatus}
          onRefreshStatus={() => void refetchSyncStatus()}
        />
      )}
    </SidebarLayout>
  );
};

export default App;
