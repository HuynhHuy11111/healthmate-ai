import { z } from "zod";
import { activityLocalDate } from "../controllers/activity.validation.js";
import { isIanaTimeZone } from "../models/activityDateFields.js";
import { getDailyNutrition } from "./nutrition.service.js";
import { getDailyActivity } from "./activity.service.js";
import { getDailySleep } from "./sleep.service.js";
import { getHealthProfile } from "./healthProfile.service.js";

const domains = ["nutrition", "activity", "sleep"] as const;
export type HealthDomain = typeof domains[number];
export type HealthDomainStatus = "available" | "empty" | "error" | "not_requested" | "consent_denied";
export type HealthContextErrorCode =
  | "HEALTH_DATA_CONSENT_REQUIRED"
  | "INVALID_TIMEZONE"
  | "INVALID_DATE"
  | "NO_HEALTH_DATA"
  | "NUTRITION_SERVICE_ERROR"
  | "ACTIVITY_SERVICE_ERROR"
  | "SLEEP_SERVICE_ERROR";

const domainErrorCode: Record<HealthDomain, HealthContextErrorCode> = {
  nutrition: "NUTRITION_SERVICE_ERROR",
  activity: "ACTIVITY_SERVICE_ERROR",
  sleep: "SLEEP_SERVICE_ERROR",
};

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

const topic: Record<HealthDomain, RegExp> = {
  nutrition: /\b(an|bua|thuc don|khau phan|dinh duong|protein|dam|tinh bot|carbs?|fat|chat beo|uong|nuoc|nap)\b/,
  activity: /\b(buoc|van dong|tap|bai tap|the duc|chay|di bo|dap xe|boi|gym|yoga|quang duong|dot|tieu hao)\b/,
  sleep: /\b(ngu|giac ngu|thuc day|phien ngu)\b/,
};
const personal = /\b(toi|minh|cua em|cua toi|cua minh|hom nay|hom qua|dem qua|gan day|7 ngay|da ghi|da an|da uong|da tap|da di|da ngu|da dot|da nap|tuan nay|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2})\b/;
const general = /\b(la gi|loi ich|vi sao can|tai sao can|tai sao phai|vi sao phai|cong thuc|nen ngu bao nhieu|co tac dung gi)\b/;
const adviceOnly = (value: string) => /\bnen\b/.test(value) && !/\b(da|nhat ky|du chua|ghi nhan)\b/.test(value);
const followUpCue = /\b(con|vay|the thi|the con|thi sao|so voi|chi tiet|cu the|tung phien|muc tieu|con thieu|du\b.*\bchua|du chua|bua sang|bua trua|bua toi|bua phu|an gi|bai nao)\b/;
const dateCue = /\b(hom nay|hom qua|dem qua|gan day|7 ngay|tuan nay|tuan truoc|thang|nam ngoai|\d+ ngay truoc|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2})\b/;
const overallHealth = /\b(tong quan|tong the|tong hop)\b.*\b(suc khoe|nhat ky|tien do)\b|\b(tinh trang|tinh hinh|tom tat|danh gia)\s+suc khoe\b|\bsuc khoe\b.*\b(tong the|tong quan|hom nay|hom qua|tuan nay|gan day|7 ngay|cua toi|cua minh|the nao|ra sao)\b/;
const overallGoalOnly = /\b(hoan thanh|dat)\s+muc tieu\b/;
const isHistoryQuestion = /\b(lich su|bua sang|bua trua|bua toi|bua phu|an gi|bai nao|tung phien|chat luong|ngu the nao|ngu ra sao)\b/;
const targetCue = /\b(muc tieu|con thieu|con lai|du\b.*\bchua|du chua|nap du|uong du|an du|di du|da du|dat du|hoan thanh)\b/;
const dateQuery = z.iso.date();

function selectDomains(value: string): HealthDomain[] {
  if (overallHealth.test(value)) return [...domains];
  return domains.filter((domain) =>
    topic[domain].test(value) ||
    (domain === "nutrition" && !topic.activity.test(value) && /\b(calo|kcal)\b/.test(value)));
}

export function identifyHealthIntent(question: string, priorUserMessages: readonly string[] = []) {
  const text = normalize(question);
  if (general.test(text) || adviceOnly(text)) return null;
  const selected = selectDomains(text);
  const isPersonal = personal.test(text);
  const canFollowUp = followUpCue.test(text) || (!selected.length && dateCue.test(text));
  const prior = (!isPersonal || !selected.length) && canFollowUp
    ? [...priorUserMessages].slice(-3).reverse().map(normalize)
      .find((value) => personal.test(value) && !general.test(value) && !adviceOnly(value) &&
        (selectDomains(value).length > 0 || overallGoalOnly.test(value)))
    : undefined;
  if (!isPersonal && !prior) return null;
  const priorDomains = prior ? (selectDomains(prior).length ? selectDomains(prior) : [...domains]) : [];
  const requested = selected.length ? selected : priorDomains.length ? priorDomains : overallGoalOnly.test(text) ? [...domains] : [];
  if (!requested.length) return null;
  const dateText = !dateCue.test(text) && prior && dateCue.test(prior) ? prior : text;
  const topicText = selected.length ? text : (prior ?? text);
  return {
    domains: requested,
    text: dateText,
    topicText,
    history: isHistoryQuestion.test(text) || (!selected.length && !!prior && isHistoryQuestion.test(prior)),
    targets: targetCue.test(text) || (!selected.length && !!prior && targetCue.test(prior)),
  };
}

