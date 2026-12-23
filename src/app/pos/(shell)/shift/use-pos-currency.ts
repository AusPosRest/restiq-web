"use client";

// PE-10: the till's money is in the tenant's currency (INR or AUD). Shifts
// carry no currency of their own, so it is read from the POS menu, the one
// till endpoint that states it. Rupees until that answer lands.
import { useEffect, useState } from "react";
import { lastLoadedFrom } from "@/lib/till-api";
import { fetchMenu, type PosMenuView } from "../../api";

export function usePosCurrency(): string {
  const [currency, setCurrency] = useState("INR");
  useEffect(() => {
    let cancelled = false;
    fetchMenu()
      .then((menu) => {
        if (!cancelled && menu.currency) setCurrency(menu.currency);
      })
      .catch((error: unknown) => {
        // restiq-web#610: without the server, the currency of the menu loaded last (it does not change).
        const last = lastLoadedFrom<PosMenuView>(error);
        if (!cancelled && last?.value.currency) setCurrency(last.value.currency);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return currency;
}
