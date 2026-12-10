using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Contracts;
using MyProject.WebAPI.Security;
using System.Collections.Concurrent;

namespace MyProject.WebAPI.Hubs
{
    [Authorize]
    public sealed class ConsultationHub : Hub
    {
        private static readonly ConcurrentDictionary<Guid, ConcurrentDictionary<string, Participant>> Rooms = new();
        private readonly AppDbContext _db;

        public ConsultationHub(AppDbContext db)
        {
            _db = db;
        }

        /// <summary>Kimliği doğrulanmış görüşme katılımcısını yetkili olduğu danışma odasına bağlar.</summary>
        public async Task JoinConsultation(JoinConsultationRequest request)
        {
            if (request.ConsultationId == Guid.Empty)
                throw new HubException("Consultation id is required.");

            if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
                !await ConsultationAccess.IsParticipantAsync(_db, request.ConsultationId, identity, Context.ConnectionAborted))
            {
                throw new HubException("Only the assigned doctor or patient can join this consultation.");
            }

            var room = Rooms.GetOrAdd(request.ConsultationId, _ => new ConcurrentDictionary<string, Participant>());
            var connectionId = Context.ConnectionId;
            var participant = new Participant(connectionId, identity.Role, identity.UserId.ToString());

            if (!room.TryAdd(connectionId, participant))
                throw new HubException("Connection is already in this consultation.");

            if (room.Values.Count(p => p.Role == identity.Role) > 1)
            {
                room.TryRemove(connectionId, out _);
                throw new HubException($"A {identity.Role} is already connected to this consultation.");
            }

            await Groups.AddToGroupAsync(connectionId, GroupName(request.ConsultationId));
            await Clients.Caller.SendAsync("ConsultationJoined", new
            {
                request.ConsultationId,
                Role = identity.Role.ToString(),
                ConnectionId = connectionId,
                ParticipantCount = room.Count
            });

            await Clients.OthersInGroup(request.ConsultationId.ToString("N"))
                .SendAsync("ParticipantJoined", identity.Role.ToString(), connectionId);
        }

        /// <summary>Görüşme odasındaki katılımcının sohbet mesajını kaydedip diğer katılımcılara iletir.</summary>
        public async Task SendChatMessage(Guid consultationId, string message)
        {
            EnsureJoined(consultationId);

            if (string.IsNullOrWhiteSpace(message))
                throw new HubException("Message cannot be empty.");

            var participant = Rooms[consultationId][Context.ConnectionId];
            var chatMessage = new ChatMessage(
                consultationId,
                participant.UserId,
                participant.Role,
                message.Trim(),
                DateTime.UtcNow);

            var storedMessage = MyProject.Domain.Entities.ChatMessage.Create(
                consultationId,
                chatMessage.SenderId,
                participant.Role == ConsultationParticipantRole.Doctor
                    ? MyProject.Domain.Entities.ConsultationParticipantRole.Doctor
                    : MyProject.Domain.Entities.ConsultationParticipantRole.Patient,
                chatMessage.Message);

            if (storedMessage.IsFailure)
                throw new HubException(storedMessage.Error.Description);

            _db.ChatMessages.Add(storedMessage.Value);
            await _db.SaveChangesAsync(Context.ConnectionAborted);

            await Clients.Group(GroupName(consultationId)).SendAsync("ChatMessageReceived", chatMessage);
        }

        /// <summary>Görüşme katılımcısının WebRTC oturum teklifini karşı tarafa iletir.</summary>
        public async Task SendOffer(Guid consultationId, string sdp)
        {
            EnsureJoined(consultationId);
            await Clients.OthersInGroup(GroupName(consultationId)).SendAsync(
                "WebRtcOfferReceived",
                new WebRtcOffer(consultationId, Context.ConnectionId, sdp));
        }

        /// <summary>Görüşme katılımcısının WebRTC oturum yanıtını karşı tarafa iletir.</summary>
        public async Task SendAnswer(Guid consultationId, string sdp)
        {
            EnsureJoined(consultationId);
            await Clients.OthersInGroup(GroupName(consultationId)).SendAsync(
                "WebRtcAnswerReceived",
                new WebRtcAnswer(consultationId, Context.ConnectionId, sdp));
        }

        /// <summary>WebRTC bağlantı kurulumu için ICE adayını diğer görüşme katılımcısına iletir.</summary>
        public async Task SendIceCandidate(
            Guid consultationId,
            string candidate,
            string? sdpMid,
            int? sdpMLineIndex)
        {
            EnsureJoined(consultationId);
            await Clients.OthersInGroup(GroupName(consultationId)).SendAsync(
                "IceCandidateReceived",
                new IceCandidate(
                    consultationId,
                    Context.ConnectionId,
                    candidate,
                    sdpMid,
                    sdpMLineIndex));
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            foreach (var roomEntry in Rooms)
            {
                if (!roomEntry.Value.TryRemove(Context.ConnectionId, out var participant))
                    continue;

                await Clients.Group(GroupName(roomEntry.Key)).SendAsync(
                    "ParticipantLeft",
                    participant.Role.ToString(),
                    Context.ConnectionId);

                if (roomEntry.Value.IsEmpty)
                    Rooms.TryRemove(roomEntry.Key, out _);
            }

            await base.OnDisconnectedAsync(exception);
        }

        private void EnsureJoined(Guid consultationId)
        {
            if (!Rooms.TryGetValue(consultationId, out var room) ||
                !room.ContainsKey(Context.ConnectionId))
            {
                throw new HubException("Join the consultation before sending messages.");
            }
        }

        private static string GroupName(Guid consultationId) => consultationId.ToString("N");

        private sealed record Participant(string ConnectionId, ConsultationParticipantRole Role, string UserId);
    }
}
