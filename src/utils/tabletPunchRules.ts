import { toRD, WEEK_DAYS } from "./punchRules";

export type TabletPunchState = "idle" | "recognizing" | "registered" | "blocked";

export interface TabletPunchFlow {
  state: TabletPunchState;
  attempts: number;
}

export const MAX_FACE_ATTEMPTS = 2;
export const AUTO_RETURN_SECONDS = 5;
export const BLOCKED_MESSAGE = "Comuníquese con ADM";
export const BLOCKED_DETAIL = `Ya usaste los ${MAX_FACE_ATTEMPTS} intentos. No se puede registrar tu acceso desde esta tableta.`;

export const INITIAL_TABLET_PUNCH_FLOW: TabletPunchFlow = { state: "idle", attempts: 0 };

export type TabletPunchLayout = "landscape" | "rotate" | "unsupported";

export const TABLET_MIN_SIDE = 600;
export const UNSUPPORTED_DEVICE_MESSAGE = "Este módulo solo está disponible en tableta.";
export const ROTATE_TABLET_MESSAGE = "Gira la tableta a horizontal.";

export function getTabletPunchLayout(width: number, height: number): TabletPunchLayout {
  if (Math.min(width, height) < TABLET_MIN_SIDE) return "unsupported";
  return width > height ? "landscape" : "rotate";
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function canStartRecognition(flow: TabletPunchFlow): boolean {
  return flow.state === "idle";
}

export function startRecognition(flow: TabletPunchFlow): TabletPunchFlow {
  return canStartRecognition(flow) ? { ...flow, state: "recognizing" } : flow;
}

export function resolveRecognition(flow: TabletPunchFlow, ok: boolean): TabletPunchFlow {
  if (flow.state !== "recognizing") return flow;
  if (ok) return { state: "registered", attempts: 0 };
  const attempts = flow.attempts + 1;
  return { state: attempts >= MAX_FACE_ATTEMPTS ? "blocked" : "idle", attempts };
}

export function cancelRecognition(flow: TabletPunchFlow): TabletPunchFlow {
  return flow.state === "recognizing" ? { ...flow, state: "idle" } : flow;
}

export function resetFlow(flow: TabletPunchFlow): TabletPunchFlow {
  return flow.state === "registered" || flow.state === "blocked"
    ? INITIAL_TABLET_PUNCH_FLOW
    : flow;
}

export function hasFailedAttempt(flow: TabletPunchFlow): boolean {
  return flow.state === "idle" && flow.attempts > 0;
}

export function getAttemptNumber(flow: TabletPunchFlow): number {
  return flow.state === "recognizing" ? flow.attempts + 1 : flow.attempts;
}

export function formatAttempt(n: number): string {
  return `Intento ${n} de ${MAX_FACE_ATTEMPTS}`;
}

export function formatRemainingAttempts(attempts: number): string {
  const left = Math.max(MAX_FACE_ATTEMPTS - attempts, 0);
  return left === 1
    ? "No te reconocimos. Te queda 1 intento."
    : `No te reconocimos. Te quedan ${left} intentos.`;
}

export function formatAutoReturn(seconds: number): string {
  return `Volviendo al inicio en ${seconds} s`;
}

export function formatRDClock(date: Date): { time: string; period: "a. m." | "p. m." } {
  const { hours, minutes } = toRD(date);
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return {
    time: `${h12}:${String(minutes).padStart(2, "0")}`,
    period: hours < 12 ? "a. m." : "p. m.",
  };
}

export function formatRDLongDate(date: Date): string {
  const { weekDay, day, month, year } = toRD(date);
  return `${WEEK_DAYS[weekDay]}, ${day} de ${MONTHS[month]} de ${year}`;
}

export function formatRDMarkedDay(date: Date): string {
  const { weekDay, day, month } = toRD(date);
  return `${WEEK_DAYS[weekDay]} ${day} ${MONTHS[month].slice(0, 3)}.`;
}
