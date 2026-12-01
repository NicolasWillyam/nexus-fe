"use client";

import { use, useState, useEffect, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import StockAIExplanationPanel, { StockQuote } from "@/components/StockAIExplanationPanel";
import { ArrowLeft, Search, Layers, TrendingUp, TrendingDown } from "lucide-react";

interface StockDetailPageProps {
  params: Promise<{
    symbol: string;
  }>;
}

export default function StockDetailPage({ params }: StockDetailPageProps) {
  const router = useRouter();
  const unwrappedParams = use(params);
  const currentSymbol = (unwrappedParams.symbol || "AAPL").toUpperCase();

  const [allStocks, setAllStocks] = useState<StockQuote[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockQuote | null>(null);
  const [isKnownStock, setIsKnownStock] = useState<boolean | null | undefined>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let isMounted = true;
    const fetchStocks = async () => {
      try {
        const response = await apiClient.get("stocks");
        if (isMounted && Array.isArray(response.data)) {
          setAllStocks(response.data);
          const found =
            response.data.find((s: StockQuote) => s.symbol.toUpperCase() === currentSymbol) ||
            null;
          setSelectedStock(found);
          setIsKnownStock(Boolean(found));
        }
      } catch {
        if (isMounted) {
          setIsKnownStock(undefined);
        }
      }
    };
    fetchStocks();
    return () => {
      isMounted = false;
    };
  }, [currentSymbol]);

  const filteredList = allStocks.filter(
    (s) =>
      s.symbol.toUpperCase().includes(searchTerm.toUpperCase()) ||
      s.company_name?.toUpperCase().includes(searchTerm.toUpperCase())
  );

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const term = searchTerm.trim().toUpperCase();
    if (!term) return;

    const exactMatch = allStocks.find((s) => s.symbol.toUpperCase() === term);
    const targetSymbol = exactMatch
      ? exactMatch.symbol
      : filteredList.length === 1
      ? filteredList[0].symbol
      : term;

    setSearchTerm("");
    router.push(`/stocks/${encodeURIComponent(targetSymbol)}`);
  };

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader />
        <main className="flex-1 space-y-6 p-6 max-w-7xl w-full mx-auto">
      {/* Navigation & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/preview"
            className="flex h-9 w-9 items-center justify-center rounded-lg border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Quay lại Price Matrix Preview"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Chi tiết Cổ phiếu & AI Phân tích
            </h1>
            <p className="text-xs text-muted-foreground">
              Đánh giá chuyên sâu từng mã cổ phiếu kết hợp AI Guardrails & Dữ liệu kỹ thuật
            </p>
          </div>
        </div>

        {/* Quick Stock Selector */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="stock-detail-search"
              name="stockDetailSearch"
              type="text"
              placeholder="Tìm mã rồi nhấn Enter (ví dụ: TSLA, NVDA)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-md border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {searchTerm && filteredList.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg">
                {filteredList.slice(0, 8).map((stock) => (
                  <Link
                    key={stock.symbol}
                    href={`/stocks/${stock.symbol}`}
                    onClick={() => setSearchTerm("")}
                    className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs hover:bg-muted transition-colors"
                  >
                    <span className="font-mono font-bold text-primary">{stock.symbol}</span>
                    <span className="truncate max-w-[140px] text-muted-foreground">{stock.company_name}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Tìm
          </button>
        </form>
      </div>

      {/* Stock Overview Mini Banner */}
      {selectedStock && (
        <div className="rounded-xl border bg-card p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-mono font-bold text-lg shadow-sm">
              {selectedStock.symbol}
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground leading-tight">{selectedStock.company_name}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sàn: {selectedStock.market || "NYSE/NASDAQ"} • Ngành: {selectedStock.industry || "Chứng khoán"}
              </p>
            </div>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-extrabold font-mono text-foreground">
              ${Number(selectedStock.current_price).toFixed(2)}
            </span>
            <span
              className={`flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${
                selectedStock.change_percent >= 0
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
              }`}
            >
              {selectedStock.change_percent >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {selectedStock.change_percent >= 0 ? "+" : ""}
              {Number(selectedStock.change_amount).toFixed(2)} ({selectedStock.change_percent >= 0 ? "+" : ""}
              {Number(selectedStock.change_percent).toFixed(2)}%)
            </span>
          </div>
        </div>
      )}

      {/* Main AI Explanation Panel */}
      <StockAIExplanationPanel
        symbol={currentSymbol}
        companyName={selectedStock?.company_name}
        isKnownStock={isKnownStock}
      />

      {/* Quick links to popular stocks */}
      <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1 font-medium">
          <Layers className="h-3.5 w-3.5" /> Xem nhanh các mã phổ biến:
        </span>
        {["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "TSLA", "META", "AVGO", "KO", "COST"].map((s) => (
          <Link
            key={s}
            href={`/stocks/${s}`}
            className={`rounded-md px-2.5 py-1 font-mono font-semibold transition-colors ${
              s === currentSymbol
                ? "bg-primary text-primary-foreground"
                : "border bg-background hover:bg-muted text-foreground"
            }`}
          >
            {s}
          </Link>
        ))}
      </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
