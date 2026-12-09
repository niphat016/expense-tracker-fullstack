using System;
using System.Collections.Generic;

namespace ExpenseTrackerAPI.Models
{
    public class WorldProfileDto
    {
        public int UserId { get; set; }
        public int Level { get; set; } = 1;
        public int TotalXp { get; set; }
        public int XpIntoLevel { get; set; }
        public int XpForNextLevel { get; set; } = 100;
        public int CurrentStreak { get; set; }
        public string ActiveTitle { get; set; } = "นักสำรวจเกาะมรกต";
        public int UnlockedRegionsCount { get; set; }
        public int CompletedQuestsCount { get; set; }
        public int UnlockedAchievementsCount { get; set; }
        public int DiscoveredCollectiblesCount { get; set; }
        public DateTime LastSyncedAtUtc { get; set; }
    }

    public class WorldLandmarkDto
    {
        public string Code { get; set; } = string.Empty;
        public string RegionCode { get; set; } = string.Empty;
        public string NameTh { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public int Stage { get; set; } = 1;
        public int MaxStage { get; set; } = 5;
        public string StageLabelTh { get; set; } = string.Empty;
        public int ProgressPercent { get; set; }
        public string LinkedMetricTh { get; set; } = string.Empty;
    }

    public class WorldRegionDto
    {
        public string Code { get; set; } = string.Empty;
        public string NameTh { get; set; } = string.Empty;
        public string NameEn { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public string ThemeColor { get; set; } = "#10B981";
        public int OrderIndex { get; set; }
        public bool IsUnlocked { get; set; }
        public bool IsVisited { get; set; }
        public string UnlockRequirementTh { get; set; } = string.Empty;
        public int RequiredLevel { get; set; } = 1;
        public List<WorldLandmarkDto> Landmarks { get; set; } = new();
    }

    public class WorldQuestDto
    {
        public string Code { get; set; } = string.Empty;
        public string TitleTh { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public string Category { get; set; } = "daily";
        public int XpReward { get; set; }
        public int CurrentProgress { get; set; }
        public int TargetProgress { get; set; }
        public bool IsCompleted { get; set; }
        public bool IsClaimed { get; set; }
        public bool CanClaim { get; set; }
        public string PeriodKey { get; set; } = string.Empty;
    }

    public class WorldAchievementDto
    {
        public string Code { get; set; } = string.Empty;
        public string TitleTh { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public string IconName { get; set; } = "award";
        public string Rarity { get; set; } = "common";
        public int XpReward { get; set; }
        public int CurrentProgress { get; set; }
        public int TargetProgress { get; set; }
        public bool IsUnlocked { get; set; }
        public DateTime? UnlockedAtUtc { get; set; }
    }

    public class WorldCollectibleDto
    {
        public string Code { get; set; } = string.Empty;
        public string NameTh { get; set; } = string.Empty;
        public string Category { get; set; } = "flora";
        public string Rarity { get; set; } = "common";
        public string DescriptionTh { get; set; } = string.Empty;
        public string LoreTh { get; set; } = string.Empty;
        public string RegionCode { get; set; } = "emerald-village";
        public bool IsDiscovered { get; set; }
        public bool CanDiscover { get; set; }
        public string DiscoverHintTh { get; set; } = string.Empty;
        public DateTime? DiscoveredAtUtc { get; set; }
    }

    public class CompanionCosmeticDto
    {
        public string Code { get; set; } = string.Empty;
        public string Slot { get; set; } = "skin";
        public string NameTh { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public bool IsUnlocked { get; set; }
        public string UnlockHintTh { get; set; } = string.Empty;
    }

    public class WorldCompanionDto
    {
        public string Name { get; set; } = "น้องมรกต";
        public string Species { get; set; } = "Emerald Fox Spirit";
        public string Mood { get; set; } = "idle";
        public string GreetingTh { get; set; } = string.Empty;
        public string SkinCode { get; set; } = "emerald-classic";
        public string AccessoryCode { get; set; } = "none";
        public string AuraCode { get; set; } = "soft-glow";
        public List<CompanionCosmeticDto> Cosmetics { get; set; } = new();
    }

    public class WorldEventDto
    {
        public string Code { get; set; } = string.Empty;
        public string TitleTh { get; set; } = string.Empty;
        public string DescriptionTh { get; set; } = string.Empty;
        public string ThemeColor { get; set; } = "#10B981";
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public bool IsActive { get; set; }
        public string BonusSummaryTh { get; set; } = string.Empty;
    }

    public class WorldStoryChapterDto
    {
        public int ChapterNumber { get; set; }
        public string Code { get; set; } = string.Empty;
        public string TitleTh { get; set; } = string.Empty;
        public string NarrativeTh { get; set; } = string.Empty;
        public string UnlockHintTh { get; set; } = string.Empty;
        public bool IsUnlocked { get; set; }
    }

    public class WorldActivityDto
    {
        public int ActivityId { get; set; }
        public string EventType { get; set; } = string.Empty;
        public string TitleTh { get; set; } = string.Empty;
        public int XpDelta { get; set; }
        public DateTime CreatedAtUtc { get; set; }
    }

    public class WorldFinancialSignalsDto
    {
        public int TotalTransactions { get; set; }
        public int TransactionsToday { get; set; }
        public int TransactionsThisWeek { get; set; }
        public int ActiveDaysLast30 { get; set; }
        public int ActiveSavingsGoals { get; set; }
        public int CompletedSavingsGoals { get; set; }
        public int ActiveBudgets { get; set; }
        public int ReconciliationsCount { get; set; }
        public int MilestonesCount { get; set; }
        public int RecurringRulesCount { get; set; }
    }

    public class WorldStateDto
    {
        public WorldProfileDto Profile { get; set; } = new();
        public List<WorldRegionDto> Regions { get; set; } = new();
        public List<WorldQuestDto> Quests { get; set; } = new();
        public List<WorldAchievementDto> Achievements { get; set; } = new();
        public List<WorldCollectibleDto> Collectibles { get; set; } = new();
        public WorldCompanionDto Companion { get; set; } = new();
        public List<WorldEventDto> Events { get; set; } = new();
        public List<WorldStoryChapterDto> StoryChapters { get; set; } = new();
        public List<WorldActivityDto> RecentHistory { get; set; } = new();
        public WorldFinancialSignalsDto Signals { get; set; } = new();
    }

    public class ClaimQuestResponseDto
    {
        public bool Success { get; set; }
        public bool AlreadyClaimed { get; set; }
        public string Message { get; set; } = string.Empty;
        public int XpAwarded { get; set; }
        public WorldProfileDto Profile { get; set; } = new();
    }

    public class DiscoverCollectibleResponseDto
    {
        public bool Success { get; set; }
        public bool AlreadyDiscovered { get; set; }
        public string Message { get; set; } = string.Empty;
        public int XpAwarded { get; set; }
        public WorldCollectibleDto? Collectible { get; set; }
        public WorldProfileDto Profile { get; set; } = new();
    }

    public class UpdateCompanionRequest
    {
        public string? Name { get; set; }
        public string? SkinCode { get; set; }
        public string? AccessoryCode { get; set; }
        public string? AuraCode { get; set; }
    }
}
