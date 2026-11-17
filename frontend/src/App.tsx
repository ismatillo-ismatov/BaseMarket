import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SidebarLayout,
  type DashboardSectionKey,
} from "@/components/layout/SidebarLayout";
import { AuthPage } from "@/components/auth/AuthPage";
import { OverviewSection } from "@/components/dashboard/OverviewSection";
import { ProductsSection } from "@/components/dashboard/ProductsSection";
import { WarehouseSection } from "@/components/dashboard/WarehouseSection";
import { FinanceSection } from "@/components/dashboard/FinanceSection";
import { LiderSyncSection } from "@/components/dashboard/LiderSyncSection";
import {
  authApi,
  catalogApi,
  financeApi,
  syncApi,
  warehouseApi,
  type UserProfileDTO,
} from "@/lib/api";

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

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ["products"],
    queryFn: catalogApi.listProducts,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: invoices = [], isLoading: invoicesLoading } = useQuery({
    queryKey: ["invoices"],
    queryFn: warehouseApi.listInvoices,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: movements = [], isLoading: movementsLoading } = useQuery({
    queryKey: ["movements"],
    queryFn: warehouseApi.listMovements,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: deficits = [], isLoading: deficitsLoading } = useQuery({
    queryKey: ["deficits"],
    queryFn: warehouseApi.listDeficits,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: balance, isLoading: balanceLoading } = useQuery({
    queryKey: ["balance"],
    queryFn: financeApi.getBalance,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: transactions = [], isLoading: transactionsLoading } = useQuery({
    queryKey: ["transactions"],
    queryFn: financeApi.listTransactions,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: payouts = [], isLoading: payoutsLoading } = useQuery({
    queryKey: ["payouts"],
    queryFn: financeApi.listPayouts,
    enabled: isAuthenticated,
    retry: false,
  });

  const {
    data: syncStatus,
    isLoading: syncLoading,
    refetch: refetchSyncStatus,
  } = useQuery({
    queryKey: ["lider-sync-status"],
    queryFn: syncApi.getStatus,
    enabled: isAuthenticated,
    retry: false,
  });

  const handleAuthSuccess = (user: UserProfileDTO) => {
    queryClient.setQueryData(["auth-me"], user);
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

  return (
    <SidebarLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      user={currentUser}
      liderConnected={liderConnected}
      onLogout={() => void handleLogout()}
    >
      {activeSection === "overview" && (
        <OverviewSection
          balance={balance}
          products={products}
          deficits={deficits}
          transactions={transactions}
          isLoading={
            balanceLoading ||
            productsLoading ||
            deficitsLoading ||
            transactionsLoading
          }
        />
      )}
      {activeSection === "products" && (
        <ProductsSection products={products} isLoading={productsLoading} />
      )}
      {activeSection === "warehouse" && (
        <WarehouseSection
          invoices={invoices}
          movements={movements}
          deficits={deficits}
          isLoading={invoicesLoading || movementsLoading || deficitsLoading}
        />
      )}
      {activeSection === "finance" && (
        <FinanceSection
          balance={balance}
          transactions={transactions}
          payouts={payouts}
          isLoading={balanceLoading || transactionsLoading || payoutsLoading}
        />
      )}
      {activeSection === "lider-sync" && (
        <LiderSyncSection
          syncStatus={syncStatus}
          isLoading={syncLoading}
          onRefreshStatus={() => void refetchSyncStatus()}
        />
      )}
    </SidebarLayout>
  );
};

export default App;
