import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SidebarLayout,
  type DashboardSectionKey,
  type WarehouseManagerSectionKey,
} from "@/components/layout/SidebarLayout";
import { AuthPage } from "@/components/auth/AuthPage";
import { OverviewSection } from "@/components/dashboard/OverviewSection";
import { ProductsSection } from "@/components/dashboard/ProductsSection";
import { WarehouseSection } from "@/components/dashboard/WarehouseSection";
import { WarehouseManagerSection } from "@/components/dashboard/WarehouseManagerSection";
import { FinanceSection } from "@/components/dashboard/FinanceSection";
import { LiderSyncSection } from "@/components/dashboard/LiderSyncSection";
import {
  authApi,
  catalogApi,
  financeApi,
  isWarehouseManagerUser,
  syncApi,
  warehouseApi,
  type UserProfileDTO,
} from "@/lib/api";

const WAREHOUSE_SECTIONS: WarehouseManagerSectionKey[] = [
  "warehouse-pending",
  "warehouse-accepted",
  "warehouse-movements",
];

export const App: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeSection, setActiveSection] =
    useState<DashboardSectionKey>("overview");

  const {
    data: currentUser,
    isLoading: authLoading,
    isError: authError,
  } = useQuery({
    queryKey: ["auth-me"],
    queryFn: authApi.getMe,
    retry: false,
  });

  const isAuthenticated = Boolean(currentUser && !authError);
  const isWarehouseManager = isWarehouseManagerUser(currentUser);

  useEffect(() => {
    if (!currentUser) return;
    const isWhTab = WAREHOUSE_SECTIONS.includes(
      activeSection as WarehouseManagerSectionKey
    );
    if (isWarehouseManager && !isWhTab) {
      setActiveSection("warehouse-pending");
    } else if (!isWarehouseManager && isWhTab) {
      setActiveSection("overview");
    }
  }, [currentUser, isWarehouseManager, activeSection]);

  const {
    data: products = [],
    isLoading: productsLoading,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: ["products"],
    queryFn: catalogApi.listProducts,
    enabled: isAuthenticated,
    retry: false,
  });

  const {
    data: invoices = [],
    isLoading: invoicesLoading,
    refetch: refetchInvoices,
  } = useQuery({
    queryKey: ["invoices"],
    queryFn: warehouseApi.listInvoices,
    enabled: isAuthenticated,
    retry: false,
  });

  const {
    data: movements = [],
    isLoading: movementsLoading,
    refetch: refetchMovements,
  } = useQuery({
    queryKey: ["movements"],
    queryFn: warehouseApi.listMovements,
    enabled: isAuthenticated,
    retry: false,
  });

  const {
    data: deficits = [],
    isLoading: deficitsLoading,
    refetch: refetchDeficits,
  } = useQuery({
    queryKey: ["deficits"],
    queryFn: warehouseApi.listDeficits,
    enabled: isAuthenticated && !isWarehouseManager,
    retry: false,
  });

  const { data: balance, isLoading: balanceLoading } = useQuery({
    queryKey: ["balance"],
    queryFn: financeApi.getBalance,
    enabled: isAuthenticated && !isWarehouseManager,
    retry: false,
  });

  const { data: transactions = [], isLoading: transactionsLoading } = useQuery({
    queryKey: ["transactions"],
    queryFn: financeApi.listTransactions,
    enabled: isAuthenticated && !isWarehouseManager,
    retry: false,
  });

  const { data: payouts = [], isLoading: payoutsLoading } = useQuery({
    queryKey: ["payouts"],
    queryFn: financeApi.listPayouts,
    enabled: isAuthenticated && !isWarehouseManager,
    retry: false,
  });

  const {
    data: syncStatus,
    isLoading: syncLoading,
    refetch: refetchSyncStatus,
  } = useQuery({
    queryKey: ["lider-sync-status"],
    queryFn: syncApi.getStatus,
    enabled: isAuthenticated && !isWarehouseManager,
    retry: false,
  });

  const handleAuthSuccess = (user: UserProfileDTO) => {
    queryClient.setQueryData(["auth-me"], user);
    setActiveSection(
      isWarehouseManagerUser(user) ? "warehouse-pending" : "overview"
    );
    void queryClient.invalidateQueries();
  };

  const handleLogout = async () => {
    await authApi.logout();
    queryClient.setQueryData(["auth-me"], null);
    queryClient.removeQueries({
      predicate: (q) => q.queryKey[0] !== "auth-me",
    });
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <p className="text-sm font-medium">Avtorizatsiya tekshirilmoqda...</p>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const liderConnected = Boolean(
    syncStatus?.api_url_configured && syncStatus?.api_key_configured
  );

  const effectiveWarehouseTab: WarehouseManagerSectionKey =
    WAREHOUSE_SECTIONS.includes(activeSection as WarehouseManagerSectionKey)
      ? (activeSection as WarehouseManagerSectionKey)
      : "warehouse-pending";

  return (
    <SidebarLayout
      activeSection={
        isWarehouseManager ? effectiveWarehouseTab : activeSection
      }
      onSelectSection={setActiveSection}
      user={currentUser}
      liderConnected={liderConnected}
      onLogout={() => void handleLogout()}
    >
      {isWarehouseManager ? (
        <WarehouseManagerSection
          invoices={invoices}
          movements={movements}
          products={products}
          activeTab={effectiveWarehouseTab}
          onSelectTab={(tab) => setActiveSection(tab)}
          isLoading={invoicesLoading || movementsLoading || productsLoading}
          onRefetch={() => {
            void refetchInvoices();
            void refetchMovements();
            void refetchProducts();
          }}
        />
      ) : (
        <>
          {activeSection === "overview" && (
            <OverviewSection
              balance={balance}
              products={products}
              deficits={deficits}
              transactions={transactions}
              onNavigate={(section) => setActiveSection(section)}
              isLoading={
                balanceLoading ||
                productsLoading ||
                deficitsLoading ||
                transactionsLoading
              }
            />
          )}
          {activeSection === "products" && (
            <ProductsSection
              products={products}
              isLoading={productsLoading}
              onRefetch={() => {
                void refetchProducts();
                void refetchSyncStatus();
              }}
            />
          )}
          {activeSection === "warehouse" && (
            <WarehouseSection
              invoices={invoices}
              movements={movements}
              deficits={deficits}
              products={products}
              isLoading={invoicesLoading || movementsLoading || deficitsLoading}
              onRefetch={() => {
                void refetchInvoices();
                void refetchMovements();
                void refetchDeficits();
                void refetchProducts();
              }}
            />
          )}
          {activeSection === "finance" && (
            <FinanceSection
              balance={balance}
              transactions={transactions}
              payouts={payouts}
              isLoading={
                balanceLoading || transactionsLoading || payoutsLoading
              }
            />
          )}
          {activeSection === "lider-sync" && (
            <LiderSyncSection
              syncStatus={syncStatus}
              user={currentUser}
              isLoading={syncLoading}
              onRefreshStatus={() => void refetchSyncStatus()}
              onLogout={() => void handleLogout()}
            />
          )}
        </>
      )}
    </SidebarLayout>
  );
};

export default App;
