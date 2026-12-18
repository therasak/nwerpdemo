// import type { RootState } from "@store/index";
import { useCallback, useMemo } from "react";
// import { useSelector } from "react-redux";

export const useCurrencyFormatter = () => { // showDecimals: boolean = false
  // const settings = useSelector((s: RootState) => s.systemSettings.data);

  // const symbol = settings?.currency?.symbol ?? "₹";
  const locale =
    typeof navigator !== "undefined" ? navigator.language : "en-IN";

  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        // minimumFractionDigits: showDecimals ? 2 : 0,
        // maximumFractionDigits: showDecimals ? 2 : 0,
        minimumFractionDigits: 4, 
        maximumFractionDigits: 4,
      }),
    [locale] // showDecimals
  );

  const format = useCallback(
    (amount: number) => `${formatter.format(amount)}`, // ${symbol}
    [formatter] // symbol
  );

  return { format, locale }; // symbol
};
