
"use client";

import React, { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface FactorScore {
  factor: string;
  score: number | null;
  description?: string;
}

interface FactorChartResponse {
  portfolio_id: string;
  factors: FactorScore[];
}

interface FactorChartProps {
  portfolioId?: string;
  symbols: string[];
}

export default function FactorChart({
  portfolioId = "1",
  symbols,
}: FactorChartProps) {
  const [factors, setFactors] = useState<FactorScore[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!portfolioId || symbols.length === 0) return;

    let isMounted = true;

    const fetchFactorData = async () => {
      try {
        const queryParams = new URLSearchParams();

        symbols.forEach((symbol) => {
          queryParams.append("symbols", symbol);
        });

        const response = await apiClient.get<FactorChartResponse>(
          `portfolio/${portfolioId}/factors?${queryParams.toString()}`
        );

        if (isMounted) {
          setFactors(response.data.factors);
          setError(null);
        }
      } catch (err) {
        console.error("Lỗi khi tải Factor Chart:", err);

        if (isMounted) {
          setError("Không thể tải dữ liệu chỉ số Factor");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchFactorData();

    // Tự động cập nhật dữ liệu sau mỗi 30 giây
    const interval = setInterval(fetchFactorData, 30000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [portfolioId, symbols]);

  if (loading) {
    return (
      <div className="p-4 text-sm text-gray-500">
        Đang tải biểu đồ Factor...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-sm text-red-500">
        {error}
      </div>
    );
  }

  return (
    <div className="p-4 border rounded-lg bg-background shadow-sm max-w-md">
      <h3 className="text-lg font-bold mb-4">Factor Chart</h3>

      <div className="space-y-3">
      {factors.map((item) => (
  <div key={item.factor} className="space-y-1">
    <div className="flex justify-between text-sm font-medium">
      <span>{item.factor}</span>

      <span className="text-muted-foreground">
        {item.score !== null
          ? `${item.score} điểm`
          : "Chưa có dữ liệu"}
      </span>
    </div>

    <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
      <div
        className="bg-primary h-2.5 rounded-full transition-all duration-300"
        style={{ width: `${item.score ?? 0}%` }}
      />
    </div>
  </div>
))} 
      </div>
    </div>
  );
} 
