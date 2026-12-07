import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import SectionIcon from "@/components/ui/SectionIcon";
import {
  ERROR_TEXT,
  HEADER_TEXT,
  ON_PRIMARY,
  PRIMARY_COLOR,
  SECTION_ICON_COLOR,
  SUCCESS_COLOR,
  TEXT_PLACEHOLDER,
  WARNING_ACCENT,
} from "@/constants/colors";
import { RADIUS_MD, useResponsive } from "@/constants/responsive";
import {
  MOCK_EMPLOYEE_INITIALS,
  MOCK_PROFILE_MOVES,
  MOCK_PUNCH_STATUS,
  MOCK_PUNCH_TYPE_LABEL,
} from "@/constants/tabletPunchMock";
import type { EmployeeOption } from "../../utils/adminPunchRules";
import {
  AUTO_RETURN_SECONDS,
  BLOCKED_DETAIL,
  BLOCKED_MESSAGE,
  formatAttempt,
  formatAutoReturn,
  formatRDClock,
  formatRDMarkedDay,
  formatRemainingAttempts,
  getAttemptNumber,
  hasFailedAttempt,
  type TabletPunchFlow,
} from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  flow: TabletPunchFlow;
  employee: EmployeeOption | null;
  punchedAt: Date | null;
  onStart: () => void;
  onCancel: () => void;
  onReset: () => void;
  styles: TabletPunchStyles;
}

export default function TabletStatusCard({
  flow,
  employee,
  punchedAt,
  onStart,
  onCancel,
  onReset,
  styles,
}: Props) {
  return (
    <View style={styles.statusCard}>
      {flow.state === "idle" && <IdleBlock flow={flow} onStart={onStart} styles={styles} />}
      {flow.state === "recognizing" && (
        <RecognizingBlock flow={flow} onCancel={onCancel} styles={styles} />
      )}
      {flow.state === "registered" && employee && punchedAt && (
        <RegisteredBlock employee={employee} punchedAt={punchedAt} onDone={onReset} styles={styles} />
      )}
      {flow.state === "blocked" && <BlockedBlock flow={flow} onReset={onReset} styles={styles} />}
    </View>
  );
}

function Pill({
  text,
  box,
  label,
  icon,
  styles,
}: {
  text: string;
  box: StyleProp<ViewStyle>;
  label: StyleProp<TextStyle>;
  icon?: React.ReactNode;
  styles: TabletPunchStyles;
}) {
  return (
    <View style={[styles.pill, box]}>
      {icon}
      <Text style={[styles.pillText, label]}>{text}</Text>
    </View>
  );
}

function TitleIcon({
  tone,
  icon,
}: {
  tone: "blue" | "green";
  icon: keyof typeof Ionicons.glyphMap;
}) {
  const { scale } = useResponsive();
  return (
    <SectionIcon tone={tone} size={scale(36)} radius={RADIUS_MD}>
      <Ionicons name={icon} size={20} color={SECTION_ICON_COLOR} />
    </SectionIcon>
  );
}

function OutlineButton({
  text,
  onPress,
  styles,
}: {
  text: string;
  onPress: () => void;
  styles: TabletPunchStyles;
}) {
  return (
    <View style={styles.footer}>
      <TouchableOpacity style={styles.outlineBtn} onPress={onPress} activeOpacity={0.85}>
        <Text style={styles.outlineBtnText}>{text}</Text>
      </TouchableOpacity>
    </View>
  );
}

function IdleBlock({
  flow,
  onStart,
  styles,
}: {
  flow: TabletPunchFlow;
  onStart: () => void;
  styles: TabletPunchStyles;
}) {
  return (
    <>
      <View style={styles.titleRow}>
        <TitleIcon tone="blue" icon="camera-outline" />
        <Text style={styles.title}>Registrar Acceso</Text>
      </View>
      <Text style={styles.body}>
        Toca el botón y mira a la cámara. El sistema te reconoce y marca tu Inicio o Fin de
        Jornada según la hora.
      </Text>
      <View style={styles.chipRow}>
        <View style={styles.chip}>
          <Text style={[styles.pillText, styles.textBlue]}>Inicio Jornada</Text>
        </View>
        <View style={styles.chip}>
          <Text style={[styles.pillText, styles.textBlue]}>Fin Jornada</Text>
        </View>
      </View>
      {hasFailedAttempt(flow) && (
        <View style={styles.notice}>
          <Ionicons name="alert-circle-outline" size={22} color={WARNING_ACCENT} />
          <Text style={styles.noticeText}>{formatRemainingAttempts(flow.attempts)}</Text>
        </View>
      )}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.primaryBtn} onPress={onStart} activeOpacity={0.85}>
          <Ionicons name="scan-outline" size={26} color={ON_PRIMARY} />
          <Text style={styles.primaryBtnText}>Iniciar reconocimiento</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

function RecognizingBlock({
  flow,
  onCancel,
  styles,
}: {
  flow: TabletPunchFlow;
  onCancel: () => void;
  styles: TabletPunchStyles;
}) {
  const progress = `${(MOCK_PROFILE_MOVES.done / MOCK_PROFILE_MOVES.total) * 100}%` as const;
  return (
    <>
      <View style={styles.titleRowSpread}>
        <Text style={styles.title}>Verificando…</Text>
        <Pill
          text={formatAttempt(getAttemptNumber(flow))}
          box={[styles.badge, styles.badgeBlue]}
          label={styles.textBlue}
          styles={styles}
        />
      </View>
      <View style={styles.steps}>
        <View style={[styles.step, styles.stepDone]}>
          <Ionicons name="checkmark-circle-outline" size={26} color={SUCCESS_COLOR} />
          <Text style={styles.stepLabel}>Rostro detectado</Text>
        </View>
        <View style={[styles.step, styles.stepActive]}>
          <View style={styles.stepHead}>
            <ActivityIndicator color={PRIMARY_COLOR} />
            <Text style={styles.stepLabel}>Movimientos de perfil</Text>
            <Text style={styles.stepValue}>
              {`${MOCK_PROFILE_MOVES.done} de ${MOCK_PROFILE_MOVES.total}`}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: progress }]} />
          </View>
        </View>
        <View style={[styles.step, styles.stepPending]}>
          <Ionicons name="ellipse-outline" size={26} color={TEXT_PLACEHOLDER} />
          <Text style={[styles.stepLabel, styles.stepLabelPending]}>Identificación</Text>
        </View>
      </View>
      <OutlineButton text="Cancelar" onPress={onCancel} styles={styles} />
    </>
  );
}

