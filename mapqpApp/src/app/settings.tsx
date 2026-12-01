import { SettingsScreen } from "../components/settings/settings-screen";
import type { PreferenceIconName } from "../components/settings/preference-icon";
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, type AccessibilityActionEvent } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as Speech from "expo-speech";
import { File, Paths } from "expo-file-system";
import { useSettings, type AccessibilityPreference } from "../context/settings-context";
import type { DeviceAccessibilityPreference } from "../hooks/use-device-accessibility";
import { useAuthGuard } from "../hooks/use-auth-guard";
import defaultRoutePoints from "../data/route-points.json";

const ACCESSIBILITY_CONTROLS: {
  label: string; preference: AccessibilityPreference; devicePreference: DeviceAccessibilityPreference;
  icon: PreferenceIconName;
  description: string;
}[] = [
  { label: "Reduce Motion", preference: "reduceMotionEnabled", devicePreference: "reduceMotionEnabled", icon: "reduce-motion", description: "Reduces animations and movement in MapQP." },
  { label: "Bold Text", preference: "boldTextEnabled", devicePreference: "boldTextEnabled", icon: "format-bold", description: "Makes supported app text thicker and easier to read." },
  { label: "Increase Contrast", preference: "increaseContrastEnabled", devicePreference: "darkerSystemColorsEnabled", icon: "contrast-circle", description: "Increases contrast in supported interface elements to make them easier to distinguish." },
];

const KEYS_TO_DELETE = [
  "mapqp_tutorial_shown_once",
  "mapqp_microsoft_session",
  "mapqp_access_token",
  "mapqp_temp_code_session",
  "mapqp_temp_code_expires_at",
  "wpi_map_last_location",
];

export default function SettingsPage() {
  const navigation = useNavigation();
  useAuthGuard();
  useFocusEffect(
    useCallback(() => {
      Speech.stop();
    }, [])
  );

  const {
    setSettingsAppearance, 
    setColorVisionPreset,
    setThemePreference,
    setBatterySaverEnabled,
    setGuidanceVoice, setKeepScreenAwake, setArrivalSpeech, setArrivalVibration,
    setTurnVibration, setRerouteVibration, setManageSpeechAudio,
    setRepeatGuidanceEnabled, setRepeatGuidanceSeconds, setGuidanceDistance, setGuidanceRate, setGuidanceVolume,
    navigationMode,
    setNavigationMode,
    setHasSelectedMode,
    setDistanceUnits,
    setDirectionStyle,
    resetAvoidStairsPreference,
    fontSize,
    setFontSize,
    settingsLoaded,
    resetAccessibilitySettings,
  } = useSettings();

  const [mapVersion, setMapVersion] = useState<string>(
    defaultRoutePoints.version ? String(defaultRoutePoints.version) : "1.0"
  );

  useEffect(() => {
    async function loadMapVersion() {
      try {
        const routeFile = new File(Paths.document, "route-points.json");
        if (routeFile.exists) {
          const content = await routeFile.text();
          const parsed = JSON.parse(content);
          if (parsed.version) {
            setMapVersion(String(parsed.version));
          }
        }
      } catch (err) {
        console.error("Error reading local map version:", err);
      }
    }
    void loadMapVersion();
  }, []);

  // Mount the selected map behind Settings; the stack's eventual replace reuses
  // this preloaded route, including its WebView, instead of starting it on exit.
  useEffect(() => {
    if (!settingsLoaded) return;
    router.prefetch(navigationMode === "accessibility"
      ? "/accessibility-navigation" : "/standard-navigation");
  }, [navigationMode, settingsLoaded]);

  const changeNavigationMode = (mode: "standard" | "accessibility") => {
    Speech.stop();
    setNavigationMode(mode);
    const state = navigation.getState();
    if (!state) return;
    const settingsIndex = state.index;
    const source = state.routes[settingsIndex - 1];
    const target = mode === "standard" ? "standard-navigation" : "accessibility-navigation";
    if (state.routes[settingsIndex]?.name === "settings" && source &&
        (source.name === "standard-navigation" || source.name === "accessibility-navigation") &&
        source.name !== target) {
      navigation.dispatch({
        type: "REPLACE", target: state.key, source: source.key,
        payload: { name: target },
      });
    }
  };

  const { from } = useLocalSearchParams<{ from?: string }>();

  const handleBackFromSettings = () => {
    Speech.stop();
    // The root coordinator applies the selected mode after this pop completes,
    // using the same path as iOS swipe-back and Android hardware back.
    router.back();
  };

  const returnToLandingPage = () => {
    Speech.stop();
    setHasSelectedMode(false);
    router.replace("/landing-page");
  };

  const handleFontSizeAccessibilityAction = (
    event: AccessibilityActionEvent
  ) => {
    if (event.nativeEvent.actionName === "increment") {
      setFontSize(Math.min(1.8, Math.round((fontSize + 0.1) * 10) / 10));
    } else if (event.nativeEvent.actionName === "decrement") {
      setFontSize(Math.max(0.8, Math.round((fontSize - 0.1) * 10) / 10));
    }
  };

  const deleteLocalStorage = () => {
    Alert.alert(
      "Delete local data?",
      "This will remove your saved settings, login session, recent searches, and cached location from this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                Speech.stop();
                await Promise.all(
                  KEYS_TO_DELETE.map((key) => SecureStore.deleteItemAsync(key))
                );

                setNavigationMode("standard");
                setHasSelectedMode(false);
                setDistanceUnits("imperial");
                setDirectionStyle("natural");
                resetAvoidStairsPreference();
                setFontSize(1);
                setSettingsAppearance("standard");
                setColorVisionPreset("default");
                setThemePreference("light");
                setBatterySaverEnabled(false);
                setGuidanceVoice("");
                setKeepScreenAwake(true);
                setArrivalSpeech(true);
                setArrivalVibration(true);
                setTurnVibration(true);
                setRerouteVibration(false);
                setManageSpeechAudio(false);
                setRepeatGuidanceEnabled(true);
                setRepeatGuidanceSeconds(10);
                setGuidanceDistance(25);
                setGuidanceRate(1);
                setGuidanceVolume(1);
                resetAccessibilitySettings();

                Alert.alert(
                  "Local data deleted",
                  "Your saved app data was removed. You will be asked to sign in again.",
                  [
                    {
                      text: "Continue",
                      onPress: () => router.replace("/loading-screen"),
                    },
                  ]
                );
              } catch (error) {
                console.error("Failed to delete local storage:", error);
                Alert.alert(
                  "Unable to delete local data",
                  "Your saved app data could not be removed. Please try again."
                );
              }
            })();
          },
        },
      ]
    );
  };

  return <SettingsScreen from={from} mapVersion={mapVersion}
    onBack={handleBackFromSettings} onHome={returnToLandingPage}
    onDelete={deleteLocalStorage} onNavigationModeChange={changeNavigationMode}
    onFontSizeAccessibilityAction={handleFontSizeAccessibilityAction}
    accessibilityControls={ACCESSIBILITY_CONTROLS} />;
}
