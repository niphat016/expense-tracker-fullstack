import type { FishSpeciesConfig } from './fishing.config';

/**
 * QCF-01..QCF-52 internal alias table mapped strictly to verified CC0 GLB files
 * present on disk under public/assets/world/models/ (Blender is not installed locally,
 * so no unverified or missing .glb paths are ever referenced).
 */
export const QCF_ALIAS_TO_REAL_GLB: Record<string, string> = {
  "QCF-01": "/assets/world/models/animals/fish-a.glb",
  "QCF-02": "/assets/world/models/animals/fish-b.glb",
  "QCF-03": "/assets/world/models/sea/rudd.glb",
  "QCF-04": "/assets/world/models/animals/fish-b.glb",
  "QCF-05": "/assets/world/models/sea/pike.glb",
  "QCF-06": "/assets/world/models/sea/rudd.glb",
  "QCF-07": "/assets/world/models/animals/fish-a.glb",
  "QCF-08": "/assets/world/models/animals/fish-b.glb",
  "QCF-09": "/assets/world/models/animals/crab.glb",
  "QCF-10": "/assets/world/models/sea/pike.glb",
  "QCF-11": "/assets/world/models/sea/whale.glb",
  "QCF-12": "/assets/world/models/sea/rudd.glb",
  "QCF-13": "/assets/world/models/sea/shark.glb",
  "QCF-14": "/assets/world/models/animals/fish-b.glb",
  "QCF-15": "/assets/world/models/sea/pike.glb",
  "QCF-16": "/assets/world/models/animals/fish-b.glb",
  "QCF-17": "/assets/world/models/animals/fish-a.glb",
  "QCF-18": "/assets/world/models/animals/crab.glb",
  "QCF-19": "/assets/world/models/animals/fish-a.glb",
  "QCF-20": "/assets/world/models/sea/pike.glb",
  "QCF-21": "/assets/world/models/sea/rudd.glb",
  "QCF-22": "/assets/world/models/sea/whale.glb",
  "QCF-23": "/assets/world/models/animals/fish-a.glb",
  "QCF-24": "/assets/world/models/sea/rudd.glb",
  "QCF-25": "/assets/world/models/sea/pike.glb",
  "QCF-26": "/assets/world/models/sea/shark.glb",
  "QCF-27": "/assets/world/models/animals/crab.glb",
  "QCF-28": "/assets/world/models/animals/fish-b.glb",
  "QCF-29": "/assets/world/models/animals/fish-a.glb",
  "QCF-30": "/assets/world/models/sea/pike.glb",
  "QCF-31": "/assets/world/models/animals/fish-a.glb",
  "QCF-32": "/assets/world/models/animals/fish-b.glb",
  "QCF-33": "/assets/world/models/sea/whale.glb",
  "QCF-34": "/assets/world/models/animals/fish-b.glb",
  "QCF-35": "/assets/world/models/sea/pike.glb",
  "QCF-36": "/assets/world/models/animals/crab.glb",
  "QCF-37": "/assets/world/models/animals/fish-a.glb",
  "QCF-38": "/assets/world/models/animals/fish-b.glb",
  "QCF-39": "/assets/world/models/sea/shark.glb",
  "QCF-40": "/assets/world/models/sea/pike.glb",
  "QCF-41": "/assets/world/models/animals/fish-a.glb",
  "QCF-42": "/assets/world/models/sea/rudd.glb",
  "QCF-43": "/assets/world/models/animals/fish-a.glb",
  "QCF-44": "/assets/world/models/sea/whale.glb",
  "QCF-45": "/assets/world/models/animals/crab.glb",
  "QCF-46": "/assets/world/models/animals/fish-b.glb",
  "QCF-47": "/assets/world/models/animals/fish-a.glb",
  "QCF-48": "/assets/world/models/sea/rudd.glb",
  "QCF-49": "/assets/world/models/animals/fish-a.glb",
  "QCF-50": "/assets/world/models/sea/pike.glb",
  "QCF-51": "/assets/world/models/sea/rudd.glb",
  "QCF-52": "/assets/world/models/sea/shark.glb"
};

/**
 * 155 expansion fish species imported from fish-catalog-additions-155.json.
 * Combined with the 65 existing base species in fishing.config.ts => 220 total species.
 */
