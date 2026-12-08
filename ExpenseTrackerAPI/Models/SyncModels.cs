using System.Collections.Generic;

namespace ExpenseTrackerAPI.Models
{
    public class SyncHistoryDto
    {
        public int SyncId { get; set; }
        public int UserId { get; set; }
        public string SyncType { get; set; } = "ManualSync";
        public string Status { get; set; } = "Success";
        public int ItemsProcessed { get; set; }
        public string? ErrorMessage { get; set; }
        public string? IdempotencyKey { get; set; }
        public string CreatedAt { get; set; } = string.Empty;
    }

    public class SyncStatusDto
    {
        public string ServerTimeUtc { get; set; } = string.Empty;
        public bool DatabaseConnected { get; set; }
        public int TransactionCount { get; set; }
        public string? LastSuccessfulSyncAt { get; set; }
        public List<SyncHistoryDto> RecentHistory { get; set; } = new();
    }

    public class SyncLogRequest
    {
        public string SyncType { get; set; } = "ManualSync";
        public string Status { get; set; } = "Success";
        public int ItemsProcessed { get; set; }
        public string? ErrorMessage { get; set; }
        public string? IdempotencyKey { get; set; }
    }

    public class RetrySyncRequest
    {
        public string IdempotencyKey { get; set; } = string.Empty;
        public string? SyncType { get; set; }
        public int ItemsProcessed { get; set; } = 1;
    }
}
