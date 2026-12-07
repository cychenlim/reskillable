import { toDate } from "./dates.js";

const dateFormat = new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 1 });

export const formatDate = (iso) => dateFormat.format(toDate(iso));
export const formatHours = (hours) => `${numberFormat.format(hours)} h`;
export const plural = (count, word) => `${numberFormat.format(count)} ${word}${count === 1 ? "" : "s"}`;
