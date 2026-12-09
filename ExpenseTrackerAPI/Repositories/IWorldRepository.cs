using System.Collections.Generic;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IWorldRepository
    {
        Task EnsureSchemaAsync();
        Task<WorldStateDto> GetWorldStateAsync(int userId);
        Task<List<WorldRegionDto>> GetMapAsync(int userId);
        Task<bool> VisitRegionAsync(int userId, string regionCode);
        Task<List<WorldQuestDto>> GetQuestsAsync(int userId);
        Task<ClaimQuestResponseDto> ClaimQuestAsync(int userId, string questCode);
        Task<List<WorldAchievementDto>> GetAchievementsAsync(int userId);
        Task<List<WorldCollectibleDto>> GetCollectionsAsync(int userId);
        Task<DiscoverCollectibleResponseDto> DiscoverCollectibleAsync(int userId, string collectibleCode);
        Task<WorldCompanionDto> GetCompanionAsync(int userId);
        Task<WorldCompanionDto> UpdateCompanionAsync(int userId, UpdateCompanionRequest request);
        Task<List<WorldEventDto>> GetEventsAsync(int userId);
        Task<List<WorldActivityDto>> GetHistoryAsync(int userId, int limit = 30);
    }
}
