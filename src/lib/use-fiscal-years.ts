"use client";

import { useCallback, useEffect, useState } from "react";
import type { FiscalYearDto, MeUserDto } from "@/lib/client-types";

export function useFiscalYears() {
  const [user, setUser] = useState<MeUserDto | null>(null);
  const [years, setYears] = useState<FiscalYearDto[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, fyRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/fiscal-years"),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setUser(me.user);
      }
      if (fyRes.ok) {
        const fy = await fyRes.json();
        setYears(fy.fiscalYears ?? []);
        if (fy.fiscalYears?.length > 0) {
          setSelectedYearId((prev) => prev ?? fy.fiscalYears[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const activeYear = years.find((y) => y.id === selectedYearId) ?? years[0] ?? null;

  return {
    user,
    years,
    selectedYearId,
    setSelectedYearId,
    activeYear,
    loading,
    reload,
  };
}
