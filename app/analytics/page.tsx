"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { apiClient } from "@/lib/api";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart3,
  RefreshCw,
  LineChart as LineChartIcon,
  Info,
} from "lucide-react";
import {
  RiskReturnChart,
  type RiskReturnPoint,
} from "@/components/RiskReturnChart";
import { RealtimePriceBoard } from "@/components/RealtimePriceBoard";
import { IntradayPriceChart } from "@/components/IntradayPriceChart";
import { usePriceStream } from "@/hooks/usePriceStream";
import {
  createDemoAnalyticsResponse,
  DEFAULT_ANALYTICS_SYMBOLS,
  isValidIndustryLabel,
  resolveStockSector,
  type AnalyticsSummaryResponse,
} from "@/lib/analytics-data";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

interface StockIndustryItem {
  symbol: string;
  industry?: string | null;
}

const DEFAULT_BENCHMARK = "AAPL";
const STROKE_COLORS = [
  "#2563eb",
  "#16a34a",
  "#dc2626",
  "#d97706",
  "#9333ea",
  "#0891b2",
  "#db2777",
  "#4f46e5",
  "#65a30d",
  "#ea580c",
  "#0d9488",
  "#7c3aed",
  "#0284c7",
  "#15803d",
  "#b91c1c",
  "#b45309",
  "#7e22ce",
  "#0e7490",
  "#be185d",
  "#4338ca",
  "#4d7c0f",
  "#c2410c",
  "#0f766e",
  "#6d28d9",
];

