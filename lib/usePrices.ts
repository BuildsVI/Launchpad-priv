"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
export function usePrices() {
  const [p, setP] = useState<{ ETH: number | null; BNB: number | null }>({ ETH: null, BNB: null });
  useEffect(() => { api("/api/prices").then(setP).catch(() => {}); }, []);
  return p;
}
