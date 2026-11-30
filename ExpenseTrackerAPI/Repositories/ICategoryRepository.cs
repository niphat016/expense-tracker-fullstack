using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ICategoryRepository
    {
        Task<List<CategoryDto>> GetAllAsync();
    }
}
