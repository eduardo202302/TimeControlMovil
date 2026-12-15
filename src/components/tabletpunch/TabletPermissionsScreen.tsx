import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Linking, Text, TouchableOpacity, View } from "react-native";
import { TEXT_MUTED, TEXT_SECONDARY } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import {
  canAskTabletPermissions,
  PERMISSION_ASKABLE_TEXT,
  PERMISSION_DENIED_TEXT,
  PERMISSIONS_REQUIRED_MESSAGE,
  PERMISSIONS_REQUIRED_TITLE,
  TABLET_PERMISSION_LABELS,
  type TabletMissingPermission,
  type TabletPermissionKind,
} from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

const PERMISSION_ICONS: Record<TabletPermissionKind, keyof typeof Ionicons.glyphMap> = {
  camera: "camera-outline",
  location: "location-outline",
};

export default function TabletPermissionsScreen({
  missing,
  onGrant,
  styles,
}: {
  missing: TabletMissingPermission[];
  onGrant: () => void;
  styles: TabletPunchStyles;
}) {
  const { scale } = useResponsive();
  return (
    <View style={[styles.screen, styles.unavailable]}>
      <Ionicons name="lock-closed-outline" size={scale(48)} color={TEXT_MUTED} />
      <Text style={styles.permissionTitle}>{PERMISSIONS_REQUIRED_TITLE}</Text>
      <Text style={styles.unavailableText}>{PERMISSIONS_REQUIRED_MESSAGE}</Text>
      <View style={styles.permissionList}>
        {missing.map((permission) => (
          <View key={permission.kind} style={styles.permissionRow}>
            <Ionicons name={PERMISSION_ICONS[permission.kind]} size={scale(24)} color={TEXT_SECONDARY} />
            <Text style={styles.permissionLabel}>{TABLET_PERMISSION_LABELS[permission.kind]}</Text>
            <Text style={styles.permissionStatus}>
              {permission.canAskAgain ? PERMISSION_ASKABLE_TEXT : PERMISSION_DENIED_TEXT}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.permissionActions}>
        {canAskTabletPermissions(missing) && (
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={onGrant}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.permissionButtonText}>Conceder</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.permissionButtonSecondary}
          onPress={() => void Linking.openSettings().catch(() => {})}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.permissionButtonSecondaryText}>Abrir ajustes</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
