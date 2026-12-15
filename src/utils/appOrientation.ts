import * as ScreenOrientation from "expo-screen-orientation";
import { Dimensions } from "react-native";
import { getAppOrientationLock, type OrientationRequest } from "./tabletPunchRules";

const screen = Dimensions.get("screen");

export const DEVICE_ORIENTATION_LOCK = getAppOrientationLock(screen.width, screen.height);

const ORIENTATION_LOCKS: Record<OrientationRequest, ScreenOrientation.OrientationLock> = {
  portrait: ScreenOrientation.OrientationLock.PORTRAIT_UP,
  landscape: ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT,
  unlocked: ScreenOrientation.OrientationLock.DEFAULT,
};

export function requestOrientation(request: OrientationRequest, origin: string): void {
  if (__DEV__) console.log("[tabletpunch]", `orientación: ${request} (${origin})`);
  ScreenOrientation.lockAsync(ORIENTATION_LOCKS[request]).catch(() => {});
}
