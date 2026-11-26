"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
	ChevronDown,
	ChevronUp,
	DollarSign,
	PieChart,
	RefreshCw,
} from "lucide-react";

import { apiClient } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Card, 
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

interface PortfolioAllocationResponse {
	status: string;
	allocation?: {
		weights_percent?: Record<string, number>;
	};
}

interface StockPriceResponse {
	symbol: string;
	current_price: number;
}

interface StoredPortfolio {
	shares: Record<string, number>;
}

interface PortfolioRow {
	weight: number;
	recommendedWeight: number;
	shares: number;
	currentPrice: number;
}

interface PortfolioAllocationProps {
	symbols?: string[];
	totalInvestment?: number;
}

const DAILY_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

function isStoredPortfolio(value: unknown): value is StoredPortfolio {
	if (
		typeof value !== "object" ||
		value === null ||
		!("shares" in value) ||
		typeof value.shares !== "object" ||
		value.shares === null ||
		Array.isArray(value.shares)
	) {
		return false;
	}

	return Object.values(value.shares).every(
		(shares) => typeof shares === "number" && Number.isFinite(shares) && shares >= 0,
	);
}

export default function PortfolioAllocation({
	symbols,
	totalInvestment = 10000,
}: PortfolioAllocationProps) {
	const [allocation, setAllocation] = useState<Record<string, PortfolioRow>>({});
	const [portfolioValue, setPortfolioValue] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
	const [searchQuery, setSearchQuery] = useState("");
	const [showAllSymbols, setShowAllSymbols] = useState(false);
	const isFetchingRef = useRef(false);
	const lastSuccessfulFetchAtRef = useRef<number | null>(null);

	const fetchAllocation = useCallback(async (showLoading = true) => {
		if (isFetchingRef.current) {
			return;
		}

		isFetchingRef.current = true;
		if (showLoading) {
			setLoading(true);
		}
		setError(null);

		try {
			const stocksResponse = await apiClient.get<StockPriceResponse[]>("/stocks");
			const availableSymbols = [
				...new Set(
					stocksResponse.data
						.map((stock) => stock.symbol.trim().toUpperCase())
						.filter(Boolean),
				),
			];
			const portfolioSymbols = (symbols ?? availableSymbols).map((symbol) =>
				symbol.trim().toUpperCase(),
			);
			if (portfolioSymbols.length === 0) {
				throw new Error("Chưa có mã cổ phiếu hợp lệ để phân bổ vốn.");
			}

			const storageKey = `nexus-portfolio:${totalInvestment}:${[...portfolioSymbols]
				.map((symbol) => symbol.toUpperCase())
				.sort()
				.join(",")}`;
			const savedPortfolioJson = window.localStorage.getItem(storageKey);
			let shares: Record<string, number> | null = null;

			if (savedPortfolioJson) {
				const savedPortfolio: unknown = JSON.parse(savedPortfolioJson);
				if (
					!isStoredPortfolio(savedPortfolio) ||
					portfolioSymbols.some((symbol) => !(symbol in savedPortfolio.shares))
				) {
					throw new Error("Dữ liệu danh mục mô phỏng đã lưu không hợp lệ.");
				}
				shares = savedPortfolio.shares;
			}

			const allocationResponse = await apiClient.post<PortfolioAllocationResponse>(
				"/portfolio/portfolio/optimize",
				{
					symbols: portfolioSymbols,
					total_investment: totalInvestment,
				},
			);
			const prices = new Map(
				stocksResponse.data.map((stock) => [
					stock.symbol.trim().toUpperCase(),
					Number(stock.current_price),
				]),
			);
			const targetWeights =
				allocationResponse.data.allocation?.weights_percent ?? {};
			const totalRecommended = portfolioSymbols.reduce(
				(total, symbol) => total + (targetWeights[symbol] ?? 0),
				0,
			);
			if (totalRecommended <= 0) {
				throw new Error("Chưa có tỷ trọng đề xuất hợp lệ.");
			}

			if (shares === null) {
				shares = {};
				for (const symbol of portfolioSymbols) {
					const currentPrice = prices.get(symbol);
					const targetWeight = targetWeights[symbol] ?? 0;
					if (
						currentPrice === undefined ||
						!Number.isFinite(currentPrice) ||
						currentPrice <= 0 ||
						!Number.isFinite(targetWeight) ||
						targetWeight < 0
					) {
						throw new Error(`Thiếu dữ liệu hợp lệ cho mã ${symbol}.`);
					}
					shares[symbol] =
						(totalInvestment * targetWeight) / 100 / currentPrice;
				}
			}

			const nextAllocation: Record<string, PortfolioRow> = {};
			let nextPortfolioValue = 0;
			for (const symbol of portfolioSymbols) {
				const currentPrice = prices.get(symbol);
				if (
					currentPrice === undefined ||
					!Number.isFinite(currentPrice) ||
					currentPrice <= 0 ||
					!Number.isFinite(targetWeights[symbol]) ||
					targetWeights[symbol] < 0
				) {
					throw new Error(`Dữ liệu giá hoặc tỷ trọng không hợp lệ cho mã ${symbol}.`);
				}
				const shareCount = shares[symbol];
				const marketValue = shareCount * currentPrice;
				nextPortfolioValue += marketValue;
				nextAllocation[symbol] = {
					weight: 0,
					recommendedWeight: targetWeights[symbol],
					shares: shareCount,
					currentPrice,
				};
			}

			if (nextPortfolioValue <= 0) {
				throw new Error("Giá trị danh mục hiện tại không hợp lệ.");
			}

			for (const row of Object.values(nextAllocation)) {
				row.weight =
					(row.shares * row.currentPrice * 100) / nextPortfolioValue;
			}

			setAllocation(nextAllocation);
			setPortfolioValue(nextPortfolioValue);
			const updatedAt = Date.now();
			setLastUpdatedAt(new Date(updatedAt));
			lastSuccessfulFetchAtRef.current = updatedAt;
			if (savedPortfolioJson === null) {
				try {
					window.localStorage.setItem(
						storageKey,
						JSON.stringify({ shares }),
					);
				} catch {
					setError(
						"Không thể lưu danh mục mô phỏng trên trình duyệt; tỷ trọng có thể bị đặt lại khi tải lại trang.",
					);
				}
			}
		} catch (caught) {
			setError(
				caught instanceof Error
					? caught.message
					: "Không thể cập nhật danh mục theo giá mới nhất.",
			);
		} finally {
			isFetchingRef.current = false;
			if (showLoading) {
				setLoading(false);
			}
		}
	}, [symbols, totalInvestment]);

	useEffect(() => {
		const timer = window.setTimeout(() => {
			void fetchAllocation();
		}, 0);
		const interval = window.setInterval(() => {
			void fetchAllocation(false);
		}, DAILY_REFRESH_INTERVAL_MS);
		const refreshIfStale = () => {
			const lastSuccessfulFetchAt = lastSuccessfulFetchAtRef.current;
			if (
				document.visibilityState === "visible" &&
				(lastSuccessfulFetchAt === null ||
					Date.now() - lastSuccessfulFetchAt >= DAILY_REFRESH_INTERVAL_MS)
			) {
				void fetchAllocation(lastSuccessfulFetchAt === null);
			}
		};

		window.addEventListener("focus", refreshIfStale);
		document.addEventListener("visibilitychange", refreshIfStale);

		return () => {
			window.clearTimeout(timer);
			window.clearInterval(interval);
			window.removeEventListener("focus", refreshIfStale);
			document.removeEventListener("visibilitychange", refreshIfStale);
		};
	}, [fetchAllocation]);

	const allocationRows = Object.entries(allocation);
	const totalAllocated = allocationRows.reduce(
		(total, [, row]) => total + row.recommendedWeight,
		0,
	);
	const normalizedSearchQuery = searchQuery.trim().toUpperCase();
	const matchingRows = allocationRows.filter(([symbol]) =>
		symbol.includes(normalizedSearchQuery),
	);
	const visibleRows =
		normalizedSearchQuery || showAllSymbols
			? matchingRows
			: matchingRows.slice(0, 5);
	const symbolColors = [
		"bg-sky-500",
		"bg-emerald-500",
		"bg-amber-500",
		"bg-rose-500",
		"bg-violet-500",
	];

	return (
		<Card className="overflow-hidden border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
			<CardHeader className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-900 px-6 py-5 text-white">
				<div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-cyan-400/15 blur-2xl" />
				<div className="relative flex items-start justify-between gap-4">
					<div className="flex items-center gap-3">
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-300/25">
							<PieChart className="h-5 w-5" />
						</div>
						<div>
							<CardTitle className="text-lg font-semibold tracking-tight">
								Portfolio Allocation
							</CardTitle>
							<p className="mt-1 text-xs text-slate-300">
								Tính lại đề xuất hằng ngày từ dữ liệu giá thị trường
							</p>
						</div>
					</div>
					<Button
						variant="ghost"
						size="icon"
						onClick={() => void fetchAllocation()}
						disabled={loading}
						aria-label="Làm mới phân bổ vốn"
						title="Làm mới phân bổ vốn"
						className="text-slate-300 hover:bg-white/10 hover:text-white"
					>
						<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
					</Button>
				</div>
				<div className="relative mt-5 flex items-end justify-between gap-4">
					<div>
						<p className="text-xs uppercase tracking-[0.16em] text-slate-400">
							Giá trị danh mục hiện tại
						</p>
						<div className="mt-1 flex items-center gap-1.5 text-2xl font-bold">
							<DollarSign className="h-5 w-5 text-cyan-300" />
							{portfolioValue.toLocaleString("en-US", {
								minimumFractionDigits: 2,
								maximumFractionDigits: 2,
							})}
						</div>
						<p className="mt-1 text-xs text-slate-400">
							Vốn mô phỏng ban đầu: ${totalInvestment.toLocaleString("en-US")}
						</p>
						{lastUpdatedAt && (
							<p className="mt-1 text-xs text-slate-400">
								Cập nhật khuyến nghị gần nhất:{" "}
								{lastUpdatedAt.toLocaleString("vi-VN", {
									dateStyle: "short",
									timeStyle: "short",
								})}
							</p>
						)}
					</div>
					{!loading && allocationRows.length > 0 && (
						<div className="text-right">
							<p className="text-xs text-slate-400">Tổng tỷ trọng đề xuất</p>
							<p className="mt-1 text-lg font-semibold text-cyan-300">
								{totalAllocated.toFixed(2)}%
							</p>
						</div>
					)}
				</div>
			</CardHeader>
			<CardContent className="p-0">
				{loading ? (
					<div className="space-y-4 p-6">
						{[1, 2, 3, 4].map((item) => (
							<div key={item} className="space-y-2">
								<div className="flex justify-between">
									<div className="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
									<div className="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
								</div>
								<div className="h-2 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
							</div>
						))}
					</div>
				) : error && allocationRows.length === 0 ? (
					<div className="flex items-center justify-between gap-4 p-6">
						<p className="text-sm text-destructive">{error}</p>
						<Button variant="outline" size="sm" onClick={() => void fetchAllocation()}>
							Thử lại
						</Button>
					</div>
				) : allocationRows.length === 0 ? (
					<p className="p-6 text-sm text-muted-foreground">
						Chưa có dữ liệu phân bổ vốn.
					</p>
				) : (
					<>
						{error && (
							<p className="px-6 pt-4 text-sm text-destructive">{error}</p>
						)}
						<div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
							<Input
								aria-label="Tìm mã cổ phiếu"
								placeholder="Tìm mã cổ phiếu (VD: AAPL)"
								value={searchQuery}
								onChange={(event) => setSearchQuery(event.target.value)}
								className="sm:max-w-xs"
							/>
							{!normalizedSearchQuery && allocationRows.length > 5 && (
								<Button
									variant="outline"
									size="sm"
									onClick={() => setShowAllSymbols((current) => !current)}
									aria-expanded={showAllSymbols}
									className="shrink-0"
								>
									{showAllSymbols ? (
										<>
											<ChevronUp className="h-4 w-4" />
											Thu gọn
										</>
									) : (
										<>
											<ChevronDown className="h-4 w-4" />
											Xem tất cả ({allocationRows.length})
										</>
									)}
								</Button>
							)}
						</div>
						<div className="divide-y divide-slate-100 dark:divide-slate-800">
							{visibleRows.map(([symbol, row], index) => (
								<div
									key={symbol}
									className="group px-6 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
								>
									<div className="flex items-center justify-between gap-4">
										<div className="flex min-w-0 items-center gap-3">
											<div
												className={`h-9 w-1.5 rounded-full ${symbolColors[index % symbolColors.length]}`}
											/>
											<div>
												<p className="font-bold text-slate-900 dark:text-slate-100">
													{symbol}
												</p>
												<p className="text-xs text-muted-foreground">
													Hiện tại {row.weight.toFixed(2)}% · Giá $
													{row.currentPrice.toFixed(2)} ·{" "}
													{row.shares.toFixed(4)} cp mô phỏng
												</p>
											</div>
										</div>
										<div className="text-right">
											<span className="text-lg font-bold text-slate-900 dark:text-white">
												{row.recommendedWeight.toFixed(2)}%
											</span>
											<p className="text-xs text-muted-foreground">
												Đề xuất hôm nay
											</p>
										</div>
									</div>
									<div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
										<div
											className={`h-full rounded-full transition-all duration-700 ${symbolColors[index % symbolColors.length]}`}
											style={{
												width: `${Math.min(row.recommendedWeight, 100)}%`,
											}}
										/>
									</div>
								</div>
							))}
							{visibleRows.length === 0 && (
								<p className="p-6 text-sm text-muted-foreground">
									Không tìm thấy mã cổ phiếu phù hợp.
								</p>
							)}
						</div>
					</>
				)}
			</CardContent>
		</Card>
	);
}