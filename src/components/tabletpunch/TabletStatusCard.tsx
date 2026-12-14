import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import SectionIcon from "@/components/ui/SectionIcon";
import {
  ERROR_COLOR,
  ERROR_TEXT,
  HEADER_TEXT,
  PRIMARY_COLOR,
  SECTION_ICON_COLOR,
  SUCCESS_COLOR,
  TEXT_PLACEHOLDER,
  WARNING_TEXT_STRONG,
  type SectionTone,
} from "@/constants/colors";
import { RADIUS_LG, useResponsive } from "@/constants/responsive";
import type { TodayHoliday } from "../../../types/typeStore/SchoolStoreType";
import { getStatusColor, type PunchCategory } from "../../utils/punchRules";
import {
  BLOCKED_MESSAGE,
  formatAttempt,
  formatRDClock,
  formatRDMarkedDay,
  formatRemainingAttempts,
  formatTabletHolidayNotice,
  getAttemptNumber,
  getCaptureSteps,
  getStatusTint,
  getTabletHistory,
  getTabletPunchDetail,
  hasFailedAttempt,
  isVerificationUnavailable,
  NO_ACTION_MESSAGE,
  type TabletCapturePhase,
  type TabletCaptureStepId,
  type TabletCaptureStepStatus,
  type TabletPunchFlow,
  type TabletPunchSession,
  UNAVAILABLE_MESSAGE,
} from "../../utils/tabletPunchRules";
import { useNowMs } from "../tasker/useNowMs";
import TabletDayHistory from "./TabletDayHistory";
import type { TabletPunchStyles } from "./tabletPunchStyles";

const CATEGORY_ICONS: Record<PunchCategory, keyof typeof Ionicons.glyphMap> = {
  Jornada: "briefcase-outline",
  Almuerzo: "restaurant-outline",
  Break: "cafe-outline",
};

const ACTION_CHIPS = ["Inicio / Fin Jornada", "Inicio / Fin Almuerzo", "Inicio / Fin Break"];

/**
 * Captura real en curso (solo __DEV__): las filas siguen la fase, la prueba de
 * luz usa una barra indeterminada y el Cancelar vive en la tarjeta (el panel
 * izquierdo lo ocupa el detector).
 */
export interface TabletCaptureCard {
  phase: TabletCapturePhase;
  onCancel?: () => void;
}

interface Props {
  flow: TabletPunchFlow;
  session: TabletPunchSession | null;
  onHistoryScroll: () => void;
  capture?: TabletCaptureCard;
  /** Feriado del día para el aviso de reposo (solo se ve si hoy es no laborable). */
  holiday: TodayHoliday | null;
  styles: TabletPunchStyles;
}

