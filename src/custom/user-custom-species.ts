import { globalScene } from "#app/global-scene";
import { starterPassiveAbilities } from "#balance/passives";
import { pokemonSpeciesLevelMoves } from "#balance/pokemon-level-moves";
import { speciesStarterCosts } from "#balance/starters";
import { allMoves, allSpecies } from "#data/data-lists";
import { GrowthRate } from "#data/exp";
import { PokemonSpecies } from "#data/pokemon-species";
import { AbilityId } from "#enums/ability-id";
import { MoveId } from "#enums/move-id";
import type { PokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";
import { RibbonData } from "#system/ribbons/ribbon-data";
import type { DexEntry } from "#types/dex-data";
import type { StarterDataEntry } from "#types/save-data";
import { getPokemonSpecies } from "#utils/pokemon-utils";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";

export const USER_CUSTOM_SPECIES_START = 9500;
const STORAGE_KEY = "pokerogue_user_custom_species_v1";
const DEFAULT_ICON_SIZE = 40;

export type UserCustomSpeciesRecord = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
  tier: string;
  role: string;
  height: number;
  weight: number;
  moves: number[];
  spriteScale: number;
  imageDataUrl: string;
  iconDataUrl: string;
};

const pendingTextureRecords: UserCustomSpeciesRecord[] = [];
const customSpeciesSpriteScale: Record<number, number> = {};
const customSpeciesRecords = new Map<number, UserCustomSpeciesRecord>();
const AUTO_SCALE_TARGET = 72;

const tierBaseTotals: Record<string, number> = {
  普通: 480,
  精良: 520,
  优秀: 560,
  史诗: 680,
  传说: 720,
  伪神: 760,
  真神: 800,
  normal: 480,
  fine: 520,
  excellent: 560,
  epic: 680,
  legendary: 720,
  pseudo: 760,
  god: 800,
};

const tierStarterCosts: Record<string, number> = {
  普通: 3,
  精良: 4,
  优秀: 5,
  史诗: 7,
  传说: 8,
  伪神: 9,
  真神: 10,
  normal: 3,
  fine: 4,
  excellent: 5,
  epic: 7,
  legendary: 8,
  pseudo: 9,
  god: 10,
};

const roleWeights: Record<string, number[]> = {
  输出: [0.14, 0.2, 0.12, 0.26, 0.12, 0.16],
  坦克: [0.26, 0.12, 0.2, 0.1, 0.2, 0.12],
  速度: [0.12, 0.18, 0.1, 0.18, 0.12, 0.3],
  辅助: [0.18, 0.12, 0.16, 0.16, 0.2, 0.18],
  damage: [0.14, 0.2, 0.12, 0.26, 0.12, 0.16],
  tank: [0.26, 0.12, 0.2, 0.1, 0.2, 0.12],
  speed: [0.12, 0.18, 0.1, 0.18, 0.12, 0.3],
  support: [0.18, 0.12, 0.16, 0.16, 0.2, 0.18],
};

function getTierBaseTotal(tier: string): number {
  return tierBaseTotals[tier] ?? 480;
}

function getStarterCostForTier(tier: string): number {
  return tierStarterCosts[tier] ?? 3;
}

function getRoleWeights(role: string): number[] {
  return roleWeights[role] ?? roleWeights["输出"];
}

function buildBaseStats(total: number, role: string): number[] {
  const weights = getRoleWeights(role);
  const baseStats = weights.map(weight => Math.max(10, Math.round(total * weight)));
  let diff = total - baseStats.reduce((sum, stat) => sum + stat, 0);
  const order = [3, 1, 5, 0, 2, 4];
  let index = 0;
  while (diff !== 0) {
    const statIndex = order[index % order.length];
    baseStats[statIndex] += diff > 0 ? 1 : -1;
    diff += diff > 0 ? -1 : 1;
    index += 1;
  }
  return baseStats;
}

function ensureEnumEntry(id: number): string {
  const enumKey = `CUSTOM_${id}`;
  const enumObj = SpeciesId as unknown as Record<string, number | string>;
  if (!(enumKey in enumObj)) {
    enumObj[enumKey] = id;
  }
  if (!(id in enumObj)) {
    enumObj[id] = enumKey;
  }
  return enumKey;
}

function ensureI18nEntry(enumKey: string, name: string, category: string): void {
  const key = toCamelCase(enumKey);
  const languages = new Set([i18next.language, "en", "zh-Hans"]);
  for (const lang of languages) {
    if (!lang) {
      continue;
    }
    i18next.addResource(lang, "pokemon", key, name);
    i18next.addResource(lang, "pokemonCategory", `${key}Category`, category);
  }
}

