import { globalScene } from "#app/global-scene";
import {
  createIconDataUrl,
  getNextCustomSpeciesId,
  registerCustomSpeciesRecord,
  registerUserCustomSpeciesTextures,
  saveUserCustomSpeciesRecord,
  type UserCustomSpeciesRecord,
} from "#custom/user-custom-species";
import { allMoves } from "#data/data-lists";
import { MoveId } from "#enums/move-id";
import { PokemonType } from "#enums/pokemon-type";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";

const typeAliases: Record<string, PokemonType> = {
  grass: PokemonType.GRASS,
  fire: PokemonType.FIRE,
  water: PokemonType.WATER,
  electric: PokemonType.ELECTRIC,
  psychic: PokemonType.PSYCHIC,
  ice: PokemonType.ICE,
  dragon: PokemonType.DRAGON,
  dark: PokemonType.DARK,
  fairy: PokemonType.FAIRY,
  normal: PokemonType.NORMAL,
  fighting: PokemonType.FIGHTING,
  flying: PokemonType.FLYING,
  poison: PokemonType.POISON,
  ground: PokemonType.GROUND,
  rock: PokemonType.ROCK,
  bug: PokemonType.BUG,
  ghost: PokemonType.GHOST,
  steel: PokemonType.STEEL,
  草: PokemonType.GRASS,
  火: PokemonType.FIRE,
  水: PokemonType.WATER,
  电: PokemonType.ELECTRIC,
  超: PokemonType.PSYCHIC,
  冰: PokemonType.ICE,
  龙: PokemonType.DRAGON,
  恶: PokemonType.DARK,
  妖: PokemonType.FAIRY,
  普: PokemonType.NORMAL,
  格: PokemonType.FIGHTING,
  飞: PokemonType.FLYING,
  毒: PokemonType.POISON,
  地: PokemonType.GROUND,
  岩: PokemonType.ROCK,
  虫: PokemonType.BUG,
  鬼: PokemonType.GHOST,
  钢: PokemonType.STEEL,
};

function resolveTypeToken(token?: string | null): PokemonType | null {
  if (!token) {
    return null;
  }
  const key = token.trim().toLowerCase();
  if (!key) {
    return null;
  }
  if (key in typeAliases) {
    return typeAliases[key];
  }
  const enumKey = key.toUpperCase();
  if (PokemonType[enumKey as keyof typeof PokemonType] != null) {
    return PokemonType[enumKey as keyof typeof PokemonType];
  }
  return null;
}

function parseTypes(input?: string | null): PokemonType[] {
  if (!input) {
    return [];
  }
  const tokens = input
    .split(/[,，/\\s]+/)
    .map(t => t.trim())
    .filter(Boolean);
  const types: PokemonType[] = [];
  for (const token of tokens) {
    const resolved = resolveTypeToken(token);
    if (resolved != null && !types.includes(resolved)) {
      types.push(resolved);
    }
  }
  return types;
}

function resolveMoveIds(input: string): number[] {
  const tokens = input
    .split(/[,，\n]/)
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 4);
  const results: number[] = [];
  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const moveId = Number.parseInt(token, 10);
      if (allMoves[moveId]) {
        results.push(moveId);
        continue;
      }
    }
    const byEnum = (MoveId as unknown as Record<string, number>)[token.toUpperCase()];
    if (typeof byEnum === "number") {
      results.push(byEnum);
      continue;
    }
    const byName = allMoves.find(move => move?.name === token);
    if (byName) {
      results.push(byName.id);
      continue;
    }
    const match = allMoves.find(move => {
      if (!move) {
        return false;
      }
      const key = toCamelCase(MoveId[move.id]);
      return i18next.t(`move:${key}`) === token;
    });
    if (match) {
      results.push(match.id);
    }
  }
  return results;
}

async function promptForImage(): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.style.display = "none";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = event => {
        resolve(event.target?.result?.toString() ?? null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    document.body.appendChild(input);
    input.click();
  });
}

async function getImageSize(imageDataUrl: string): Promise<{ width: number; height: number } | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve({ width: image.width, height: image.height });
    image.onerror = () => resolve(null);
    image.src = imageDataUrl;
  });
}