export default function TabletStatusCard({
  flow,
  session,
  onHistoryScroll,
  capture,
  holiday,
  styles,
}: Props) {
  const { scale } = useResponsive();
  const { state } = flow;
  const history = session && (
    <TabletDayHistory
      rows={getTabletHistory(session)}
      onScrollBeginDrag={onHistoryScroll}
      styles={styles}
    />
  );

  return (
    <View style={styles.infoCard}>
      <View style={[styles.infoHead, state === "blocked" && styles.infoHeadBlocked]}>
        <Head flow={flow} session={session} styles={styles} />
      </View>
      <View style={styles.infoBody}>
        {state === "idle" && <IdleBody flow={flow} holiday={holiday} styles={styles} />}
        {state === "recognizing" && <Steps capture={capture} styles={styles} />}
        {state === "reason" && history}
        {state === "registered" && session && (
          <>
            <RegisteredSummary session={session} styles={styles} />
            {history}
          </>
        )}
        {state === "noAction" && (
          <>
            <Text style={styles.message}>{flow.message ?? NO_ACTION_MESSAGE}</Text>
            {history}
          </>
        )}
        {state === "blocked" && (
          <View style={styles.banner}>
            <Ionicons name="warning-outline" size={scale(30)} color={ERROR_TEXT} />
            <Text style={styles.bannerText}>{BLOCKED_MESSAGE}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

function HeadIcon({ tone, children }: { tone: SectionTone; children: React.ReactNode }) {
  const { scale } = useResponsive();
  return (
    <SectionIcon tone={tone} size={scale(40)} radius={RADIUS_LG}>
      {children}
    </SectionIcon>
  );
}

function Pill({
  text,
  box,
  label,
  styles,
}: {
  text: string;
  box: StyleProp<ViewStyle>;
  label: StyleProp<TextStyle>;
  styles: TabletPunchStyles;
}) {
  return (
    <View style={[styles.pill, box]}>
      <Text style={[styles.pillText, label]}>{text}</Text>
    </View>
  );
}

function Head({
  flow,
  session,
  styles,
}: {
  flow: TabletPunchFlow;
  session: TabletPunchSession | null;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  const iconSize = scale(22);
  const action = session?.action;

  if (flow.state === "idle") {
    return (
      <>
        <HeadIcon tone="green">
          <Ionicons name="camera-outline" size={iconSize} color={SECTION_ICON_COLOR} />
        </HeadIcon>
        <Text style={styles.infoHeadText}>
          Toca la imagen y mira a la cámara. El sistema te reconoce y registra la acción que te
          toca según tu horario.
        </Text>
      </>
    );
  }
  if (flow.state === "blocked") {
    return (
      <>
        <HeadIcon tone="red">
          <Ionicons name="alert-circle-outline" size={iconSize} color={SECTION_ICON_COLOR} />
        </HeadIcon>
        <Text style={[styles.infoTitle, styles.infoTitleError]}>No se pudo registrar</Text>
        <Pill
          text={formatAttempt(flow.attempts)}
          box={styles.pillError}
          label={styles.pillErrorText}
          styles={styles}
        />
      </>
    );
  }
  if (flow.state === "noAction" && session) {
    return (
      <>
        <HeadIcon tone="blue">
          <Ionicons name="person-outline" size={iconSize} color={SECTION_ICON_COLOR} />
        </HeadIcon>
        <Text style={styles.infoTitle}>{session.person.user.fullName}</Text>
      </>
    );
  }
  if ((flow.state === "reason" || flow.state === "registered") && action) {
    const done = flow.state === "registered";
    return (
      <>
        <HeadIcon tone="blue">
          <Ionicons name={CATEGORY_ICONS[action.category]} size={iconSize} color={SECTION_ICON_COLOR} />
        </HeadIcon>
        <Text style={styles.infoTitle}>{action.label}</Text>
        <Pill
          text={done ? "Registrado" : "Falta el motivo"}
          box={done ? styles.pillSuccess : styles.pillWarning}
          label={done ? styles.pillSuccessText : styles.pillWarningText}
          styles={styles}
        />
      </>
    );
  }
  return (
    <>
      <HeadIcon tone="blue">
        <ActivityIndicator color={SECTION_ICON_COLOR} />
      </HeadIcon>
      <Text style={styles.infoTitle}>Verificando…</Text>
      <Pill
        text={formatAttempt(getAttemptNumber(flow))}
        box={styles.pillBlue}
        label={styles.pillBlueText}
        styles={styles}
      />
    </>
  );
}

/**
 * Aviso informativo de feriado (mismo estilo que Registrar Acceso). Reloj
 * propio por minuto: al cambiar de día (RD) deja de salir sin esperar a
 * otra recarga.
 */
function HolidayNotice({
  holiday,
  styles,
}: {
  holiday: TodayHoliday | null;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  const text = formatTabletHolidayNotice(holiday, new Date(useNowMs(holiday != null, 60_000)));
  if (!text) return null;
  return (
    <View style={styles.holidayNotice}>
      <Ionicons name="calendar-outline" size={scale(22)} color={WARNING_TEXT_STRONG} />
      <Text style={styles.holidayNoticeText}>{text}</Text>
    </View>
  );
}

function IdleBody({
  flow,
  holiday,
  styles,
}: {
  flow: TabletPunchFlow;
  holiday: TodayHoliday | null;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  return (
    <>
      <Text style={styles.caption}>Acciones que se registran según tu horario</Text>
      <View style={styles.chipRow}>
        {ACTION_CHIPS.map((chip) => (
          <View key={chip} style={styles.chip}>
            <Text style={styles.chipText}>{chip}</Text>
          </View>
        ))}
      </View>
      <HolidayNotice holiday={holiday} styles={styles} />
      {flow.message ? (
        <View style={styles.notice}>
          <Ionicons
            name={flow.unavailable ? "cloud-offline-outline" : "information-circle-outline"}
            size={scale(24)}
            color={ERROR_COLOR}
          />
          <Text style={styles.noticeText}>{flow.message}</Text>
        </View>
      ) : isVerificationUnavailable(flow) ? (
        <View style={styles.notice}>
          <Ionicons name="cloud-offline-outline" size={scale(24)} color={ERROR_COLOR} />
          <Text style={styles.noticeText}>{UNAVAILABLE_MESSAGE}</Text>
        </View>
      ) : (
        hasFailedAttempt(flow) && (
          <View style={styles.notice}>
            <Ionicons name="alert-circle-outline" size={scale(24)} color={ERROR_COLOR} />
            <Text style={styles.noticeText}>{formatRemainingAttempts(flow.attempts)}</Text>
          </View>
        )
      )}
    </>
  );
}

/**
 * Sin `capture` (flujo mock) se pinta como siempre: luz en curso con la barra
 * fija. Con captura real, las filas salen de getCaptureSteps(phase).
 */
function Steps({
  capture,
  styles,
}: {
  capture?: TabletCaptureCard;
  styles: TabletPunchStyles;
}) {
  return (
    <>
      {getCaptureSteps(capture?.phase ?? "light").map((step) => (
        <StepRow
          key={step.id}
          id={step.id}
          label={step.label}
          status={step.status}
          indeterminate={capture != null}
          styles={styles}
        />
      ))}
      {capture?.onCancel && (
        <TouchableOpacity
          style={styles.cardCancel}
          onPress={capture.onCancel}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.cardCancelText}>Cancelar</Text>
        </TouchableOpacity>
      )}
    </>
  );
}

function StepRow({
  id,
  label,
  status,
  indeterminate,
  styles,
}: {
  id: TabletCaptureStepId;
  label: string;
  status: TabletCaptureStepStatus;
  indeterminate: boolean;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  const iconSize = scale(24);
  if (status === "done") {
    return (
      <View style={[styles.step, styles.stepDone]}>
        <Ionicons name="checkmark-circle-outline" size={iconSize} color={SUCCESS_COLOR} />
        <Text style={styles.stepLabel}>{label}</Text>
      </View>
    );
  }
  if (status === "pending") {
    return (
      <View style={[styles.step, styles.stepPending]}>
        <Ionicons name="ellipse-outline" size={iconSize} color={TEXT_PLACEHOLDER} />
        <Text style={[styles.stepLabel, styles.stepLabelPending]}>{label}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.step, styles.stepActive]}>
      <View style={styles.stepHead}>
        <ActivityIndicator color={PRIMARY_COLOR} />
        <Text style={styles.stepLabel}>{label}</Text>
        <Text style={styles.stepValue}>En curso</Text>
      </View>
      {id === "light" &&
        (indeterminate ? (
          <IndeterminateBar styles={styles} />
        ) : (
          <View style={styles.progressTrack}>
            <View style={styles.progressFill} />
          </View>
        ))}
    </View>
  );
}

const INDETERMINATE_SEGMENT = 0.4;
const INDETERMINATE_MS = 1300;

/**
 * Barra sin porcentaje: un segmento recorre la pista en bucle. El detector no
 * informa avance, así que no se simula progreso.
 */
function IndeterminateBar({ styles }: { styles: TabletPunchStyles }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [offset] = useState(() => new Animated.Value(0));
  const segmentWidth = trackWidth * INDETERMINATE_SEGMENT;

  useEffect(() => {
    if (trackWidth === 0) return;
    offset.setValue(0);
    const loop = Animated.loop(
      Animated.timing(offset, {
        toValue: 1,
        duration: INDETERMINATE_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [trackWidth, offset]);

  return (
    <View
      style={styles.progressTrack}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityLabel="Prueba de luz en curso"
    >
      {trackWidth > 0 && (
        <Animated.View
          style={[
            styles.progressSegment,
            {
              width: segmentWidth,
              transform: [
                {
                  translateX: offset.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-segmentWidth, trackWidth],
                  }),
                },
              ],
            },
          ]}
        />
      )}
    </View>
  );
}

function RegisteredSummary({
  session,
  styles,
}: {
  session: TabletPunchSession;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  const { action, result } = session;
  if (!action || !result) return null;
  const { time, period } = formatRDClock(result.punchedAt);
  const detail = getTabletPunchDetail(session);

  return (
    <>
      <View style={styles.punchCard}>
        <View style={styles.punchIcon}>
          <Ionicons name="time-outline" size={scale(28)} color={HEADER_TEXT} />
        </View>
        <View style={styles.punchInfo}>
          <Text style={styles.punchLabel}>Hora del ponche</Text>
          <View style={styles.timeRow}>
            <Text style={styles.punchTime}>{time}</Text>
            <Text style={styles.punchPeriod}>{period}</Text>
          </View>
          <Text style={styles.punchDate}>{formatRDMarkedDay(result.punchedAt)}</Text>
        </View>
      </View>
      <View style={styles.grid}>
        <View style={styles.gridCell}>
          <Text style={styles.gridLabel}>Tipo</Text>
          <View style={[styles.cellPill, styles.cellPillBlue]}>
            <Text style={[styles.cellPillText, styles.pillBlueText]}>{action.category}</Text>
          </View>
        </View>
        <View style={styles.gridCell}>
          <Text style={styles.gridLabel}>Estado</Text>
          <View style={[styles.cellPill, { backgroundColor: getStatusTint(result.status) }]}>
            <Text style={[styles.cellPillText, { color: getStatusColor(result.status) }]}>
              {result.status}
            </Text>
          </View>
        </View>
        {detail && (
          <View style={styles.gridCell}>
            <Text style={styles.gridLabel}>{detail.label}</Text>
            <Text style={[styles.detailValue, detail.label === "Tardanza" && styles.detailLate]}>
              {detail.value}
            </Text>
          </View>
        )}
      </View>
    </>
  );
}
