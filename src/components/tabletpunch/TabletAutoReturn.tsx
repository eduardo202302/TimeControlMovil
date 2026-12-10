import React, { useEffect, useState } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { AUTO_RETURN_SECONDS } from "../../utils/tabletPunchRules";

const TICK_MS = 1000;

interface Props {
  onDone: () => void;
  style?: StyleProp<TextStyle>;
}

export default function TabletAutoReturn({ onDone, style }: Props) {
  const [secondsLeft, setSecondsLeft] = useState(AUTO_RETURN_SECONDS);

  useEffect(() => {
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(s - 1, 0)), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (secondsLeft === 0) onDone();
  }, [secondsLeft, onDone]);

  return style ? <Text style={style}>{`${secondsLeft} s`}</Text> : null;
}