function getDefaultDexEntry(): DexEntry {
  return {
    seenAttr: 0n,
    caughtAttr: 0n,
    natureAttr: 0,
    seenCount: 0,
    caughtCount: 0,
    hatchedCount: 0,
    ivs: [0, 0, 0, 0, 0, 0],
    ribbons: new RibbonData(0),
  } as DexEntry;
}

function getDefaultStarterEntry(): StarterDataEntry {
  return {
    moveset: null,
    eggMoves: 0,
    candyCount: 0,
    friendship: 0,
    abilityAttr: 0,
    passiveAttr: 0,
    valueReduction: 0,
    classicWinCount: 0,
  };
}

export function ensureGameDataForCustomSpecies(speciesId: number): void {
  if (!globalScene?.gameData) {
    return;
  }
  if (!globalScene.gameData.dexData[speciesId]) {
    globalScene.gameData.dexData[speciesId] = getDefaultDexEntry();
  }
  if (!globalScene.gameData.starterData[speciesId]) {
    globalScene.gameData.starterData[speciesId] = getDefaultStarterEntry();
  }
  const species = getPokemonSpecies(speciesId as SpeciesId);
  const fullAttr = species.getFullUnlocksData();
  const dexEntry = globalScene.gameData.dexData[speciesId];
  dexEntry.seenAttr = fullAttr;
  dexEntry.caughtAttr = fullAttr;
  dexEntry.seenCount = Math.max(dexEntry.seenCount ?? 0, 1);
  dexEntry.caughtCount = Math.max(dexEntry.caughtCount ?? 0, 1);
}

function resolveMoveIds(moves: number[]): MoveId[] {
  const validMoves = moves.filter(moveId => allMoves[moveId]);
  if (validMoves.length > 0) {
    return validMoves as MoveId[];
  }
  return [MoveId.TACKLE, MoveId.GROWL, MoveId.QUICK_ATTACK, MoveId.TAIL_WHIP];
}

export function registerCustomSpeciesRecord(record: UserCustomSpeciesRecord, deferTextures = true): void {
  if (allSpecies.some(species => species.speciesId === record.id)) {
    return;
  }
  customSpeciesRecords.set(record.id, record);

  const enumKey = ensureEnumEntry(record.id);
  const category = record.role || "Custom";
  ensureI18nEntry(enumKey, record.name, category);

  const total = getTierBaseTotal(record.tier);
  const [hp, atk, def, spatk, spdef, spd] = buildBaseStats(total, record.role);

  const species = new PokemonSpecies(
    record.id as SpeciesId,
    9,
    record.tier === "伪神",
    ["传说", "真神"].includes(record.tier),
    record.tier === "真神",
    category,
    record.type1,
    record.type2,
    record.height,
    record.weight,
    AbilityId.RUN_AWAY,
    AbilityId.NONE,
    AbilityId.NONE,
    total,
    hp,
    atk,
    def,
    spatk,
    spdef,
    spd,
    45,
    50,
    200,
    GrowthRate.MEDIUM_FAST,
    50,
    false,
  );

  (allSpecies as PokemonSpecies[]).push(species);
  speciesStarterCosts[record.id as SpeciesId] = getStarterCostForTier(record.tier);
  starterPassiveAbilities[record.id as SpeciesId] = { 0: AbilityId.RUN_AWAY };

  const moveIds = resolveMoveIds(record.moves);
  pokemonSpeciesLevelMoves[record.id as SpeciesId] = moveIds.map(moveId => [1, moveId]);

  customSpeciesSpriteScale[record.id] = record.spriteScale > 0 ? record.spriteScale : 1;
  pendingTextureRecords.push(record);
  ensureGameDataForCustomSpecies(record.id);

  if (!deferTextures) {
    registerUserCustomSpeciesTextures(globalScene as unknown as Phaser.Scene);
  }
}

export function registerUserCustomSpeciesData(): void {
  if (typeof window === "undefined") {
    return;
  }
  const records = loadUserCustomSpeciesRecords();
  records.forEach(record => registerCustomSpeciesRecord(record, true));
}

export function ensureCustomSpeciesTextures(scene: Phaser.Scene, speciesId: number): void {
  if (scene.textures.exists(`pokemon_icons_user_${speciesId}`) && scene.textures.exists(`pkmn__${speciesId}`)) {
    return;
  }
  const record = customSpeciesRecords.get(speciesId);
  if (record) {
    registerTexturesForRecord(scene, record);
  }
}

export function registerUserCustomSpeciesTextures(scene: Phaser.Scene): void {
  if (pendingTextureRecords.length === 0) {
    return;
  }

  const records = pendingTextureRecords.splice(0, pendingTextureRecords.length);
  for (const record of records) {
    registerTexturesForRecord(scene, record);
    ensureGameDataForCustomSpecies(record.id);
  }
}