const shift = (date: string, offset: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
};

function datesFor(query: string, timeZone: string, now: Date):
  | { dates: string[]; code?: undefined; clarification?: undefined }
  | { dates?: undefined; code: HealthContextErrorCode; clarification: string } {
  const explicit = query.match(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g);
  if (explicit?.length) {
    if (explicit.length !== 1) {
      return { code: "INVALID_DATE", clarification: "Hãy hỏi người dùng chọn một ngày hoặc 7 ngày gần đây." };
    }
    const [date] = explicit;
    if (date.includes("/")) {
      const parts = date.split("/");
      if (parts.length === 2) {
        return { code: "INVALID_DATE", clarification: "Hãy hỏi người dùng bổ sung năm." };
      }
      const day = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
      if (!dateQuery.safeParse(day).success) {
        return { code: "INVALID_DATE", clarification: "Ngày trong câu hỏi không hợp lệ. Hãy hỏi lại ngày." };
      }
      return { dates: [day] };
    }
    const dashParts = date.split("-");
    const day = `${dashParts[0]}-${dashParts[1].padStart(2, "0")}-${dashParts[2].padStart(2, "0")}`;
    if (!dateQuery.safeParse(day).success) {
      return { code: "INVALID_DATE", clarification: "Ngày trong câu hỏi không hợp lệ. Hãy hỏi lại ngày." };
    }
    return { dates: [day] };
  }
  if (/\b(tuan truoc|thang|nam ngoai|\d+ ngay truoc)\b/.test(query)) {
    return { code: "INVALID_DATE", clarification: "Hãy hỏi người dùng chọn ngày cụ thể hoặc 7 ngày gần đây." };
  }
  const today = activityLocalDate(now, timeZone);
  if (/\b(gan day|7 ngay|tuan nay)\b/.test(query)) {
    return { dates: Array.from({ length: 7 }, (_, i) => shift(today, i - 6)) };
  }
  // “Đêm qua” maps to today, the wake-up date.
  return { dates: [/\bhom qua\b/.test(query) && !/\bdem qua\b/.test(query) ? shift(today, -1) : today] };
}

type Result = { status: HealthDomainStatus; code?: HealthContextErrorCode } & Record<string, unknown>;
export type SanitizedHealthContext = {
  timeZone?: string;
  dates?: string[];
  code?: HealthContextErrorCode;
  clarification?: string;
  nutrition?: Result;
  activity?: Result;
  sleep?: Result;
};

const cleanLabel = (value: string) => value
  .replace(/[\u0000-\u001f]/g, " ")
  .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[ẩn]")
  .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[ẩn]")
  .replace(/\b[a-f\d]{24}\b|\b\d{7,}\b/gi, "[ẩn]")
  .slice(0, 80);

export const healthContextSources = {
  nutrition: getDailyNutrition,
  activity: getDailyActivity,
  sleep: getDailySleep,
  profile: getHealthProfile,
};

