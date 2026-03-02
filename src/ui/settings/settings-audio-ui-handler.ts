import type { UiMode } from "#enums/ui-mode";
import { SettingType } from "#system/settings";
import { AbstractSettingsUiHandler } from "#ui/abstract-settings-ui-handler";
import i18next from "i18next";

export class SettingsAudioUiHandler extends AbstractSettingsUiHandler {
  /**
   * Creates an instance of SettingsAudioUiHandler.
   *
   * @param mode - The UI mode, optional.
   */
  constructor(mode: UiMode | null = null) {
    super(SettingType.AUDIO, mode);
    this.title = i18next.t("settings:audio");
    this.localStorageKey = "settings";
    this.rowsToDisplay = 6;
  }
}
