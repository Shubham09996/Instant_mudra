import { formatToIST, formatDateIST, formatTimeIST, getLiveClockIST, getTodayISTString, IST_TIMEZONE } from './dateUtils';

export const fmt = Object.assign(
  (n: number | string | null | undefined, maxDecimals: number = 2) => {
    const num = typeof n === "number" ? n : Number(n) || 0;
    return "₹" + num.toLocaleString("en-IN", {
      minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: maxDecimals,
    });
  },
  {
    curr: (n: number | string | null | undefined, maxDecimals: number = 2) => {
      const num = typeof n === "number" ? n : Number(n) || 0;
      return "₹" + num.toLocaleString("en-IN", {
        minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
        maximumFractionDigits: maxDecimals,
      });
    },
    num: (n: number | string | null | undefined) => {
      const num = typeof n === "number" ? n : Number(n) || 0;
      return num.toLocaleString("en-IN");
    },
    compact: (n: number | string | null | undefined) => {
      const num = typeof n === "number" ? n : Number(n) || 0;
      if (num >= 10000000) return "₹" + (num / 10000000).toFixed(2) + " Cr";
      if (num >= 100000) return "₹" + (num / 100000).toFixed(2) + " L";
      if (num >= 1000) return "₹" + (num / 1000).toFixed(1) + " K";
      return "₹" + num.toLocaleString("en-IN");
    },
    date: formatDateIST,
    time: formatTimeIST,
    dateTime: formatToIST,
    liveClock: getLiveClockIST,
    todayIST: getTodayISTString,
    timezone: IST_TIMEZONE,
  }
);

export { formatToIST, formatDateIST, formatTimeIST, getLiveClockIST, getTodayISTString, IST_TIMEZONE };
export default fmt;