export async function buildHealthContext(input: {
  userId: string;
  question: string;
  priorUserMessages?: readonly string[];
  timeZone?: string;
  profileTimeZone?: string;
  permitted: boolean;
  requestedDomains?: readonly HealthDomain[];
  now?: Date;
}, services = healthContextSources): Promise<SanitizedHealthContext | undefined> {
  const intent = identifyHealthIntent(input.question, input.priorUserMessages);
  if (!intent) return undefined;
  const result: SanitizedHealthContext = {};
  const requested = intent.domains.filter((domain) => !input.requestedDomains || input.requestedDomains.includes(domain));
  for (const domain of domains) {
    const isRequested = requested.includes(domain);
    result[domain] = isRequested && !input.permitted
      ? { status: "consent_denied", code: "HEALTH_DATA_CONSENT_REQUIRED" }
      : { status: "not_requested" };
  }
  if (!requested.length) return result;
  if (!input.permitted) {
    result.code = "HEALTH_DATA_CONSENT_REQUIRED";
    return result;
  }
  const effectiveTimeZone = input.profileTimeZone ?? input.timeZone;
  if (!effectiveTimeZone || !isIanaTimeZone(effectiveTimeZone)) {
    return {
      code: "INVALID_TIMEZONE",
      clarification: "Chưa có múi giờ hợp lệ để xác định ngày. Hãy hỏi người dùng cung cấp múi giờ.",
    };
  }
  const range = datesFor(intent.text, effectiveTimeZone, input.now ?? new Date());
  if (!range.dates) return { code: range.code, clarification: range.clarification };
  result.timeZone = effectiveTimeZone;
  result.dates = range.dates;
  const { userId } = input;
  const profile = intent.targets && requested.some((domain) => domain !== "sleep")
    ? services.profile(userId).catch(() => undefined)
    : Promise.resolve(undefined);

  await Promise.all(requested.map(async (domain) => {
    const days = await Promise.all(range.dates.map(async (localDate): Promise<Result> => {
      try {
        if (domain === "nutrition") {
          const { meals, waterLogs, summary } = await services.nutrition(userId, localDate);
          const eaten = meals.filter((meal) => meal.completed && meal.items.length);
          const waterOnly = /\b(uong|nuoc)\b/.test(intent.topicText) &&
            !/\b(an|bua|thuc don|khau phan|dinh duong|protein|dam|tinh bot|carbs?|fat|chat beo|calo|kcal|nap)\b/.test(intent.topicText) &&
            intent.domains.length === 1;
          const waterRelevant = waterOnly || intent.domains.length > 1 || /\b(uong|nuoc|dinh duong)\b/.test(intent.topicText);
          const hasMeals = !waterOnly && eaten.length > 0;
          const hasWater = waterRelevant && waterLogs.length > 0;
          const { waterConsumedMl, ...intake } = summary;
          return {
            status: hasMeals || hasWater ? "available" : "empty",
            localDate,
            ...(hasMeals ? intake : {}),
            ...(hasWater ? { waterIntakeMl: waterConsumedMl } : {}),
            ...(hasMeals && waterRelevant && !hasWater ? { waterStatus: "empty" } : {}),
            ...(!waterOnly && !hasMeals && hasWater ? { mealStatus: "empty" } : {}),
            ...(intent.history && hasMeals ? {
              meals: eaten.slice(-5).map((meal) => ({
                type: meal.type,
                foods: meal.items.slice(0, 8).map((item) => cleanLabel(item.name)),
              })),
            } : {}),
          };
        }
        if (domain === "activity") {
          const { records, stepLog, summary } = await services.activity(userId, localDate);
          return {
            status: records.length || stepLog ? "available" : "empty",
            localDate,
            ...(stepLog ? { steps: summary.steps } : {}),
            ...(records.length ? { caloriesBurned: summary.caloriesBurned, durationMinutes: summary.totalDurationMinutes } : {}),
            ...(records.some((record) => record.distanceKm != null) ? { distanceKm: summary.totalDistanceKm } : {}),
            ...(intent.history && records.length ? {
              activities: records.slice(-5).map((record) => ({
                title: cleanLabel(record.title),
                durationMinutes: record.durationMinutes,
                caloriesBurned: record.caloriesBurned,
              })),
            } : {}),
          };
        }
        const { records, summary } = await services.sleep(userId, localDate);
        return {
          status: records.length ? "available" : "empty",
          wakeUpDate: localDate,
          ...(records.length ? { totalSleepMinutes: summary.totalSleepMinutes, sessionCount: summary.recordsCount } : {}),
          ...(intent.history && records.length ? {
            sessions: records.slice(0, 5).map((record) => ({
              durationMinutes: record.durationMinutes,
              ...(record.quality ? { sleepQuality: record.quality, source: "self_reported" } : {}),
            })),
          } : {}),
        };
      } catch {
        return {
          status: "error",
          code: domainErrorCode[domain],
          ...(domain === "sleep" ? { wakeUpDate: localDate } : { localDate }),
        };
      }
    }));
    const goals = await profile;
    const hasAvailable = days.some((day) => day.status === "available");
    const hasError = days.some((day) => day.status === "error");
    const status: HealthDomainStatus = hasAvailable ? "available" : hasError ? "error" : "empty";
    const code: HealthContextErrorCode | undefined = status === "error"
      ? domainErrorCode[domain]
      : status === "empty"
      ? "NO_HEALTH_DATA"
      : undefined;
    result[domain] = {
      status,
      ...(code ? { code } : {}),
      ...(hasAvailable && hasError ? { partialErrorCode: domainErrorCode[domain] } : {}),
      days,
      ...(goals && domain === "nutrition" ? {
        dailyTargets: { calories: goals.dailyCalorieTarget, waterMl: goals.dailyWaterTargetMl },
      } : {}),
      ...(goals && domain === "activity" ? { dailyStepTarget: goals.dailyStepTarget } : {}),
    };
  }));
  return result;
}
