import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { getTags } from "../../api/getTags";
import { useSchoolStore } from "../../../store/useSchoolStore";
import type { TodayHoliday } from "../../../types/typeStore/SchoolStoreType";
import { getActiveSchoolId, requestChooseSchool } from "../../utils/chooseCompany";
import type { Tag } from "../../utils/punchRules";
import {
  getTabletSessionCredentials,
  readChooseSchoolSnapshot,
  type ChooseSchoolSnapshot,
} from "../../utils/tabletPunchApi";
import {
  getSessionCompanySettings,
  selectBreakTags,
  shouldRefreshTabletCompany,
  TABLET_COMPANY_CHECK_MS,
} from "../../utils/tabletPunchRules";
import { tabletLog as log } from "./useTabletLiveCapture";

interface TabletCompanyState {
  settings: Record<string, unknown> | null;
  holiday: TodayHoliday | null;
  breakTags: Tag[] | null;
}

export interface TabletCompanyContext extends TabletCompanyState {
  loadBreakTags: () => Promise<Tag[] | null>;
}

async function fetchCompanySnapshot(): Promise<ChooseSchoolSnapshot | null> {
  const schoolId = getActiveSchoolId(useSchoolStore.getState().user);
  if (!schoolId) return null;
  const session = await getTabletSessionCredentials();
  if (!session) return null;
  try {
    const snapshot = readChooseSchoolSnapshot(
      await requestChooseSchool(session.urlColegio, session.token, schoolId),
    );
    return getActiveSchoolId(useSchoolStore.getState().user) === schoolId ? snapshot : null;
  } catch {
    return null;
  }
}

export function useTabletCompanyContext(): TabletCompanyContext {
  const [state, setState] = useState<TabletCompanyState>(() => {
    const { user, todayHoliday } = useSchoolStore.getState();
    return { settings: getSessionCompanySettings(user), holiday: todayHoliday, breakTags: null };
  });
  const stateRef = useRef(state);
  const sourceRef = useRef("sesión");
  const lastAtRef = useRef<number | null>(null);
  const loadingRef = useRef(false);

  const apply = useCallback((next: TabletCompanyState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const refresh = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    lastAtRef.current = Date.now();
    try {
      const [snapshot, allTags] = await Promise.all([fetchCompanySnapshot(), getTags()]);
      if (snapshot) sourceRef.current = "chooseschool";
      const previous = stateRef.current;
      const settings = snapshot?.settings ?? previous.settings;
      const breakTags = selectBreakTags(allTags, settings, previous.breakTags);
      log(
        "ajustes y feriado:",
        snapshot ? "chooseschool" : `sin respuesta, se conservan (${sourceRef.current})`,
        "· motivos:",
        allTags.length === 0 ? `sin respuesta (${breakTags ? breakTags.length : "nunca cargados"})` : breakTags?.length,
      );
      apply({ settings, holiday: snapshot ? snapshot.holiday : previous.holiday, breakTags });
    } finally {
      loadingRef.current = false;
    }
  }, [apply]);

  const loadBreakTags = useCallback(async () => {
    const allTags = await getTags();
    if (allTags.length === 0) return null;
    const previous = stateRef.current;
    const breakTags = selectBreakTags(allTags, previous.settings, previous.breakTags);
    apply({ ...previous, breakTags });
    return breakTags;
  }, [apply]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => {
        if (shouldRefreshTabletCompany(lastAtRef.current, Date.now())) void refresh();
      }, TABLET_COMPANY_CHECK_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  return { ...state, loadBreakTags };
}
