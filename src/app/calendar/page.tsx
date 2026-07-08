import { AppShell } from "@/components/app-shell";
import { PnlCalendarView } from "@/components/pnl-calendar-view";
import { getPnlCalendarData } from "@/lib/app-data";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const selectedDay = parseDayParam(params.day);
  const calendar = await getPnlCalendarData(user.id, {
    selectedDay,
    selectedMonth: parseMonthParam(params.month) ?? monthFromDayParam(selectedDay),
  });

  return (
    <AppShell user={user}>
      <PnlCalendarView calendar={calendar} />
    </AppShell>
  );
}

function parseMonthParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) {
    return undefined;
  }

  const month = Number(raw);

  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined;
}

function parseDayParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return undefined;
  }

  return raw;
}

function monthFromDayParam(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const month = Number(value.slice(5, 7));

  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined;
}