export function saveUserCustomSpeciesRecord(record: UserCustomSpeciesRecord): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const records = loadUserCustomSpeciesRecords();
  const existingIndex = records.findIndex(item => item.id === record.id);
  if (existingIndex >= 0) {
    records[existingIndex] = record;
  } else {
    records.push(record);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

export function loadUserCustomSpeciesRecords(): UserCustomSpeciesRecord[] {
  if (typeof window === "undefined") {
    return [];
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as UserCustomSpeciesRecord[];
    }
  } catch {
    return [];
  }
  return [];
}

export function getNextCustomSpeciesId(): number {
  const records = loadUserCustomSpeciesRecords();
  const maxId = records.reduce((max, record) => Math.max(max, record.id), USER_CUSTOM_SPECIES_START - 1);
  return Math.max(maxId + 1, USER_CUSTOM_SPECIES_START);
}

export function getCustomSpeciesSpriteScale(speciesId: number): number | null {
  return customSpeciesSpriteScale[speciesId] ?? null;
}

export async function createIconDataUrl(imageDataUrl: string): Promise<string> {
  const image = await loadImage(imageDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = DEFAULT_ICON_SIZE;
  canvas.height = DEFAULT_ICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return imageDataUrl;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const offsetX = Math.round((canvas.width - width) / 2);
  const offsetY = Math.round((canvas.height - height) / 2);
  ctx.drawImage(image, offsetX, offsetY, width, height);
  return canvas.toDataURL("image/png");
}

async function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = error => reject(error);
    image.src = dataUrl;
  });
}

function buildSingleFrameAtlas(frameName: string, width: number, height: number) {
  return {
    frames: {
      [frameName]: {
        frame: { x: 0, y: 0, w: width, h: height },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: width, h: height },
        sourceSize: { w: width, h: height },
      },
    },
    meta: {
      app: "user-custom",
      version: "1.0",
      image: "",
      format: "RGBA8888",
      size: { w: width, h: height },
      scale: "1",
    },
  };
}

function createCanvasFromImage(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.drawImage(image, 0, 0);
  }
  return canvas;
}

function createMirroredCanvas(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0);
  }
  return canvas;
}

function ensureAnim(scene: Phaser.Scene, key: string, frameName: string) {
  if (scene.anims.exists(key)) {
    return;
  }
  scene.anims.create({
    key,
    frames: [{ key, frame: frameName }],
    frameRate: 1,
    repeat: -1,
  });
}

function registerTexturesForRecord(scene: Phaser.Scene, record: UserCustomSpeciesRecord): void {
  const frameName = "0001";
  const spriteKey = `pkmn__${record.id}`;
  const backSpriteKey = `pkmn__back__${record.id}`;
  const shinySpriteKey = `pkmn__shiny__${record.id}`;
  const backShinySpriteKey = `pkmn__back__shiny__${record.id}`;
  const iconKey = `pokemon_icons_user_${record.id}`;

  loadImage(record.imageDataUrl)
    .then(image => {
      const maxDimension = Math.max(image.width, image.height);
      if (maxDimension > 0) {
        const suggestedScale = Math.max(0.1, Math.min(1, AUTO_SCALE_TARGET / maxDimension));
        const appliedScale = Math.min(record.spriteScale || 1, suggestedScale);
        customSpeciesSpriteScale[record.id] = appliedScale;
        if (record.spriteScale !== appliedScale) {
          record.spriteScale = appliedScale;
          saveUserCustomSpeciesRecord(record);
        }
      }
      const canvas = createCanvasFromImage(image);
      const atlas = buildSingleFrameAtlas(frameName, canvas.width, canvas.height);
      scene.textures.addAtlas(spriteKey, canvas, atlas);
      scene.textures.addAtlas(shinySpriteKey, canvas, atlas);

      const backCanvas = createMirroredCanvas(image);
      const backAtlas = buildSingleFrameAtlas(frameName, backCanvas.width, backCanvas.height);
      scene.textures.addAtlas(backSpriteKey, backCanvas, backAtlas);
      scene.textures.addAtlas(backShinySpriteKey, backCanvas, backAtlas);

      ensureAnim(scene, spriteKey, frameName);
      ensureAnim(scene, shinySpriteKey, frameName);
      ensureAnim(scene, backSpriteKey, frameName);
      ensureAnim(scene, backShinySpriteKey, frameName);
    })
    .catch(error => {
      console.error("Failed to load custom species image", error);
    });

  loadImage(record.iconDataUrl)
    .then(image => {
      const canvas = createCanvasFromImage(image);
      const atlas = buildSingleFrameAtlas(record.id.toString(), canvas.width, canvas.height);
      scene.textures.addAtlas(iconKey, canvas, atlas);
    })
    .catch(error => {
      console.error("Failed to load custom species icon", error);
    });
}
