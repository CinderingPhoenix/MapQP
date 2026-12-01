import { useMemo } from "react";
import { useColorVisionStyles } from "./use-color-vision-palette";
import { navigationScreenPresentation } from "../theme/navigation-theme";
import type { ColorVisionPreset } from "../theme/color-vision-palettes";
import type { ResolvedTheme } from "../theme/app-theme";

const TEXT_ROLES = { highlightedHeading: "highlightedHeading" } as const;

export function useNavigationScreenStyles<T extends object>(base: T, preset: ColorVisionPreset,
  increased: boolean, resolvedTheme: ResolvedTheme) {
  const legacyStyles = useColorVisionStyles(base, TEXT_ROLES);
  const presentation = useMemo(() => navigationScreenPresentation(preset, increased, resolvedTheme),
    [preset, increased, resolvedTheme]);
  const styles = useMemo(() => presentation.styles(legacyStyles), [presentation, legacyStyles]);
  return { presentation, styles };
}
