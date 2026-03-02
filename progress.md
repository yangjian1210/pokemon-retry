Original prompt: JSON数据在/Users/yj/Downloads/pokerogue/bili_pokedex_pro/data，图片数据在/Users/yj/Downloads/pokerogue/bili_pokedex_pro/images，我们可以先做一个精灵来试一下

- Identified bili_pokedex_pro/data JSONs contain only wiki metadata (no stats/skills). Need real stats JSON to map.
- Reverted Bulbasaur assets; now adding a new custom species instead of replacing existing Pokémon.
- Removed custom species ICE_CRYSTAL_KIRIN (id 8902) per user request; restore Bulbasaur usage only.
- Added battle sprite atlas: assets/images/pokemon/8902.png + 8902.json (single frame 0001.png).
- Added custom icon atlas: assets/images/pokemon_icons_custom.{png,json}, and load in loading-scene + override getIconAtlasKey for this species.
- Guarded pokedex biome filter against missing catchableSpecies entry.
- Playwright run against http://localhost:8010/?unlockAll=1 produced black screenshot (likely headless/WebGL), errors only show 404/connection refused.
- Added custom species ARTEMIS (id 8903) with battle sprite atlas from 阿尔忒弥斯.png and custom icon in pokemon_icons_custom; set placeholder stats/moves/egg data and locales.
- Added custom battle VFX for custom species (>= ARTEMIS): rings + beam + particle emitters in battle only; initialized in fieldSetup and destroyed on leave/destroy.
- Added texture existence guard + try/catch and attached particle manager to field to avoid emitter-removed error.
- Added extra shiny sparkle overlay (shiny_2) for custom species in battle only, with ADD blend + rotating tween.
- Reworked custom battle VFX to a softer “元素流体” look (gentler rings, slower particles, lower alpha).

TODOs:
- Verify the new species appears in starter select/pokedex UI in a headed browser; confirm icon and battle sprite display.
- If data JSON with stats/moves becomes available, replace placeholder stats/moves in pokemon-species + level-moves/egg-moves.

- Added user custom species builder + admin builder menu entries (MenuUiHandler) and localization strings.
- Implemented localStorage-backed user custom species registry and runtime texture/atlas registration.
- Added runtime species registration (tiers/roles -> base stats, starter costs, passive ability, level moves) and game data defaults for custom species.
- Registered user custom species on init and load textures in BattleScene.create.
- Added icon atlas override for user custom species ids >= 9500.

TODOs:
- Validate custom builder flow in browser (upload image, create species, check starter select + battle).
- Consider scaling/size controls for custom sprites to avoid oversized art.
- Refine move name resolution for non-English locales if needed.
- Added sprite scale input to custom builder and applied sprite scale to runtime custom species via CustomPokemonData.
- Changed custom builder to reload page after creation to ensure starter list refreshes and new species appears.
- Playwright test blocked: chromium headless shell missing despite install attempts.

Updates:
- Guarded PokemonSpecies.getCryKey against missing species entries; returns safe key if not found.
- Custom species loadAssets now skips disk atlas/audio loading and only ensures anim if runtime texture exists (avoids 404s).
- Ensure gameData dex/starter entries are created immediately when registering custom species (prevents candy/value/friendship errors).
- Custom builder now suggests sprite scale based on image size (target ~96px max dimension, prompt default).
- Starter select applies custom sprite scale for user species (not just ARTEMIS).
- Ensure custom species textures are registered on demand (icons + sprites) if missing.
- StarterContainer retries custom icon texture after async load.
- Auto-scale legacy custom sprites when image is large and spriteScale was default.
- Added gamepad-friendly chroma selection: LT/RT arms a short chroma window; LEFT/RIGHT cycles variants while palette visible in starter select.
- Synced starter-select handler into pokerogue_8010 and restarted container.
- Playwright test not rerun here (previously blocked by missing chromium); manual verification needed.
- Added downscale for custom species images before storing in localStorage (max 512px) to avoid quota failures.
- saveUserCustomSpeciesRecord now returns boolean; builder shows save-failed message if localStorage quota is exceeded.
- Synced custom builder/storage changes and locale strings into pokerogue_8010; container restarted.
- Lowered custom sprite auto-scale target to 72px and allowed scales down to 0.1; enforce min(record.spriteScale, suggestedScale).
- Updated builder suggested scale to 72/maxDimension and clamp min to 0.1.
- Synced scale changes to pokerogue_8010 and restarted container.
- Clamp custom species sprite scale in Pokemon constructor/getSpriteScale to never exceed suggested custom scale (fix oversized battle sprites even if saved scale is large).
- Synced pokemon.ts to pokerogue_8010 and restarted container.
- Disabled battle shadow for custom species (ids >= 9500) in pokemon sprite init.
- Synced pokemon.ts and restarted container.
- Disabled battle animation shadow for custom species in battle-anims clone sprites.
- Disabled shadow for commander animation sprites for custom species.
- Synced battle-anims.ts and pokemon-anim-phase.ts; restarted container.
- Implemented bond mechanic for custom species: kill -> +1 stack (max 3), each stack +10% damage; taking damage resets stacks.
- Added battle messages for bond stack up/reset (zh/en).
- Synced changes into pokerogue_8010 and restarted container.
