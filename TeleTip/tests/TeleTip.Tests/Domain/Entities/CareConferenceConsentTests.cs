using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class CareConferenceConsentTests
{
    [Fact]
    public void SetPatientSharingConsent_GrantThenRevoke_PreservesConsentAndRevocationAuditTimes()
    {
        var conference = CareConference.Create(Guid.NewGuid(), Guid.NewGuid(), "Care review", DateTime.UtcNow.AddDays(1)).Value;
        var grantedAt = DateTime.UtcNow;
        var revokedAt = grantedAt.AddMinutes(10);

        conference.SetPatientSharingConsent(true, grantedAt);
        conference.SetPatientSharingConsent(false, revokedAt);

        conference.PatientSharingConsentAtUtc.Should().Be(grantedAt);
        conference.PatientSharingRevokedAtUtc.Should().Be(revokedAt);
    }

    [Fact]
    public void SetPatientSharingConsent_RegrantAfterRevoke_RecordsLaterConsent()
    {
        var conference = CareConference.Create(Guid.NewGuid(), Guid.NewGuid(), "Care review", DateTime.UtcNow.AddDays(1)).Value;
        var grantedAt = DateTime.UtcNow;
        var revokedAt = grantedAt.AddMinutes(10);
        var regrantedAt = revokedAt.AddMinutes(10);

        conference.SetPatientSharingConsent(true, grantedAt);
        conference.SetPatientSharingConsent(false, revokedAt);
        conference.SetPatientSharingConsent(true, regrantedAt);

        conference.PatientSharingConsentAtUtc.Should().Be(regrantedAt);
        conference.PatientSharingRevokedAtUtc.Should().Be(revokedAt);
    }
}
