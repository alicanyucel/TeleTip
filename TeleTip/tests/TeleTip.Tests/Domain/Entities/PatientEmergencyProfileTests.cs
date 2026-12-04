using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientEmergencyProfileTests
{
    [Fact]
    public void UpdateEmergencyProfile_ShouldNormalizeDataAndPersistSharingChoice()
    {
        var patient = Patient.Create("Ada", "Yılmaz", new DateOnly(1990, 1, 1)).Value;

        var result = patient.UpdateEmergencyProfile("  Penicillin  ", "  Medicine A  ", "  Asthma  ", "  Contact  ", " 555-0100 ", true);

        result.IsSuccess.Should().BeTrue();
        patient.EmergencyAllergies.Should().Be("Penicillin");
        patient.EmergencyMedications.Should().Be("Medicine A");
        patient.EmergencyConditions.Should().Be("Asthma");
        patient.EmergencyContactName.Should().Be("Contact");
        patient.EmergencyContactPhone.Should().Be("555-0100");
        patient.EmergencyProfileSharingEnabled.Should().BeTrue();
    }

    [Fact]
    public void UpdateEmergencyProfile_OverlongValue_ShouldFailWithoutChangingExistingProfile()
    {
        var patient = Patient.Create("Ada", "Yılmaz", new DateOnly(1990, 1, 1)).Value;
        patient.UpdateEmergencyProfile("Existing allergy", null, null, null, null, true);

        var result = patient.UpdateEmergencyProfile(new string('x', 2001), null, null, null, null, false);

        result.IsFailure.Should().BeTrue();
        patient.EmergencyAllergies.Should().Be("Existing allergy");
        patient.EmergencyProfileSharingEnabled.Should().BeTrue();
    }
}
