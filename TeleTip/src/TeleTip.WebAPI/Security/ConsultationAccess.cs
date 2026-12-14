using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Contracts;

namespace MyProject.WebAPI.Security;

public sealed record ConsultationIdentity(Guid UserId, ConsultationParticipantRole Role, bool IsAdmin = false);

public static class ConsultationAccess
{
    public static bool TryGetIdentity(ClaimsPrincipal? principal, out ConsultationIdentity identity)
    {
        identity = default!;
        if (principal?.Identity?.IsAuthenticated != true)
            return false;

        var roleValues = principal.Claims
            .Where(claim => claim.Type == ClaimTypes.Role || claim.Type is "role" or "roles")
            .Select(claim => claim.Value)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        if (roleValues.Length != 1)
            return false;

        var isAdmin = string.Equals(roleValues[0], "Admin", StringComparison.OrdinalIgnoreCase);
        var role = roleValues[0] switch
        {
            var value when string.Equals(value, "Admin", StringComparison.OrdinalIgnoreCase) => ConsultationParticipantRole.Doctor,
            var value when string.Equals(value, "Doctor", StringComparison.OrdinalIgnoreCase) => ConsultationParticipantRole.Doctor,
            var value when string.Equals(value, "Patient", StringComparison.OrdinalIgnoreCase) => ConsultationParticipantRole.Patient,
            var value when string.Equals(value, "Operator", StringComparison.OrdinalIgnoreCase) => ConsultationParticipantRole.Operator,
            _ => (ConsultationParticipantRole?)null
        };
        if (role is null)
            return false;

        var userIdValue = principal.Claims
            .Where(claim => claim.Type is ClaimTypes.NameIdentifier or "sub" or "userId")
            .Select(claim => claim.Value)
            .FirstOrDefault(value => !string.IsNullOrWhiteSpace(value));
        if (!Guid.TryParse(userIdValue, out var userId) || userId == Guid.Empty)
            return false;

        identity = new ConsultationIdentity(userId, role.Value, isAdmin);
        return true;
    }

    public static Task<bool> IsParticipantAsync(
        AppDbContext db,
        Guid consultationId,
        ConsultationIdentity identity,
        CancellationToken cancellationToken = default)
        => identity.IsAdmin
            ? Task.FromResult(true)
            : identity.Role switch
            {
                ConsultationParticipantRole.Doctor => db.TelemedicineConsultations
                    .AsNoTracking()
                    .AnyAsync(consultation => consultation.Id == consultationId && consultation.DoctorId == identity.UserId, cancellationToken),
                ConsultationParticipantRole.Patient => db.TelemedicineConsultations
                    .AsNoTracking()
                    .AnyAsync(consultation => consultation.Id == consultationId && consultation.PatientId == identity.UserId, cancellationToken),
                _ => Task.FromResult(false)
            };

    public static Task<bool> CanAccessPatientAsync(
        AppDbContext db,
        Guid patientId,
        ConsultationIdentity identity,
        CancellationToken cancellationToken = default)
        => identity.IsAdmin
            ? Task.FromResult(true)
            : identity.Role switch
            {
                ConsultationParticipantRole.Patient => Task.FromResult(patientId == identity.UserId),
                ConsultationParticipantRole.Doctor => db.TelemedicineConsultations
                    .AsNoTracking()
                    .AnyAsync(consultation => consultation.DoctorId == identity.UserId &&
                        consultation.PatientId == patientId,
                        cancellationToken),
                _ => Task.FromResult(false)
            };
}