export default function StockAnalyticsPage() {
  const [selectedSymbols] = useState<string[]>(DEFAULT_ANALYTICS_SYMBOLS);
  const [benchmark] = useState<string>(DEFAULT_BENCHMARK);
  const [days, setDays] = useState<number>(252);

  const [rawResponse, setRawResponse] =
    useState<AnalyticsSummaryResponse | null>(null);
  const [industryBySymbol, setIndustryBySymbol] = useState<
    Record<string, string>
  >({});
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [streamEnabled, setStreamEnabled] = useState<boolean>(true);
  const [activeStreamSymbol, setActiveStreamSymbol] = useState<string>(
    DEFAULT_ANALYTICS_SYMBOLS[0],
  );

  const {
    prices: livePrices,
    history: livePriceHistory,
    status: streamStatus,
    error: streamError,
    lastUpdated: streamLastUpdated,
    reconnect: reconnectStream,
  } = usePriceStream({
    symbols: selectedSymbols,
    enabled: streamEnabled,
  });

  const loadAnalyticsData = useCallback(async () => {
    if (selectedSymbols.length === 0) {
      return null;
    }

    try {
      const params = new URLSearchParams();
      selectedSymbols.forEach((s) => params.append("symbols", s));
      params.append("benchmark_symbol", benchmark);
      params.append("days", days.toString());

      const [analyticsResult, stocksResult] = await Promise.allSettled([
        apiClient.get<AnalyticsSummaryResponse>(
          `/analytics/stock-summary?${params.toString()}`,
        ),
        apiClient.get<StockIndustryItem[]>("/stocks"),
      ]);

      let nextIndustryMap: Record<string, string> | null = null;
      if (
        stocksResult.status === "fulfilled" &&
        Array.isArray(stocksResult.value.data)
      ) {
        const map: Record<string, string> = {};
        for (const item of stocksResult.value.data) {
          const sym = item.symbol?.trim().toUpperCase();
          const ind = item.industry?.trim();
          if (sym && ind && isValidIndustryLabel(ind)) {
            map[sym] = ind;
          }
        }
        nextIndustryMap = map;
      }

      if (
        analyticsResult.status === "fulfilled" &&
        analyticsResult.value.data?.data &&
        Object.keys(analyticsResult.value.data.data).length > 0
      ) {
        return {
          response: analyticsResult.value.data,
          demoMode: false,
          industryMap: nextIndustryMap,
        };
      }

      if (analyticsResult.status === "rejected") {
        console.warn(
          "Backend analytics API chưa sẵn sàng, chuyển sang dữ liệu demo:",
          analyticsResult.reason?.message ?? "Network Error",
        );
      }

      return {
        response: createDemoAnalyticsResponse(selectedSymbols, benchmark, days),
        demoMode: true,
        industryMap: nextIndustryMap,
      };
    } catch (error) {
      console.warn("Sử dụng dữ liệu mẫu Analytics:", error);
      return {
        response: createDemoAnalyticsResponse(selectedSymbols, benchmark, days),
        demoMode: true,
        industryMap: null,
      };
    }
  }, [selectedSymbols, benchmark, days]);

  useEffect(() => {
    let cancelled = false;

    void loadAnalyticsData().then((result) => {
      if (cancelled || !result) return;
      if (result.industryMap) {
        setIndustryBySymbol(result.industryMap);
      }
      setRawResponse(result.response);
      setIsDemoMode(result.demoMode);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [loadAnalyticsData]);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    const result = await loadAnalyticsData();
    if (result) {
      if (result.industryMap) {
        setIndustryBySymbol(result.industryMap);
      }
      setRawResponse(result.response);
      setIsDemoMode(result.demoMode);
    }
    setLoading(false);
  }, [loadAnalyticsData]);

  // 3. Biến đổi dữ liệu cumulative_returns cho Recharts
  const chartData = useMemo(() => {
    if (!rawResponse?.data) return [];

    const stockDataMap = rawResponse.data;
    const datesSet = new Set<string>();

    Object.values(stockDataMap).forEach((stockObj) => {
      const cumReturns = stockObj?.performance?.cumulative_returns;
      if (cumReturns) {
        Object.keys(cumReturns).forEach((d) => datesSet.add(d));
      }
    });

    const sortedDates = Array.from(datesSet).sort();

    return sortedDates.map((date) => {
      const row: Record<string, string | number | null> = { date };
      Object.keys(stockDataMap).forEach((symbol) => {
        const val =
          stockDataMap[symbol]?.performance?.cumulative_returns?.[date];
        row[symbol] = val !== undefined ? +(val * 100).toFixed(2) : null;
      });
      return row;
    });
  }, [rawResponse]);

  // 4. Danh sách mã cổ phiếu và chỉ số
  const stocksList = useMemo(() => {
    if (!rawResponse?.data) return [];
    return Object.entries(rawResponse.data).map(([symbol, metrics]) => ({
      symbol,
      sector: resolveStockSector(symbol, industryBySymbol),
      ...metrics,
    }));
  }, [rawResponse, industryBySymbol]);

  const riskReturnData = useMemo<RiskReturnPoint[]>(
    () =>
      stocksList.flatMap((item) => {
        const totalReturn = item.performance?.total_return_1y;
        const annualVolatility = item.risk_metrics?.annual_volatility;

        if (
          typeof totalReturn !== "number" ||
          typeof annualVolatility !== "number" ||
          !Number.isFinite(totalReturn) ||
          !Number.isFinite(annualVolatility)
        ) {
          return [];
        }

        return [
          {
            symbol: item.symbol,
            risk: annualVolatility * 100,
            return: totalReturn * 100,
            sector: item.sector,
            sharpeRatio: item.risk_metrics?.sharpe_ratio,
            beta: item.risk_metrics?.beta,
          },
        ];
      }),
    [stocksList],
  );

  return (
    <div className="container mx-auto p-6 space-y-8 min-h-screen bg-slate-50/50 dark:bg-slate-950">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Phân Tích Tài Chính & Lợi Nhuận Tích Lũy
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              Mã Benchmark:{" "}
              <span className="font-bold text-foreground">
                {rawResponse?.benchmark_used || benchmark}
              </span>
            </span>
            {isDemoMode && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                <Info className="h-3 w-3" />
                Dữ liệu mẫu offline (Backend chưa kết nối)
              </Badge>
            )}
          </div>
        </div>
        <Button onClick={handleRefresh} disabled={loading} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Phân Tích Lại
        </Button>
      </div>

      {/* FILTER CẤU HÌNH */}
      <Card className="shadow-sm">
        <CardContent className="pt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground/80">
              Mã phân tích:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {selectedSymbols.map((s) => (
                <Badge
                  key={s}
                  variant="secondary"
                  className="px-2.5 py-1 font-bold"
                >
                  {s}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-muted-foreground">
              Khung thời gian:
            </span>
            <div className="flex bg-muted p-1 rounded-lg text-xs font-medium">
              {[
                { label: "30 ngày", value: 30 },
                { label: "90 ngày", value: 90 },
                { label: "252 ngày (1Y)", value: 252 },
              ].map((item) => (
                <button
                  key={item.value}
                  onClick={() => {
                    if (days !== item.value) {
                      setLoading(true);
                      setDays(item.value);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-md transition-all ${
                    days === item.value
                      ? "bg-background text-foreground shadow-sm font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 📈 BIỂU ĐỒ LỢI NHUẬN TÍCH LŨY */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <LineChartIcon className="h-5 w-5 text-blue-600" />
            Biểu Đồ So Sánh Lợi Nhuận Tích Lũy Cumulative Returns (%)
          </CardTitle>
          <CardDescription>
            Tỉ lệ tăng trưởng (%) dựa trên mốc khởi đầu
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-[350px] flex items-center justify-center text-muted-foreground">
              Đang tải biểu đồ...
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-[350px] flex items-center justify-center text-muted-foreground">
              Không có dữ liệu chuỗi thời gian
            </div>
          ) : (
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis
                    tickFormatter={(val) => `${val}%`}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip
                    formatter={(value) => [
                      `${value ?? 0}%`,
                      "Lợi nhuận tích lũy",
                    ]}
                  />
                  <Legend />
                  {Object.keys(rawResponse?.data || {}).map((symbol, idx) => (
                    <Line
                      key={symbol}
                      type="monotone"
                      dataKey={symbol}
                      name={symbol}
                      stroke={STROKE_COLORS[idx % STROKE_COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <RiskReturnChart data={riskReturnData} />

      <RealtimePriceBoard
        symbols={selectedSymbols}
        prices={livePrices}
        status={streamStatus}
        error={streamError}
        lastUpdated={streamLastUpdated}
        enabled={streamEnabled}
        selectedSymbol={activeStreamSymbol}
        onSelectSymbol={setActiveStreamSymbol}
        onToggleEnabled={() => {
          const next = !streamEnabled;
          setStreamEnabled(next);
          if (next) {
            reconnectStream();
          }
        }}
        onReconnect={reconnectStream}
      />

      <IntradayPriceChart
        symbols={selectedSymbols}
        selectedSymbol={activeStreamSymbol}
        onSelectSymbol={setActiveStreamSymbol}
        history={livePriceHistory}
        latestPrice={livePrices[activeStreamSymbol]}
        status={streamStatus}
      />

      {/* 📋 BẢNG THỐNG KÊ CHI TIẾT & CHỈ SỐ KỸ THUẬT */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            Tổng Kết Hiệu Suất & Chỉ Số Kỹ Thuật
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="font-bold">Mã Symbol</TableHead>
                  <TableHead className="font-bold">Ngành</TableHead>
                  <TableHead className="text-right font-bold">
                    Tổng Lợi Nhuận (%)
                  </TableHead>
                  <TableHead className="text-right font-bold">Beta</TableHead>
                  <TableHead className="text-right font-bold">
                    Sharpe Ratio
                  </TableHead>
                  <TableHead className="text-right font-bold">
                    Volatility (%)
                  </TableHead>
                  <TableHead className="text-right font-bold">
                    RSI (14)
                  </TableHead>
                  <TableHead className="text-right font-bold">
                    Xung Lực MACD
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stocksList.map((item) => {
                  const totalReturn = item.performance?.total_return_1y
                    ? item.performance.total_return_1y * 100
                    : 0;
                  const isPositive = totalReturn >= 0;

                  const volatility = item.risk_metrics?.annual_volatility
                    ? item.risk_metrics.annual_volatility * 100
                    : null;

                  const rsi = item.trend_indicators?.rsi_14;
                  const rsiStatus = item.trend_indicators?.rsi_status;
                  const isMacdBullish = item.trend_indicators?.macd?.is_bullish;

                  return (
                    <TableRow key={item.symbol} className="hover:bg-muted/40">
                      <TableCell className="font-bold text-blue-600 dark:text-blue-400">
                        {item.symbol}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-normal text-xs">
                          {item.sector || "N/A"}
                        </Badge>
                      </TableCell>

                      {/* Lợi nhuận 1Y */}
                      <TableCell className="text-right font-bold">
                        <Badge
                          className={
                            isPositive
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                              : "bg-rose-100 text-rose-800 hover:bg-rose-100"
                          }
                        >
                          {isPositive
                            ? `+${totalReturn.toFixed(2)}%`
                            : `${totalReturn.toFixed(2)}%`}
                        </Badge>
                      </TableCell>

                      {/* Beta */}
                      <TableCell className="text-right font-medium">
                        {item.risk_metrics?.beta !== undefined
                          ? item.risk_metrics.beta.toFixed(2)
                          : "N/A"}
                      </TableCell>

                      {/* Sharpe Ratio */}
                      <TableCell className="text-right font-medium">
                        {item.risk_metrics?.sharpe_ratio !== undefined
                          ? item.risk_metrics.sharpe_ratio.toFixed(2)
                          : "N/A"}
                      </TableCell>

                      {/* Volatility */}
                      <TableCell className="text-right font-medium">
                        {volatility !== null
                          ? `${volatility.toFixed(2)}%`
                          : "N/A"}
                      </TableCell>

                      {/* RSI 14 */}
                      <TableCell className="text-right font-medium">
                        {rsi !== undefined ? (
                          <span
                            className={
                              rsi > 70
                                ? "text-rose-600 font-bold"
                                : rsi < 30
                                  ? "text-emerald-600 font-bold"
                                  : "text-foreground/80"
                            }
                          >
                            {rsi.toFixed(2)} {rsiStatus ? `(${rsiStatus})` : ""}
                          </span>
                        ) : (
                          "N/A"
                        )}
                      </TableCell>

                      {/* MACD Status */}
                      <TableCell className="text-right font-medium">
                        {isMacdBullish !== undefined ? (
                          <Badge
                            variant="outline"
                            className={
                              isMacdBullish
                                ? "border-emerald-500 text-emerald-600"
                                : "border-rose-500 text-rose-600"
                            }
                          >
                            {isMacdBullish ? "Bullish" : "Bearish"}
                          </Badge>
                        ) : (
                          "N/A"
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
