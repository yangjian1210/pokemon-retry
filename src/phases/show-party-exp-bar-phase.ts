import { globalScene } from "#app/global-scene";
import { Button } from "#enums/buttons";
import { ExpGainsSpeed } from "#enums/exp-gains-speed";
import { ExpNotification } from "#enums/exp-notification";
import { ExpBoosterModifier } from "#modifiers/modifier";
import { PlayerPartyMemberPokemonPhase } from "#phases/player-party-member-pokemon-phase";
import { NumberHolder } from "#utils/common";

export class ShowPartyExpBarPhase extends PlayerPartyMemberPokemonPhase {
  public readonly phaseName = "ShowPartyExpBarPhase";
  private expValue: number;

  constructor(partyMemberIndex: number, expValue: number) {
    super(partyMemberIndex);

    this.expValue = expValue;
  }

  start() {
    super.start();

    const oneTapExp = true;
    const pokemon = this.getPokemon();
    const exp = new NumberHolder(this.expValue);
    globalScene.applyModifiers(ExpBoosterModifier, true, exp);
    exp.value = Math.floor(exp.value);

    const lastLevel = pokemon.level;
    pokemon.addExp(exp.value);
    const newLevel = pokemon.level;
    if (newLevel > lastLevel) {
      globalScene.phaseManager.unshiftNew("LevelUpPhase", this.partyMemberIndex, lastLevel, newLevel);
    }
    globalScene.phaseManager.unshiftNew("HidePartyExpBarPhase");
    pokemon.updateInfo();

    const waitForAdvance = (): Promise<void> =>
      new Promise(resolve => {
        const pointerHandler = (pointer: Phaser.Input.Pointer) => {
          if (!pointer.leftButtonDown()) {
            return;
          }
          globalScene.ui.processInput(Button.ACTION);
        };
        globalScene.input.on("pointerdown", pointerHandler);
        globalScene.ui.showTextPromise("", 0, true).then(() => {
          globalScene.input.off("pointerdown", pointerHandler);
          resolve();
        });
      });

    if (oneTapExp) {
      globalScene.partyExpBar
        .showPokemonExp(pokemon, exp.value, globalScene.expParty === ExpNotification.ONLY_LEVEL_UP, newLevel)
        .then(() => waitForAdvance().then(() => this.end()));
      return;
    }

    if (globalScene.expParty === ExpNotification.SKIP) {
      this.end();
    } else if (globalScene.expParty === ExpNotification.ONLY_LEVEL_UP) {
      if (newLevel > lastLevel) {
        // this means if we level up
        // instead of displaying the exp gain in the small frame, we display the new level
        // we use the same method for mode 0 & 1, by giving a parameter saying to display the exp or the level
        globalScene.partyExpBar
          .showPokemonExp(pokemon, exp.value, globalScene.expParty === ExpNotification.ONLY_LEVEL_UP, newLevel)
          .then(() => {
            setTimeout(() => this.end(), 800 / Math.pow(2, globalScene.expGainsSpeed));
          });
      } else {
        this.end();
      }
    } else if (globalScene.expGainsSpeed < ExpGainsSpeed.SKIP) {
      globalScene.partyExpBar.showPokemonExp(pokemon, exp.value, false, newLevel).then(() => {
        setTimeout(() => this.end(), 500 / Math.pow(2, globalScene.expGainsSpeed));
      });
    } else {
      this.end();
    }
  }
}
