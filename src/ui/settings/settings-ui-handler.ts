import type { UiMode } from "#enums/ui-mode";
import { SettingType } from "#system/settings";
import { AbstractSettingsUiHandler } from "#ui/abstract-settings-ui-handler";
import i18next from "i18next";

export class SettingsUiHandler extends AbstractSettingsUiHandler {
  /**
   * Creates an instance of SettingsGamepadUiHandler.
   *
   * @param mode - The UI mode, optional.
   */
  constructor(mode: UiMode | null = null) {
    super(SettingType.GENERAL, mode);
    this.title = i18next.t("settings:general");
    this.localStorageKey = "settings";
  }
}
