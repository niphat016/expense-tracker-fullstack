# Spendly World — 3D Asset Credits, Licenses & Conversion Guide

All 3D models referenced in **Spendly World**, **Fishing (220 Species)**, and **Aquarium Hall (พิพิธภัณฑ์ตู้ปลา)** point **exclusively** to verified `.glb` files present on disk under `expense-tracker-web/public/assets/world/models/`. No paid assets, no subscription assets, and no unverified/missing `.glb` paths are used.

---

## 1. Active Fish & Aquatic Models on Disk (Verified `.glb` Paths)

| File Path (under `public/assets/world/models/`) | Description | Creator / Source | Official URL | License & Verification Note |
| :--- | :--- | :--- | :--- | :--- |
| `animals/fish-a.glb` | Low-poly tropical fish A (`Swim` clip) | Quaternius / OpenGameArt | https://quaternius.com/faq.html | CC0 1.0 (verify original pack page before public release) |
| `animals/fish-b.glb` | Low-poly tropical fish B (`Swim.001` clip) | Quaternius / OpenGameArt | https://quaternius.com/faq.html | CC0 1.0 (verify original pack page before public release) |
| `animals/crab.glb` | Low-poly crab (`Idle`/`Walk` clips) | Quaternius (Cute Animated Pack) | https://quaternius.com/ | CC0 1.0 |
| `animals/dolphin.glb` | Low-poly dolphin (`Swim` clip) | Quaternius / OpenGameArt | https://quaternius.com/ | CC0 1.0 |
| `sea/pike.glb` | Low-poly pike / elongated fish (`Swiming-Slow`) | OpenGameArt CC0 Aquatic Pack | https://opengameart.org/ | README states CC0 — verify individual OpenGameArt item page before commercial release |
| `sea/rudd.glb` | Low-poly rudd / carp-style fish (`swim`) | OpenGameArt CC0 Aquatic Pack | https://opengameart.org/ | README states CC0 — verify individual OpenGameArt item page before commercial release |
| `sea/shark.glb` | Low-poly shark | OpenGameArt CC0 Aquatic Pack | https://opengameart.org/ | README states CC0 — verify individual OpenGameArt item page before commercial release |
| `sea/whale.glb` | Low-poly whale (`swim`) | OpenGameArt CC0 Aquatic Pack | https://opengameart.org/ | README states CC0 — verify individual OpenGameArt item page before commercial release |

---

## 2. Aquarium Hall — Tank & Gallery Decorations on Disk (Verified CC0 `.glb`)

| File Path (under `public/assets/world/models/`) | Description | Creator / Source | Official URL | License |
| :--- | :--- | :--- | :--- | :--- |
| `nature-quaternius/rock-a.glb`, `rock-b.glb`, `rock-c.glb` | Underwater reef rocks | Quaternius (Ultimate Stylized Nature) | https://quaternius.com/packs/ultimatestylizednature.html | CC0 1.0 |
| `nature-quaternius/bush.glb`, `grass-small.glb` | Aquatic plants / seagrass | Quaternius (Ultimate Stylized Nature) | https://quaternius.com/packs/ultimatestylizednature.html | CC0 1.0 |
| `kenney-pirate/chest.glb`, `barrel.glb` | Sunken treasure chest & barrel (`kenney-pirate/License.txt`) | Kenney (Pirate Kit) | https://kenney.nl/assets/pirate-kit | CC0 1.0 |
| `kenney-fantasy/fountain-round.glb`, `lantern.glb`, `banner-green.glb` | Fountain, lanterns, banners (`kenney-fantasy/License.txt`) | Kenney (Fantasy Town Kit 2.0) | https://kenney.nl/assets/fantasy-town-kit | CC0 1.0 |

---

## 3. Alias Mapping (`QCF-01` .. `QCF-52`) & Pending External Free Packs

- In `fish-catalog-additions-155.json`, `QCF-01` through `QCF-52` are **internal family aliases** (not original Quaternius filenames).
- **Why external Quaternius FBX/OBJ/Blend packs were not converted automatically:**
  - `Blender` is **not installed** on this machine (and per project rules, no new software was installed automatically).
  - Therefore, `QCF_ALIAS_TO_REAL_GLB` in `src/app/features/world/fishing/fish-catalog-additions.ts` maps every `QCF-01..QCF-52` alias strictly to the **8 verified CC0 `.glb` base models already on disk** (listed in Section 1), differentiating all 220 species visually via `tintHex`, `modelScale`, and Event Variant emissive/aura effects.
  - Zero broken or non-existent `.glb` URLs exist in the codebase.

### Official Free CC0 Packs Ready to Download & Convert Later

| Pack Name | Creator | Official URL | License | Formats | Notes / Conversion Steps |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Animated Cute Fish Pack** (52 models) | Quaternius | https://quaternius.com/packs/cutefish.html | CC0 1.0 (verify included license file) | FBX, OBJ, Blend (no GLB) | 1. Download from official URL.<br>2. Inspect included license file.<br>3. Open selected `.fbx`/`.blend` in Blender -> Export as `.glb` (embedded textures + animations) into `public/assets/world/models/quaternius-fish/`.<br>4. Update `QCF_ALIAS_TO_REAL_GLB` in `fish-catalog-additions.ts` to exact exported filenames. |
| **Animated Fish Pack** (7 models) | Quaternius | https://quaternius.com/packs/animatedfish.html | CC0 1.0 (verify included license file) | FBX, OBJ, Blend (no GLB) | Optional extra fish shapes/animations; convert selected files to `.glb` with Blender. |
| **Furniture Kit** (140 models) | Kenney | https://kenney.nl/assets/furniture-kit | CC0 1.0 (`License.txt` included) | GLB, FBX, OBJ | For optional extra Aquarium Hall gallery furniture; copy selected `.glb` files into `public/assets/world/models/kenney-furniture/`. |
| **License Verification Pages** | Kenney / Quaternius | https://kenney.nl/support • https://quaternius.com/faq.html | CC0 1.0 | — | Official license FAQs. |
