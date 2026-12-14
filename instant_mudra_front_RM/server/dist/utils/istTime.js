"use strict";
/**
 * Indian Standard Time (IST) Utility
 * Timezone: Asia/Kolkata (UTC +05:30)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIstDateTime = getIstDateTime;
function getIstDateTime(inputDate = new Date()) {
    // IST offset is +5 hours 30 minutes = 330 minutes = 19,800,000 ms
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    // Calculate UTC epoch timestamp
    const utcEpoch = inputDate.getTime() + (inputDate.getTimezoneOffset() * 60000);
    // Calculate IST Date
    const istDate = new Date(utcEpoch + istOffsetMs);
    const pad = (n) => String(n).padStart(2, '0');
    const year = istDate.getFullYear();
    const month = pad(istDate.getMonth() + 1);
    const day = pad(istDate.getDate());
    const hours = pad(istDate.getHours());
    const minutes = pad(istDate.getMinutes());
    const seconds = pad(istDate.getSeconds());
    const dateKey = `${year}-${month}-${day}`;
    const timeString = `${hours}:${minutes}:${seconds}`;
    const istString = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    const formattedReadable = `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
    return {
        istDate,
        istString,
        dateKey,
        timeString,
        formattedReadable,
        timestampMs: istDate.getTime()
    };
}