export const FISH_CATALOG_ADDITIONS_155: FishSpeciesConfig[] = [
  {
    "id": "fish-exp-001",
    "nameTh": "ปลาซิวแก้วระยับ",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 9,
    "maxSizeCm": 22,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-01",
    "tintHex": "#38BDF8",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-002",
    "nameTh": "ปลากรายบัวทอง",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 23,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-08",
    "tintHex": "#34D399",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-003",
    "nameTh": "ปลานิลลายเกล็ดคราม",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 24,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-15",
    "tintHex": "#FBBF24",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-004",
    "nameTh": "ปลาไนใบโพธิ์",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-22",
    "tintHex": "#FB7185",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-005",
    "nameTh": "ปลาสลิดหาง���ัด",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 27,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-29",
    "tintHex": "#A78BFA",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-006",
    "nameTh": "ปลาตะเพียนแสงเงิน",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 20,
    "maxSizeCm": 41,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-36",
    "tintHex": "#2DD4BF",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-007",
    "nameTh": "ปลาหางนกยูงมุกน้ำ",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 21,
    "maxSizeCm": 44,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-43",
    "tintHex": "#F97316",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-008",
    "nameTh": "ปลากระดี่แก้มชมพู",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 22,
    "maxSizeCm": 47,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-50",
    "tintHex": "#60A5FA",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-009",
    "nameTh": "ปลาหมอจุดดาว",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 50,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-05",
    "tintHex": "#4ADE80",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-010",
    "nameTh": "ปลาบู่ดอกบัว",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 84,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-12",
    "tintHex": "#F472B6",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-011",
    "nameTh": "ปลาสร้อยเกล็ดมรกต",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 32,
    "maxSizeCm": 67,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-19",
    "tintHex": "#FACC15",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-012",
    "nameTh": "ปลากระโห้เงาจันทร์",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 35,
    "maxSizeCm": 71,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-26",
    "tintHex": "#818CF8",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-013",
    "nameTh": "ปลาหมอครีบแก้ว",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 69,
    "maxSizeCm": 143,
    "basePrice": 168,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-33",
    "tintHex": "#22D3EE",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-014",
    "nameTh": "ปลาจิ้งจั้งหางเพลิง",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "epic",
    "minSizeCm": 73,
    "maxSizeCm": 151,
    "basePrice": 168,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-40",
    "tintHex": "#E879F9",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-015",
    "nameTh": "ปลาคาร์ปลายเมฆ",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "legendary",
    "minSizeCm": 125,
    "maxSizeCm": 274,
    "basePrice": 480,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-47",
    "tintHex": "#CBD5E1",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-016",
    "nameTh": "ปลาแรดครีบแดง",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 9,
    "maxSizeCm": 22,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-02",
    "tintHex": "#F59E0B",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-017",
    "nameTh": "ปลาเพลินตาใบบัว",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 23,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-09",
    "tintHex": "#10B981",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-018",
    "nameTh": "ปลานวลจันทร์",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 24,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-16",
    "tintHex": "#EC4899",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-019",
    "nameTh": "ปลาตะเพียนเสือแถบทอง",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-23",
    "tintHex": "#0EA5E9",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-020",
    "nameTh": "ปลาสลิดหินคริสตัล",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 27,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-30",
    "tintHex": "#C084FC",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลสาบคริสตัล ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลสาบคริสตัล"
  },
  {
    "id": "fish-exp-021",
    "nameTh": "ปลากระสูบหางธง",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 20,
    "maxSizeCm": 41,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-37",
    "tintHex": "#38BDF8",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-022",
    "nameTh": "ปลาแขยงลายเสือ",
    "spots": [
      "river"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 21,
    "maxSizeCm": 44,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-44",
    "tintHex": "#34D399",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-023",
    "nameTh": "ปลากดเกล็ดทองแดง",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 22,
    "maxSizeCm": 47,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-51",
    "tintHex": "#FBBF24",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-024",
    "nameTh": "ปลาอีดลายหิน",
    "spots": [
      "river"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 50,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-06",
    "tintHex": "#FB7185",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-025",
    "nameTh": "ปลาหมอตะกรับริ้วเงิน",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 84,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-13",
    "tintHex": "#A78BFA",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-026",
    "nameTh": "ปลาสร้อยดอกพิกุล",
    "spots": [
      "river"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 32,
    "maxSizeCm": 67,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-20",
    "tintHex": "#2DD4BF",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-027",
    "nameTh": "ปลาแค้ลำธาร",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 35,
    "maxSizeCm": 71,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-27",
    "tintHex": "#F97316",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-028",
    "nameTh": "ปลาแป้นน้ำวน",
    "spots": [
      "river"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "epic",
    "minSizeCm": 69,
    "maxSizeCm": 143,
    "basePrice": 168,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-34",
    "tintHex": "#60A5FA",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-029",
    "nameTh": "ปลากระทิงลายเมฆ",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 73,
    "maxSizeCm": 151,
    "basePrice": 168,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-41",
    "tintHex": "#4ADE80",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-030",
    "nameTh": "ปลาไหลหินหยก",
    "spots": [
      "river"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 125,
    "maxSizeCm": 274,
    "basePrice": 480,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-48",
    "tintHex": "#F472B6",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-031",
    "nameTh": "ปลาตะเพียนหางแดง",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 9,
    "maxSizeCm": 22,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-03",
    "tintHex": "#FACC15",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-032",
    "nameTh": "ปลาค้าวหนวดยาว",
    "spots": [
      "river"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 23,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-10",
    "tintHex": "#818CF8",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-033",
    "nameTh": "ปลากระทุงเหวคุ้งน้ำ",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 24,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-17",
    "tintHex": "#22D3EE",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-034",
    "nameTh": "ปลากระดี่ครีบมรกต",
    "spots": [
      "river"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-24",
    "tintHex": "#E879F9",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-035",
    "nameTh": "ปลาบู่ทรายทอง",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 27,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-31",
    "tintHex": "#CBD5E1",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-036",
    "nameTh": "ปลาสลาดริ้วคราม",
    "spots": [
      "river"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 20,
    "maxSizeCm": 41,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-38",
    "tintHex": "#F59E0B",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-037",
    "nameTh": "ปลาเนื้ออ่อนแสงเงิน",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 21,
    "maxSizeCm": 44,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#10B981",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-038",
    "nameTh": "ปลากดคังหินผา",
    "spots": [
      "river"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 22,
    "maxSizeCm": 47,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-52",
    "tintHex": "#EC4899",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-039",
    "nameTh": "ปลากระสูบฟ้าผ่า",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 50,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-07",
    "tintHex": "#0EA5E9",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-040",
    "nameTh": "ปลาเสือหางเพชร",
    "spots": [
      "river"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 84,
    "basePrice": 74,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-14",
    "tintHex": "#C084FC",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ คุ้งน้ำสะพานมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ คุ้งน้ำสะพานมรกต"
  },
  {
    "id": "fish-exp-041",
    "nameTh": "ปลาเทราต์เกล็ดหยก",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 37,
    "maxSizeCm": 77,
    "basePrice": 85,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-21",
    "tintHex": "#38BDF8",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-042",
    "nameTh": "ปลาชาร์ครีบหิมะ",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 40,
    "maxSizeCm": 82,
    "basePrice": 85,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-28",
    "tintHex": "#34D399",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-043",
    "nameTh": "ปลาซิวธารน้ำแข็ง",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 80,
    "maxSizeCm": 164,
    "basePrice": 193,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-35",
    "tintHex": "#FBBF24",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-044",
    "nameTh": "ปลากระทิงน้ำตก",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 84,
    "maxSizeCm": 174,
    "basePrice": 193,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-42",
    "tintHex": "#FB7185",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-045",
    "nameTh": "ปลาค้อหินฟ้า",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "legendary",
    "minSizeCm": 144,
    "maxSizeCm": 315,
    "basePrice": 552,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-49",
    "tintHex": "#A78BFA",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-046",
    "nameTh": "ปลาสร้อยละอองน้ำ",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 25,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-04",
    "tintHex": "#2DD4BF",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-047",
    "nameTh": "ปลาตะเพียนธารเงิน",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-11",
    "tintHex": "#F97316",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-048",
    "nameTh": "ปลาไหลแก้วน้ำตก",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 28,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-18",
    "tintHex": "#60A5FA",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-049",
    "nameTh": "ปลากดหินคราม",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 30,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-25",
    "tintHex": "#4ADE80",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-050",
    "nameTh": "ปลาพลวงครีบเพลิง",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 13,
    "maxSizeCm": 31,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-32",
    "tintHex": "#F472B6",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-051",
    "nameTh": "ปลากระสูบฟองเมฆ",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 23,
    "maxSizeCm": 48,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-39",
    "tintHex": "#FACC15",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-052",
    "nameTh": "ปลาแปบหางริบบิ้น",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 51,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-46",
    "tintHex": "#818CF8",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-053",
    "nameTh": "ปลาหมูน้ำตกจุดทอง",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "uncommon",
    "minSizeCm": 26,
    "maxSizeCm": 54,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-01",
    "tintHex": "#22D3EE",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-054",
    "nameTh": "ปลาครีบธารประกาย",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 27,
    "maxSizeCm": 57,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-08",
    "tintHex": "#E879F9",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-055",
    "nameTh": "ปลาซิวหิมะระยับ",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 47,
    "maxSizeCm": 97,
    "basePrice": 85,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-15",
    "tintHex": "#CBD5E1",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-056",
    "nameTh": "ปลาชะโดธารฟ้า",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 37,
    "maxSizeCm": 77,
    "basePrice": 85,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-22",
    "tintHex": "#F59E0B",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-057",
    "nameTh": "ปลากระดี่ม่านหมอก",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 40,
    "maxSizeCm": 82,
    "basePrice": 85,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-29",
    "tintHex": "#10B981",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-058",
    "nameTh": "ปลาจาดเกล็ดแก้ว",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 80,
    "maxSizeCm": 164,
    "basePrice": 193,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-36",
    "tintHex": "#EC4899",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ น้ำตกยอดเขา ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ น้ำตกยอดเขา"
  },
  {
    "id": "fish-exp-059",
    "nameTh": "ปลากระบอกหางทอง",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 73,
    "maxSizeCm": 151,
    "basePrice": 168,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-43",
    "tintHex": "#0EA5E9",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-060",
    "nameTh": "ปลาสีกุนลายฟ้า",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 125,
    "maxSizeCm": 274,
    "basePrice": 480,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-50",
    "tintHex": "#C084FC",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-061",
    "nameTh": "ปลาหางแข็งอ่าวเงิน",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 9,
    "maxSizeCm": 22,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-05",
    "tintHex": "#38BDF8",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-062",
    "nameTh": "ปลาจวดหนวดแดง",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 23,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-12",
    "tintHex": "#34D399",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-063",
    "nameTh": "ปลากะพงลายประภาคาร",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 24,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-19",
    "tintHex": "#FBBF24",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-064",
    "nameTh": "ปลาตะกรับเปลือกหอย",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-26",
    "tintHex": "#FB7185",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-065",
    "nameTh": "ปลากระเบนทรายมุก",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 27,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-33",
    "tintHex": "#A78BFA",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-066",
    "nameTh": "ปลาข้างเหลืองอำพัน",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 20,
    "maxSizeCm": 41,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-40",
    "tintHex": "#2DD4BF",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-067",
    "nameTh": "ปลากุเราเงาเงิน",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 21,
    "maxSizeCm": 44,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-47",
    "tintHex": "#F97316",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-068",
    "nameTh": "ปลาสละหางแฉก",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 22,
    "maxSizeCm": 47,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-02",
    "tintHex": "#60A5FA",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-069",
    "nameTh": "ปลากะรังลายหยก",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 50,
    "basePrice": 32,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-09",
    "tintHex": "#4ADE80",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-070",
    "nameTh": "ปลาหางเหลืองท่าเรือ",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 84,
    "basePrice": 74,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-16",
    "tintHex": "#F472B6",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-071",
    "nameTh": "ปลาสีกุนพ���ะอาทิตย์",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 32,
    "maxSizeCm": 67,
    "basePrice": 74,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-23",
    "tintHex": "#FACC15",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-072",
    "nameTh": "ปลากระบอกปากแก้ว",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 35,
    "maxSizeCm": 71,
    "basePrice": 74,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-30",
    "tintHex": "#818CF8",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-073",
    "nameTh": "ปลาหมึกกระดองลายคลื่น",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 69,
    "maxSizeCm": 143,
    "basePrice": 168,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-37",
    "tintHex": "#22D3EE",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-074",
    "nameTh": "ปูเสฉวนเปลือกแก้ว",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 73,
    "maxSizeCm": 151,
    "basePrice": 168,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-44",
    "tintHex": "#E879F9",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-075",
    "nameTh": "ปลาจิ้มฟันจระเข้สาหร่าย",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "legendary",
    "minSizeCm": 125,
    "maxSizeCm": 274,
    "basePrice": 480,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-51",
    "tintHex": "#CBD5E1",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-076",
    "nameTh": "ปลาผีเสื้อท่าเรือ",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 9,
    "maxSizeCm": 22,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-06",
    "tintHex": "#F59E0B",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-077",
    "nameTh": "ปลากะพงสามสี",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 23,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-13",
    "tintHex": "#10B981",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ท่าเรือผจญภัย ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ท่าเรือผจญภัย"
  },
  {
    "id": "fish-exp-078",
    "nameTh": "ปลาอินทรีคลื่นเงิน",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 24,
    "basePrice": 12,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-20",
    "tintHex": "#EC4899",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ ท่าเร���อผจญภัย ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ท่าเร���อผจญภัย"
  },
  {
    "id": "fish-exp-079",
    "nameTh": "ปลาไหลริบบิ้นน้ำลึก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 14,
    "maxSizeCm": 33,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-27",
    "tintHex": "#0EA5E9",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-080",
    "nameTh": "ปลากบทะเลแสงเขียว",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 15,
    "maxSizeCm": 35,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-34",
    "tintHex": "#C084FC",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-081",
    "nameTh": "ปลาหมึกแก้วห้วงลึก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 25,
    "maxSizeCm": 53,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-41",
    "tintHex": "#38BDF8",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-082",
    "nameTh": "ปลากระเบนปีศาจคราม",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 27,
    "maxSizeCm": 57,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-48",
    "tintHex": "#34D399",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-083",
    "nameTh": "ปลาฉลามครีบเงิน",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "uncommon",
    "minSizeCm": 29,
    "maxSizeCm": 60,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-03",
    "tintHex": "#FBBF24",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-084",
    "nameTh": "ปลาเฮกเกล็ดดำ",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 30,
    "maxSizeCm": 64,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-10",
    "tintHex": "#FB7185",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-085",
    "nameTh": "ปลาแสงไฟหุบเหว",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 53,
    "maxSizeCm": 108,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-17",
    "tintHex": "#A78BFA",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-086",
    "nameTh": "ปลาหางหนูทะเลลึก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 85,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-24",
    "tintHex": "#2DD4BF",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-087",
    "nameTh": "ปลาคิเมร่าเกล็ดหยก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 44,
    "maxSizeCm": 91,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-31",
    "tintHex": "#F97316",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-088",
    "nameTh": "ปูแมงมุมสมุทร",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 89,
    "maxSizeCm": 183,
    "basePrice": 215,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-38",
    "tintHex": "#60A5FA",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-089",
    "nameTh": "ปลากะรังปากกว้างน้ำลึก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "epic",
    "minSizeCm": 94,
    "maxSizeCm": 194,
    "basePrice": 215,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#4ADE80",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-090",
    "nameTh": "หมึกสายหนวดยาว",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "legendary",
    "minSizeCm": 161,
    "maxSizeCm": 350,
    "basePrice": 614,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-52",
    "tintHex": "#F472B6",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-091",
    "nameTh": "��ลากระโทงเงาดำ",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 28,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-07",
    "tintHex": "#FACC15",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-092",
    "nameTh": "ปลาไหลมอเรย์หินแดง",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 29,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-14",
    "tintHex": "#818CF8",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-093",
    "nameTh": "ปลาหมึกแวมไพร์คราม",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 13,
    "maxSizeCm": 31,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-21",
    "tintHex": "#22D3EE",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-094",
    "nameTh": "ปลาฉลามกอบลิน",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 14,
    "maxSizeCm": 33,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-28",
    "tintHex": "#E879F9",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-095",
    "nameTh": "ปลาฟันเขี้ยวประกาย",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 15,
    "maxSizeCm": 35,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-35",
    "tintHex": "#CBD5E1",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงรุ่งเ���้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเ���้า ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-096",
    "nameTh": "กุ้งมังกรน้ำลึก",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 25,
    "maxSizeCm": 53,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-42",
    "tintHex": "#F59E0B",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ ทะเลลึกปลายแหลม ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ ทะเลลึกปลายแหลม"
  },
  {
    "id": "fish-exp-097",
    "nameTh": "ปลาผีเสื้อปะการังทอง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 51,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-49",
    "tintHex": "#10B981",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-098",
    "nameTh": "ปลานกแก้วหางรุ้ง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 26,
    "maxSizeCm": 54,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-04",
    "tintHex": "#EC4899",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-099",
    "nameTh": "ปลาสินสมุทรลายฟ้า",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 27,
    "maxSizeCm": 57,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-11",
    "tintHex": "#0EA5E9",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-100",
    "nameTh": "ปลาการ์ตูนครีบมุก",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 47,
    "maxSizeCm": 97,
    "basePrice": 85,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-18",
    "tintHex": "#C084FC",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-101",
    "nameTh": "ปลากะรังดอกไม้",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 37,
    "maxSizeCm": 77,
    "basePrice": 85,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-25",
    "tintHex": "#38BDF8",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-102",
    "nameTh": "ปลากล่องลายหยก",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 40,
    "maxSizeCm": 82,
    "basePrice": 85,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-32",
    "tintHex": "#34D399",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-103",
    "nameTh": "ปลาปักเป้าหนามแก้ว",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 80,
    "maxSizeCm": 164,
    "basePrice": 193,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-39",
    "tintHex": "#FBBF24",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-104",
    "nameTh": "ปลาวัวครีบคราม",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 84,
    "maxSizeCm": 174,
    "basePrice": 193,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-46",
    "tintHex": "#FB7185",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-105",
    "nameTh": "ปลาสลิดหินปะการัง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "legendary",
    "minSizeCm": 144,
    "maxSizeCm": 315,
    "basePrice": 552,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-01",
    "tintHex": "#A78BFA",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-106",
    "nameTh": "ปลาสากแนวปะการัง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 10,
    "maxSizeCm": 25,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-08",
    "tintHex": "#2DD4BF",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-107",
    "nameTh": "ปลากระเบนจุดมรกต",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 11,
    "maxSizeCm": 26,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-15",
    "tintHex": "#F97316",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-108",
    "nameTh": "ม้าน้ำพัดหาง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 28,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-22",
    "tintHex": "#60A5FA",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-109",
    "nameTh": "ปลากะรังดาวห้าแฉก",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 30,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-29",
    "tintHex": "#4ADE80",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-110",
    "nameTh": "ปลาจิ้มฟันจระเข้ปะการัง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 13,
    "maxSizeCm": 31,
    "basePrice": 14,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-36",
    "tintHex": "#F472B6",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-111",
    "nameTh": "ปูม้าก้ามทับทิม",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 23,
    "maxSizeCm": 48,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-43",
    "tintHex": "#FACC15",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-112",
    "nameTh": "ปลากระดี่ทะเลสีชาด",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 24,
    "maxSizeCm": 51,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-50",
    "tintHex": "#818CF8",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-113",
    "nameTh": "ปลาผีเสื้อหน้ากากทอง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 26,
    "maxSizeCm": 54,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-05",
    "tintHex": "#22D3EE",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-114",
    "nameTh": "ปลาสิงโตครีบพัด",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "uncommon",
    "minSizeCm": 27,
    "maxSizeCm": 57,
    "basePrice": 37,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-12",
    "tintHex": "#E879F9",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ แนวปะการังมรกต ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ แนวปะการังมรกต",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-115",
    "nameTh": "ปลาไหลปากแตรอเวจี",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 53,
    "maxSizeCm": 108,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-19",
    "tintHex": "#CBD5E1",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-116",
    "nameTh": "ปลากบทะเลตาเพชร",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 85,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-26",
    "tintHex": "#F59E0B",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-117",
    "nameTh": "ปลาแสงชีพจรหุบเหว",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "rare",
    "minSizeCm": 44,
    "maxSizeCm": 91,
    "basePrice": 95,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-33",
    "tintHex": "#10B981",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-118",
    "nameTh": "ปลามังกรเขี้ยวคราม",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "epic",
    "minSizeCm": 89,
    "maxSizeCm": 183,
    "basePrice": 215,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-40",
    "tintHex": "#EC4899",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-119",
    "nameTh": "ปลาหมึกม่านราตรี",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 94,
    "maxSizeCm": 194,
    "basePrice": 215,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-47",
    "tintHex": "#0EA5E9",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-120",
    "nameTh": "กุ้งแก้วหุบเหว",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "legendary",
    "minSizeCm": 161,
    "maxSizeCm": 350,
    "basePrice": 614,
    "allowedBaits": [
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-02",
    "tintHex": "#C084FC",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-121",
    "nameTh": "ปูหิมะดำสมุทร",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 28,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-09",
    "tintHex": "#38BDF8",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-122",
    "nameTh": "ปลาไหลริบบิ้นเลือด",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 29,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-16",
    "tintHex": "#34D399",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-123",
    "nameTh": "ปลาฉลามหกเหงือกเงามืด",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 13,
    "maxSizeCm": 31,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-23",
    "tintHex": "#FBBF24",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-124",
    "nameTh": "ปลาฟันเลื่อยอเวจี",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 14,
    "maxSizeCm": 33,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-30",
    "tintHex": "#FB7185",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-125",
    "nameTh": "ปลาโคมคู่ห้วงลึก",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 15,
    "maxSizeCm": 35,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-37",
    "tintHex": "#A78BFA",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-126",
    "nameTh": "ปลากระเบนผ้าคลุมดำ",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "night"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "uncommon",
    "minSizeCm": 25,
    "maxSizeCm": 53,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-44",
    "tintHex": "#2DD4BF",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-127",
    "nameTh": "ปลิงทะเลแก้วดำ",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 27,
    "maxSizeCm": 57,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-51",
    "tintHex": "#F97316",
    "modelScale": 0.9,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-128",
    "nameTh": "ปูจักรพรรดิหุบเหว",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "uncommon",
    "minSizeCm": 29,
    "maxSizeCm": 60,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "shrimp",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-06",
    "tintHex": "#60A5FA",
    "modelScale": 0.96,
    "loreTh": "พบได้บริเวณ หุบเหวสมุทรลึก ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ หุบเหวสมุทรลึก",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-129",
    "nameTh": "ปลาหางดาวหาง",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "uncommon",
    "minSizeCm": 30,
    "maxSizeCm": 64,
    "basePrice": 41,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "lure",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-13",
    "tintHex": "#4ADE80",
    "modelScale": 1.02,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-130",
    "nameTh": "ปลาคาร์ปกลุ่มดาว",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "day"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "rare",
    "minSizeCm": 53,
    "maxSizeCm": 108,
    "basePrice": 95,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-20",
    "tintHex": "#F472B6",
    "modelScale": 1.12,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-131",
    "nameTh": "ปลาแก้วเนบิวลา",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dusk"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "rare",
    "minSizeCm": 41,
    "maxSizeCm": 85,
    "basePrice": 95,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-27",
    "tintHex": "#FACC15",
    "modelScale": 1.18,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-132",
    "nameTh": "ปลามังกรวงแหวนดาว",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "rare",
    "minSizeCm": 44,
    "maxSizeCm": 91,
    "basePrice": 95,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-34",
    "tintHex": "#818CF8",
    "modelScale": 1.24,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-133",
    "nameTh": "ปลากระเบนทางช้างเผือก",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "epic",
    "minSizeCm": 89,
    "maxSizeCm": 183,
    "basePrice": 215,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-41",
    "tintHex": "#22D3EE",
    "modelScale": 1.36,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-134",
    "nameTh": "ปลาหมึกกาแล็กซี",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 94,
    "maxSizeCm": 194,
    "basePrice": 215,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-48",
    "tintHex": "#E879F9",
    "modelScale": 1.42,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-135",
    "nameTh": "ปลาแสงอรุณจักรวาล",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 161,
    "maxSizeCm": 350,
    "basePrice": 614,
    "allowedBaits": [
      "earthworm",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/rudd.glb",
    "modelFamilyId": "QCF-03",
    "tintHex": "#CBD5E1",
    "modelScale": 1.74,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-136",
    "nameTh": "ปลานกยูงสุริยะ",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 28,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-10",
    "tintHex": "#F59E0B",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-137",
    "nameTh": "ปลาไหลวงโคจร",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dawn"
    ],
    "requiredWeather": "rain",
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "common",
    "minSizeCm": 12,
    "maxSizeCm": 29,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-17",
    "tintHex": "#10B981",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงรุ่งเช้า (05:00-08:00 น.)",
    "vagueHintTh": "มักออกช่วงรุ่งเช้า ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-138",
    "nameTh": "ปลาวาฬกลุ่มดาวเหนือ",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "day"
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "common",
    "minSizeCm": 13,
    "maxSizeCm": 31,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/sea/whale.glb",
    "modelFamilyId": "QCF-24",
    "tintHex": "#EC4899",
    "modelScale": 0.78,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางวัน (08:00-17:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางวัน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-139",
    "nameTh": "ปลาผีเสื้อดาวคู่",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dusk"
    ],
    "requiredWeather": "clear",
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "common",
    "minSizeCm": 14,
    "maxSizeCm": 33,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/fish-a.glb",
    "modelFamilyId": "QCF-31",
    "tintHex": "#0EA5E9",
    "modelScale": 0.66,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงพลบค่ำ (17:00-20:00 น.)",
    "vagueHintTh": "มักออกช่วงพลบค่ำ ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-exp-140",
    "nameTh": "ปลากระดี่แสงเนบิวลา",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "night"
    ],
    "requiredWeather": "cloudy",
    "weatherMult": {
      "clear": 0,
      "cloudy": 1.35,
      "rain": 0.6
    },
    "rarity": "common",
    "minSizeCm": 15,
    "maxSizeCm": 35,
    "basePrice": 15,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "modelFile": "fish-b.glb",
    "modelUrl": "/assets/world/models/animals/fish-b.glb",
    "modelFamilyId": "QCF-38",
    "tintHex": "#C084FC",
    "modelScale": 0.72,
    "loreTh": "พบได้บริเวณ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วงกลางคืน (20:00-05:00 น.)",
    "vagueHintTh": "มักออกช่วงกลางคืน ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-01",
    "nameTh": "ปลาโคมจันทรา",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      21,
      1
    ],
    "weatherMult": {
      "clear": 1.25,
      "cloudy": 1.25,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 99,
    "maxSizeCm": 216,
    "basePrice": 480,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#38BDF8",
    "modelScale": 1.74,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง พบได้ที่ ทะเลสาบคริสตัล ช่วง 21:00-01:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง (21:00-01:00 น.) ที่ ทะเลสาบคริสตัล",
    "eventOnly": true,
    "requiredEventId": "full-moon",
    "forcedVariant": "moonlit"
  },
  {
    "id": "fish-event-02",
    "nameTh": "ปลาคาร์ปม่านจันทร์",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      21,
      1
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 65,
    "maxSizeCm": 134,
    "basePrice": 168,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#34D399",
    "modelScale": 1.36,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง พบได้ที่ คุ้งน้ำสะพานมรกต ช่วง 21:00-01:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง (21:00-01:00 น.) ที่ คุ้งน้ำสะพานมรกต",
    "eventOnly": true,
    "requiredEventId": "full-moon",
    "forcedVariant": "moonlit"
  },
  {
    "id": "fish-event-03",
    "nameTh": "ม้าน้ำเงาเงิน",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      21,
      1
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 80,
    "maxSizeCm": 164,
    "basePrice": 193,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#FBBF24",
    "modelScale": 1.42,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง พบได้ที่ แนวปะการังมรกต ช่วง 21:00-01:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ คืนพระจันทร์เต็มดวง (21:00-01:00 น.) ที่ แนวปะการังมรกต",
    "eventOnly": true,
    "requiredEventId": "full-moon",
    "forcedVariant": "moonlit",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-04",
    "nameTh": "ปลาหางดาวตก",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      22,
      2
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 152,
    "maxSizeCm": 332,
    "basePrice": 614,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#FB7185",
    "modelScale": 1.74,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนดาวตก พบได้ที่ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วง 22:00-02:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนดาวตก (22:00-02:00 น.) ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "eventOnly": true,
    "requiredEventId": "meteor-shower",
    "forcedVariant": "starfall",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-05",
    "nameTh": "แมงกะพรุนดาวพร่าง",
    "spots": [
      "deepsea"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      22,
      2
    ],
    "weatherMult": {
      "clear": 1.25,
      "cloudy": 1.25,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 99,
    "maxSizeCm": 204,
    "basePrice": 215,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#A78BFA",
    "modelScale": 1.36,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนดาวตก พบได้ที่ ทะเลลึกปลายแหลม ช่วง 22:00-02:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนดาวตก (22:00-02:00 น.) ที่ ทะเลลึกปลายแหลม",
    "eventOnly": true,
    "requiredEventId": "meteor-shower",
    "forcedVariant": "starfall"
  },
  {
    "id": "fish-event-06",
    "nameTh": "ปลาโบราณห้วงนภา",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      22,
      2
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 127,
    "maxSizeCm": 276,
    "basePrice": 614,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#2DD4BF",
    "modelScale": 1.68,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนดาวตก พบได้ที่ หุบเหวสมุทรลึก ช่วง 22:00-02:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนดาวตก (22:00-02:00 น.) ที่ หุบเหวสมุทรลึก",
    "eventOnly": true,
    "requiredEventId": "meteor-shower",
    "forcedVariant": "starfall",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-07",
    "nameTh": "ปลาตะเพียนหยดฝน",
    "spots": [
      "river"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      5,
      9
    ],
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "epic",
    "minSizeCm": 65,
    "maxSizeCm": 134,
    "basePrice": 168,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#F97316",
    "modelScale": 1.48,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนแรกแห่งฤดู พบได้ที่ คุ้งน้ำสะพานมรกต ช่วง 05:00-09:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนแรกแห่งฤดู (05:00-09:00 น.) ที่ คุ้งน้ำสะพานมรกต",
    "eventOnly": true,
    "requiredEventId": "rainy-dawn",
    "forcedVariant": "rainblessed"
  },
  {
    "id": "fish-event-08",
    "nameTh": "ปลาไหลพายุเมฆ",
    "spots": [
      "waterfall"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      5,
      9
    ],
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "legendary",
    "minSizeCm": 129,
    "maxSizeCm": 282,
    "basePrice": 552,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/pike.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#60A5FA",
    "modelScale": 1.62,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนแรกแห่งฤดู พบได้ที่ น้ำตกยอดเขา ช่วง 05:00-09:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนแรกแห่งฤดู (05:00-09:00 น.) ที่ น้ำตกยอดเขา",
    "eventOnly": true,
    "requiredEventId": "rainy-dawn",
    "forcedVariant": "rainblessed"
  },
  {
    "id": "fish-event-09",
    "nameTh": "กุ้งแก้วสายฝน",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      5,
      9
    ],
    "weatherMult": {
      "clear": 0,
      "cloudy": 0.5,
      "rain": 1.8
    },
    "rarity": "epic",
    "minSizeCm": 73,
    "maxSizeCm": 151,
    "basePrice": 168,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#4ADE80",
    "modelScale": 1.42,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ ฝนแรกแห่งฤดู พบได้ที่ ทะเลสาบคริสตัล ช่วง 05:00-09:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ ฝนแรกแห่งฤดู (05:00-09:00 น.) ที่ ทะเลสาบคริสตัล",
    "eventOnly": true,
    "requiredEventId": "rainy-dawn",
    "forcedVariant": "rainblessed"
  },
  {
    "id": "fish-event-10",
    "nameTh": "ปลากระบอกอำพันตะวัน",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      17,
      19
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "epic",
    "minSizeCm": 78,
    "maxSizeCm": 160,
    "basePrice": 168,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#F472B6",
    "modelScale": 1.48,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ แสงสุดท้ายของวัน พบได้ที่ ท่าเรือผจญภัย ช่วง 17:00-19:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ แสงสุดท้ายของวัน (17:00-19:00 น.) ที่ ท่าเรือผจญภัย",
    "eventOnly": true,
    "requiredEventId": "golden-sunset",
    "forcedVariant": "sunset"
  },
  {
    "id": "fish-event-11",
    "nameTh": "ปลานกแก้วแสงอัสดง",
    "spots": [
      "coral-reef"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      17,
      19
    ],
    "weatherMult": {
      "clear": 1.25,
      "cloudy": 1.25,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 114,
    "maxSizeCm": 248,
    "basePrice": 552,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#FACC15",
    "modelScale": 1.62,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ แสงสุดท้ายของวัน พบได้ที่ แนวปะการังมรกต ช่วง 17:00-19:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ แสงสุดท้ายของวัน (17:00-19:00 น.) ที่ แนวปะการังมรกต",
    "eventOnly": true,
    "requiredEventId": "golden-sunset",
    "forcedVariant": "sunset",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-12",
    "nameTh": "ปลามังกรคราส",
    "spots": [
      "celestial-sanctum"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      0,
      2
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "legendary",
    "minSizeCm": 135,
    "maxSizeCm": 295,
    "basePrice": 614,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#818CF8",
    "modelScale": 1.68,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ คืนจันทรคราส พบได้ที่ สระศักดิ์สิทธิ์แห่งดวงดาว ช่วง 00:00-02:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ คืนจันทรคราส (00:00-02:00 น.) ที่ สระศักดิ์สิทธิ์แห่งดวงดาว",
    "eventOnly": true,
    "requiredEventId": "lunar-eclipse",
    "forcedVariant": "moonlit",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-13",
    "nameTh": "ฉลามเงาคราส",
    "spots": [
      "abyssal-trench"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      0,
      2
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 89,
    "maxSizeCm": 183,
    "basePrice": 215,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/sea/shark.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#22D3EE",
    "modelScale": 1.48,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ คืนจันทรคราส พบได้ที่ หุบเหวสมุทรลึก ช่วง 00:00-02:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ คืนจันทรคราส (00:00-02:00 น.) ที่ หุบเหวสมุทรลึก",
    "eventOnly": true,
    "requiredEventId": "lunar-eclipse",
    "forcedVariant": "moonlit",
    "comingSoonSpot": true
  },
  {
    "id": "fish-event-14",
    "nameTh": "ปลาคาร์ปโคมลอย",
    "spots": [
      "lake"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      18,
      23
    ],
    "weatherMult": {
      "clear": 1.35,
      "cloudy": 0,
      "rain": 0
    },
    "rarity": "legendary",
    "minSizeCm": 119,
    "maxSizeCm": 259,
    "basePrice": 480,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 3,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#E879F9",
    "modelScale": 1.62,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ เทศกาลโคมลอย พบได้ที่ ทะเลสาบคริสตัล ช่วง 18:00-23:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ เทศกาลโคมลอย (18:00-23:00 น.) ที่ ทะเลสาบคริสตัล",
    "eventOnly": true,
    "requiredEventId": "island-festival",
    "forcedVariant": "festival"
  },
  {
    "id": "fish-event-15",
    "nameTh": "ปลาโคมเทศกาล",
    "spots": [
      "harbor"
    ],
    "timeBands": [
      "dawn",
      "day",
      "dusk",
      "night"
    ],
    "hourWindow": [
      18,
      23
    ],
    "weatherMult": {
      "clear": 1,
      "cloudy": 1.1,
      "rain": 1.15
    },
    "rarity": "epic",
    "minSizeCm": 78,
    "maxSizeCm": 160,
    "basePrice": 168,
    "allowedBaits": [
      "mixed",
      "earthworm",
      "shrimp",
      "lure",
      "lantern",
      "golden"
    ],
    "minRodTier": 2,
    "modelFile": "fish-a.glb",
    "modelUrl": "/assets/world/models/animals/crab.glb",
    "modelFamilyId": "QCF-45",
    "tintHex": "#CBD5E1",
    "modelScale": 1.42,
    "loreTh": "ปลาพิเศษเฉพาะอีเวนต์ เทศกาลโคมลอย พบได้ที่ ท่าเรือผจญภัย ช่วง 18:00-23:00 น.",
    "vagueHintTh": "ออกเฉพาะอีเวนต์ เทศกาลโคมลอย (18:00-23:00 น.) ที่ ท่าเรือผจญภัย",
    "eventOnly": true,
    "requiredEventId": "island-festival",
    "forcedVariant": "festival"
  }
] as FishSpeciesConfig[];
