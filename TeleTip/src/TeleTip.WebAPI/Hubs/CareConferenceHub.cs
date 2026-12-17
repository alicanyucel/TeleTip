using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Contracts;
using MyProject.WebAPI.Security;
using System.Collections.Concurrent;
using ConsultationParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Hubs
{
    /// <summary>Bakım toplantısı katılımcıları arasında WebRTC sinyalleşmesini (mesh) yönetir.</summary>
    [Authorize]
    public sealed class CareConferenceHub : Hub
    {
        private const int MaxParticipants = 6;
        private static readonly ConcurrentDictionary<Guid, ConcurrentDictionary<string, Peer>> Rooms = new();
        private readonly AppDbContext _db;

        public CareConferenceHub(AppDbContext db)
        {
            _db = db;
        }

        public async Task JoinConference(Guid conferenceId)
        {
            if (conferenceId == Guid.Empty)
                throw new HubException("Conference id is required.");
            if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
                !await CanJoinAsync(conferenceId, identity, Context.ConnectionAborted))
                throw new HubException("Only the patient and accepted doctors can join this conference.");

            var room = Rooms.GetOrAdd(conferenceId, _ => new ConcurrentDictionary<string, Peer>());
            if (room.Values.Any(p => p.UserId == identity.UserId))
                throw new HubException("You are already connected to this conference.");
            if (room.Count >= MaxParticipants)
                throw new HubException("The conference is full.");

            var connectionId = Context.ConnectionId;
            var existing = room.Values.Select(p => new { p.ConnectionId, p.Role }).ToArray();
            if (!room.TryAdd(connectionId, new Peer(connectionId, identity.Role.ToString(), identity.UserId)))
                throw new HubException("Connection is already in this conference.");

            await Groups.AddToGroupAsync(connectionId, GroupName(conferenceId));
            await Clients.Caller.SendAsync("ConferenceJoined", new { conferenceId, connectionId, Peers = existing });
            await Clients.OthersInGroup(GroupName(conferenceId))
                .SendAsync("PeerJoined", new { ConnectionId = connectionId, Role = identity.Role.ToString() });
        }

        /// <summary>Teklif, yanıt veya ICE verisini yalnızca aynı toplantıdaki hedef katılımcıya iletir.</summary>
        public async Task SendSignal(Guid conferenceId, string targetConnectionId, string kind, string payload)
        {
            if (kind is not ("offer" or "answer" or "ice") || payload.Length > 100_000)
                throw new HubException("Invalid signal.");
            if (!Rooms.TryGetValue(conferenceId, out var room) ||
                !room.ContainsKey(Context.ConnectionId) || !room.ContainsKey(targetConnectionId))
                throw new HubException("Join the conference before sending signals.");

            await Clients.Client(targetConnectionId).SendAsync(
                "SignalReceived",
                new { From = Context.ConnectionId, Kind = kind, Payload = payload });
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            foreach (var entry in Rooms)
            {
                if (!entry.Value.TryRemove(Context.ConnectionId, out _))
                    continue;
                await Clients.Group(GroupName(entry.Key)).SendAsync("PeerLeft", Context.ConnectionId);
                if (entry.Value.IsEmpty)
                    Rooms.TryRemove(entry.Key, out _);
            }
            await base.OnDisconnectedAsync(exception);
        }

        private async Task<bool> CanJoinAsync(Guid conferenceId, ConsultationIdentity identity, CancellationToken ct)
        {
            var conference = await _db.CareConferences.AsNoTracking()
                .FirstOrDefaultAsync(item => item.Id == conferenceId, ct);
            if (conference is null ||
                conference.Status is CareConferenceStatus.Completed or CareConferenceStatus.Cancelled)
                return false;
            if (identity.Role == ConsultationParticipantRole.Patient)
                return conference.PatientId == identity.UserId;
            if (identity.Role != ConsultationParticipantRole.Doctor)
                return false;
            if (conference.CreatedByDoctorId == identity.UserId)
                return true;

            var consentActive = conference.PatientSharingConsentAtUtc != null &&
                (conference.PatientSharingRevokedAtUtc == null || conference.PatientSharingConsentAtUtc > conference.PatientSharingRevokedAtUtc);
            return consentActive && await _db.CareConferenceParticipants.AsNoTracking().AnyAsync(p =>
                p.ConferenceId == conferenceId && p.DoctorId == identity.UserId &&
                p.Status == CareConferenceParticipantStatus.Accepted, ct);
        }

        private static string GroupName(Guid conferenceId) => "care-" + conferenceId.ToString("N");

        private sealed record Peer(string ConnectionId, string Role, Guid UserId);
    }
}
