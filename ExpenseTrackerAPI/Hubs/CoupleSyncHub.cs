using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Hubs
{
    [Authorize]
    public class CoupleSyncHub : Hub
    {
        private readonly ICoupleRepository _coupleRepository;

        public CoupleSyncHub(ICoupleRepository coupleRepository)
        {
            _coupleRepository = coupleRepository;
        }

        public override async Task OnConnectedAsync()
        {
            var userIdClaim = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
            if (int.TryParse(userIdClaim, out var userId) && userId > 0)
            {
                await Groups.AddToGroupAsync(Context.ConnectionId, $"user-{userId}");

                var status = await _coupleRepository.GetOrCreateStatusAsync(userId);
                if (status.IsLinked && status.CoupleId.HasValue)
                {
                    await Groups.AddToGroupAsync(Context.ConnectionId, $"couple-{status.CoupleId.Value}");
                }
            }

            await base.OnConnectedAsync();
        }

        public static async Task BroadcastSyncEventAsync(
            IHubContext<CoupleSyncHub> hubContext,
            int actorUserId,
            int? partnerUserId,
            object payload)
        {
            await hubContext.Clients.Group($"user-{actorUserId}").SendAsync("ReceiveSyncEvent", payload);
            if (partnerUserId.HasValue && partnerUserId.Value > 0 && partnerUserId.Value != actorUserId)
            {
                await hubContext.Clients.Group($"user-{partnerUserId.Value}").SendAsync("ReceiveSyncEvent", payload);
            }
        }
    }
}
