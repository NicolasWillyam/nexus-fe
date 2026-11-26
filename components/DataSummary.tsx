"use client";

import React, { useEffect, useState, useCallback } from "react";

interface SummaryData {
  stocks_count: number;
  trading_days: number;
  latest_data: string;
  status: string;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/v1";

function formatDateVN(rawDate: unknown): string {
  if (!rawDate || typeof rawDate !== "string") return "--/--/----";
  // Xử lý định dạng YYYY-MM-DD từ Backend thành DD/MM/YYYY
  const datePart = rawDate.split("T")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return rawDate;
}

export default function DataSummary() {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      // 1. Gọi song song /stocks và /health
      const [stocksRes, healthRes] = await Promise.allSettled([
        fetch(`${API_BASE}/stocks`),
        fetch(`${API_BASE}/data-pipeline/data-pipeline/health`),
      ]);

      // Lấy danh sách mã cổ phiếu (Stocks)
      let stocksCount = 0;
      let symbols: string[] = [];
      if (stocksRes.status === "fulfilled" && stocksRes.value.ok) {
        const stocksJson = await stocksRes.value.json();
        const list = Array.isArray(stocksJson)
          ? stocksJson
          : stocksJson?.items || stocksJson?.data || [];
        stocksCount = list.length;
        symbols = list
          .map((item: { symbol?: string }) => item.symbol)
          .filter((s: unknown): s is string => typeof s === "string");
      }

      // Lấy Status & Latest Data từ /health (trường latest_price_date)
      let statusText = "Unknown";
      let latestDateRaw: unknown = null;
      let fallbackRecords = 0;

      if (healthRes.status === "fulfilled" && healthRes.value.ok) {
        const healthJson = await healthRes.value.json();
        if (typeof healthJson?.status === "string" && healthJson.status.trim()) {
          statusText =
            healthJson.status.charAt(0).toUpperCase() +
            healthJson.status.slice(1).toLowerCase();
        }
        latestDateRaw = healthJson?.latest_price_date ?? null;
        if (typeof healthJson?.total_records === "number") {
          fallbackRecords = healthJson.total_records;
        }
      }

      // 2. Gọi /cleaned-price-matrix kèm query ?symbols=... để lấy trading_days_count
      let tradingDays = 0;
      if (symbols.length > 0) {
        const query = symbols
          .map((s) => `symbols=${encodeURIComponent(s)}`)
          .join("&");
        const matrixRes = await fetch(
          `${API_BASE}/data-pipeline/cleaned-price-matrix?${query}`
        ).catch(() => null);

        if (matrixRes && matrixRes.ok) {
          const matrixJson = await matrixRes.json();
          if (typeof matrixJson?.trading_days_count === "number") {
            tradingDays = matrixJson.trading_days_count;
          } else if (Array.isArray(matrixJson?.data)) {
            tradingDays = matrixJson.data.length;
          }
        }
      }

      // Dự phòng nếu chưa lấy được trading_days_count từ matrix
      if (tradingDays === 0 && fallbackRecords > 0) {
        tradingDays = fallbackRecords;
      }

      const anySuccess =
        (stocksRes.status === "fulfilled" && stocksRes.value.ok) ||
        (healthRes.status === "fulfilled" && healthRes.value.ok);

      if (!anySuccess) {
        throw new Error("Không thể kết nối đến Backend API");
      }

      setSummary({
        stocks_count: stocksCount,
        trading_days: tradingDays,
        latest_data: formatDateVN(latestDateRaw),
        status: statusText,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi tải dữ liệu tổng quan"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const isHealthy =
    summary?.status?.toLowerCase() === "healthy" ||
    summary?.status?.toLowerCase() === "ok";

  if (loading) {
    return (
      <div className="w-full rounded-2xl bg-[#0B1221] border border-slate-800/80 p-6 animate-pulse">
        <div className="h-4 w-32 bg-slate-800 rounded mb-6"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-xl bg-slate-900/90 border border-slate-800/60"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="w-full rounded-2xl bg-gradient-to-br from-[#0D1627] via-[#0A111E] to-[#080E1A] border border-slate-800/90 p-6 shadow-lg shadow-black/20">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-white tracking-wide">
              Nexus Data
            </h2>
            <p className="text-xs text-slate-400">
              Tổng quan kho dữ liệu thị trường & trạng thái đồng bộ
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchSummary(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <svg
            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-cyan-400" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          {refreshing ? "Đang tải..." : "Cập nhật"}
        </button>
      </div>

      {/* Thông báo lỗi nếu mất kết nối BE */}
      {error && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error} — Vui lòng kiểm tra server Backend tại {API_BASE}.
        </div>
      )}

      {/* Grid 4 thẻ chỉ số */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Stocks */}
        <div className="rounded-xl bg-[#0F182B]/90 hover:bg-[#131E35] border border-slate-800/80 p-4 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Stocks</span>
            <span className="text-cyan-400/80 text-xs font-mono">TICKERS</span>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {summary?.stocks_count ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Mã cổ phiếu đang lưu trữ
          </div>
        </div>

        {/* 2. Trading Days */}
        <div className="rounded-xl bg-[#0F182B]/90 hover:bg-[#131E35] border border-slate-800/80 p-4 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">
              Trading Days
            </span>
            <span className="text-indigo-400/80 text-xs font-mono">SESSIONS</span>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {summary?.trading_days ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Số phiên dữ liệu lịch sử
          </div>
        </div>

        {/* 3. Latest Data */}
        <div className="rounded-xl bg-[#0F182B]/90 hover:bg-[#131E35] border border-slate-800/80 p-4 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">
              Latest Data
            </span>
            <span className="text-amber-400/80 text-xs font-mono">DATE</span>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {summary?.latest_data ?? "--/--/----"}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ngày cập nhật gần nhất
          </div>
        </div>

        {/* 4. Status */}
        <div className="rounded-xl bg-[#0F182B]/90 hover:bg-[#131E35] border border-slate-800/80 p-4 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Status</span>
            <span className="text-emerald-400/80 text-xs font-mono">PIPELINE</span>
          </div>
          <div className="mt-1">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold border ${
                isHealthy
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isHealthy
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              ></span>
              {summary?.status ?? "Unknown"}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-2">
            Tình trạng đồng bộ hệ thống
          </div>
        </div>
      </div>
    </section>
  );
}