function RegisteredBlock({
  employee,
  punchedAt,
  onDone,
  styles,
}: {
  employee: EmployeeOption;
  punchedAt: Date;
  onDone: () => void;
  styles: TabletPunchStyles;
}) {
  const [secondsLeft, setSecondsLeft] = useState(AUTO_RETURN_SECONDS);
  const { time, period } = formatRDClock(punchedAt);

  useEffect(() => {
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(s - 1, 0)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (secondsLeft === 0) onDone();
  }, [secondsLeft, onDone]);

  return (
    <>
      <View style={styles.titleRow}>
        <TitleIcon tone="green" icon="checkmark" />
        <Text style={[styles.title, styles.titleSuccess]}>Acceso registrado</Text>
      </View>
      <View style={styles.employee}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{MOCK_EMPLOYEE_INITIALS}</Text>
        </View>
        <View style={styles.employeeInfo}>
          <Text style={styles.employeeName}>{employee.fullName}</Text>
          <Text style={styles.employeeMeta}>
            {`ID ${employee.schoolUserId} · ${employee.roleName}`}
          </Text>
        </View>
      </View>
      <View style={styles.grid}>
        <View style={styles.gridCell}>
          <Text style={styles.gridLabel}>Tipo</Text>
          <Pill
            text={MOCK_PUNCH_TYPE_LABEL}
            box={styles.pillBlue}
            label={styles.textBlue}
            styles={styles}
          />
        </View>
        <View style={styles.gridCell}>
          <Text style={styles.gridLabel}>Estado</Text>
          <Pill
            text={MOCK_PUNCH_STATUS}
            box={styles.pillGreen}
            label={styles.textGreen}
            styles={styles}
          />
        </View>
      </View>
      <View style={styles.punchCard}>
        <View style={styles.punchIcon}>
          <Ionicons name="time-outline" size={30} color={HEADER_TEXT} />
        </View>
        <View style={styles.punchInfo}>
          <Text style={styles.punchLabel}>Hora del ponche</Text>
          <View style={styles.timeRow}>
            <Text style={styles.punchTime}>{time}</Text>
            <Text style={styles.punchPeriod}>{period}</Text>
          </View>
          <Pill
            text={`Marcado · ${formatRDMarkedDay(punchedAt)}`}
            box={[styles.pillGreen, styles.punchPill]}
            label={[styles.textGreen, styles.punchPillText]}
            icon={<Ionicons name="checkmark" size={14} color={SUCCESS_COLOR} />}
            styles={styles}
          />
        </View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.countdown}>{formatAutoReturn(secondsLeft)}</Text>
      </View>
    </>
  );
}

function BlockedBlock({
  flow,
  onReset,
  styles,
}: {
  flow: TabletPunchFlow;
  onReset: () => void;
  styles: TabletPunchStyles;
}) {
  return (
    <>
      <View style={styles.titleRowSpread}>
        <Text style={[styles.title, styles.titleError]}>No se pudo registrar</Text>
        <Pill
          text={formatAttempt(getAttemptNumber(flow))}
          box={[styles.badge, styles.badgeRed]}
          label={styles.textRed}
          styles={styles}
        />
      </View>
      <View style={styles.banner}>
        <Ionicons name="warning-outline" size={30} color={ERROR_TEXT} />
        <View style={styles.bannerBody}>
          <Text style={styles.bannerTitle}>{BLOCKED_MESSAGE}</Text>
          <Text style={styles.bannerText}>{BLOCKED_DETAIL}</Text>
        </View>
      </View>
      <OutlineButton text="Volver al inicio" onPress={onReset} styles={styles} />
    </>
  );
}
