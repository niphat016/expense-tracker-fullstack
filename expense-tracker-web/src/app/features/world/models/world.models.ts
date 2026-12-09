export interface WorldProfile {
  userId: number;
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  currentStreak: number;
  activeTitle: string;
  unlockedRegionsCount: number;
  completedQuestsCount: number;
  unlockedAchievementsCount: number;
  discoveredCollectiblesCount: number;
  lastSyncedAtUtc: string;
}

export interface WorldLandmark {
  code: string;
  regionCode: string;
  nameTh: string;
  descriptionTh: string;
  stage: number;
  maxStage: number;
  stageLabelTh: string;
  progressPercent: number;
  linkedMetricTh: string;
}

export interface WorldRegion {
  code: string;
  nameTh: string;
  nameEn: string;
  descriptionTh: string;
  themeColor: string;
  orderIndex: number;
  isUnlocked: boolean;
  isVisited: boolean;
  unlockRequirementTh: string;
  requiredLevel: number;
  landmarks: WorldLandmark[];
}

export interface WorldQuest {
  code: string;
  titleTh: string;
  descriptionTh: string;
  category: 'daily' | 'weekly' | 'milestone' | string;
  xpReward: number;
  currentProgress: number;
  targetProgress: number;
  isCompleted: boolean;
  isClaimed: boolean;
  canClaim: boolean;
  periodKey: string;
}

export interface WorldAchievement {
  code: string;
  titleTh: string;
  descriptionTh: string;
  iconName: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | string;
  xpReward: number;
  currentProgress: number;
  targetProgress: number;
  isUnlocked: boolean;
  unlockedAtUtc?: string | null;
}

export interface WorldCollectible {
  code: string;
  nameTh: string;
  category: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | string;
  descriptionTh: string;
  loreTh: string;
  regionCode: string;
  isDiscovered: boolean;
  canDiscover: boolean;
  discoverHintTh: string;
  discoveredAtUtc?: string | null;
}

export interface CompanionCosmetic {
  code: string;
  slot: 'skin' | 'accessory' | 'aura' | string;
  nameTh: string;
  descriptionTh: string;
  isUnlocked: boolean;
  unlockHintTh: string;
}

export interface WorldCompanion {
  name: string;
  species: string;
  mood: 'idle' | 'celebrating' | 'thinking' | 'greeting' | string;
  greetingTh: string;
  skinCode: string;
  accessoryCode: string;
  auraCode: string;
  cosmetics: CompanionCosmetic[];
}

export interface WorldEvent {
  code: string;
  titleTh: string;
  descriptionTh: string;
  themeColor: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  bonusSummaryTh: string;
}

export interface WorldStoryChapter {
  chapterNumber: number;
  code: string;
  titleTh: string;
  narrativeTh: string;
  unlockHintTh: string;
  isUnlocked: boolean;
}

export interface WorldActivity {
  activityId: number;
  eventType: string;
  titleTh: string;
  xpDelta: number;
  createdAtUtc: string;
}

export interface WorldFinancialSignals {
  totalTransactions: number;
  transactionsToday: number;
  transactionsThisWeek: number;
  activeDaysLast30: number;
  activeSavingsGoals: number;
  completedSavingsGoals: number;
  activeBudgets: number;
  reconciliationsCount: number;
  milestonesCount: number;
  recurringRulesCount: number;
}

export interface WorldState {
  profile: WorldProfile;
  regions: WorldRegion[];
  quests: WorldQuest[];
  achievements: WorldAchievement[];
  collectibles: WorldCollectible[];
  companion: WorldCompanion;
  events: WorldEvent[];
  storyChapters?: WorldStoryChapter[];
  recentHistory: WorldActivity[];
  signals: WorldFinancialSignals;
}

export interface ClaimQuestResponse {
  success: boolean;
  alreadyClaimed: boolean;
  message: string;
  xpAwarded: number;
  profile: WorldProfile;
}

export interface DiscoverCollectibleResponse {
  success: boolean;
  alreadyDiscovered: boolean;
  message: string;
  xpAwarded: number;
  collectible?: WorldCollectible;
  profile: WorldProfile;
}

export interface UpdateCompanionRequest {
  name?: string;
  skinCode?: string;
  accessoryCode?: string;
  auraCode?: string;
}

export type WorldTab = 'overview' | 'island' | 'quests' | 'collections' | 'achievements' | 'companion' | 'events';
