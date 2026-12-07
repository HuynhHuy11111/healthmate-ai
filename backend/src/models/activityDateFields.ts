import { z } from "zod";

const calendarDate = z.iso.date();

export const isIanaTimeZone = (value: string): boolean => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const activityDateFields = {
  localDate: {
    type: String,
    required: true,
    validate: { validator: (value: string) => calendarDate.safeParse(value).success, message: "Invalid local date" },
  },
  timeZone: {
    type: String,
    required: true,
    validate: { validator: isIanaTimeZone, message: "Invalid IANA timezone" },
  },
} as const;