async function resizeImageDataUrl(imageDataUrl: string, maxDimension: number): Promise<string> {
  const size = await getImageSize(imageDataUrl);
  if (!size) {
    return imageDataUrl;
  }
  const { width, height } = size;
  if (Math.max(width, height) <= maxDimension) {
    return imageDataUrl;
  }
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      const scale = maxDimension / Math.max(image.width, image.height);
      const targetWidth = Math.max(1, Math.round(image.width * scale));
      const targetHeight = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => resolve(imageDataUrl);
    image.src = imageDataUrl;
  });
}

export async function openPlayerCustomSpeciesWorkshop(): Promise<void> {
  const ui = globalScene.ui;
  ui.showText(i18next.t("menuUiHandler:customWorkshopStart"), null, () => ui.showText("", 0), 1200);

  const rawImageDataUrl = await promptForImage();
  const imageDataUrl = rawImageDataUrl ? await resizeImageDataUrl(rawImageDataUrl, 512) : null;
  if (!imageDataUrl) {
    ui.showText(i18next.t("menuUiHandler:customWorkshopMissingImage"), null, () => ui.showText("", 0));
    return;
  }

  const name = prompt(i18next.t("menuUiHandler:customWorkshopNamePrompt"))?.trim();
  if (!name) {
    ui.showText(i18next.t("menuUiHandler:customWorkshopCancelled"), null, () => ui.showText("", 0));
    return;
  }

  const type1Input = prompt(i18next.t("menuUiHandler:customWorkshopType1Prompt"));
  const primaryTypes = parseTypes(type1Input);
  const type1 = primaryTypes[0] ?? null;
  if (type1 == null) {
    ui.showText(i18next.t("menuUiHandler:customWorkshopInvalidType"), null, () => ui.showText("", 0));
    return;
  }

  const type2Input = prompt(i18next.t("menuUiHandler:customWorkshopType2Prompt"));
  const secondaryTypes = parseTypes(type2Input);
  const type2 = secondaryTypes[0] ?? primaryTypes[1] ?? null;

  const tier = prompt(i18next.t("menuUiHandler:customWorkshopTierPrompt"))?.trim() || "普通";
  const role = prompt(i18next.t("menuUiHandler:customWorkshopRolePrompt"))?.trim() || "输出";

  const height = Number.parseFloat(prompt(i18next.t("menuUiHandler:customWorkshopHeightPrompt")) ?? "1") || 1;
  const weight = Number.parseFloat(prompt(i18next.t("menuUiHandler:customWorkshopWeightPrompt")) ?? "10") || 10;
  const imageSize = await getImageSize(imageDataUrl);
  const maxDimension = imageSize ? Math.max(imageSize.width, imageSize.height) : 0;
  const suggestedScale = maxDimension > 0 ? Math.max(0.1, Math.min(1, 72 / maxDimension)) : 1;
  const spriteScaleInput =
    prompt(i18next.t("menuUiHandler:customWorkshopScalePrompt"), suggestedScale.toFixed(2)) ?? "1";
  const spriteScale = Number.parseFloat(spriteScaleInput) || suggestedScale;

  const movesInput = prompt(i18next.t("menuUiHandler:customWorkshopMovesPrompt")) ?? "";
  const moves = resolveMoveIds(movesInput);
  if (moves.length === 0) {
    ui.showText(i18next.t("menuUiHandler:customWorkshopMissingMoves"), null, () => ui.showText("", 0));
    return;
  }

  const id = getNextCustomSpeciesId();
  const iconDataUrl = await createIconDataUrl(imageDataUrl);

  const record: UserCustomSpeciesRecord = {
    id,
    name,
    type1,
    type2,
    tier,
    role,
    height,
    weight,
    moves,
    spriteScale: Math.min(Math.max(spriteScale, 0.1), 2.5),
    imageDataUrl,
    iconDataUrl,
  };

  const saved = saveUserCustomSpeciesRecord(record);
  if (!saved) {
    ui.showText(i18next.t("menuUiHandler:customWorkshopSaveFailed"), null, () => ui.showText("", 0));
    return;
  }
  registerCustomSpeciesRecord(record, false);
  registerUserCustomSpeciesTextures(globalScene as unknown as Phaser.Scene);

  ui.showText(i18next.t("menuUiHandler:customWorkshopAdded", { name }), null, () => ui.showText("", 0), 1500);
  setTimeout(() => {
    window.location.reload();
  }, 300);
}

export function openAdminCustomSpeciesWorkshop(): void {
  const ui = globalScene.ui;
  ui.showText(i18next.t("menuUiHandler:adminWorkshopInfo"), null, () => ui.showText("", 0));
}
