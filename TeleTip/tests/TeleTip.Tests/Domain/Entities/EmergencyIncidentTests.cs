using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class EmergencyIncidentTests
{
    [Fact]
    public void Create_ValidCoordinates_ShouldRecordPanicLocationAndRequestedStatus()
    {
        var patientId = Guid.NewGuid();

        var result = EmergencyIncident.Create(patientId, 41.0082, 28.9784, 5, "  Main street  ");

        result.IsSuccess.Should().BeTrue();
        result.Value.Status.Should().Be(EmergencyIncidentStatus.Requested);
        result.Value.PatientId.Should().Be(patientId);
        result.Value.AddressHint.Should().Be("Main street");
        result.Value.LocationSnapshots.Should().ContainSingle(snapshot =>
            snapshot.Source == EmergencyLocationSource.Patient &&
            snapshot.Latitude == 41.0082 && snapshot.Longitude == 28.9784);
    }

    [Fact]
    public void AssignAmbulance_BeforeOperatorClaim_ShouldFail()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41.0082, 28.9784, null, null).Value;

        var act = () => incident.AssignAmbulance(Guid.NewGuid());

        act.Should().Throw<InvalidOperationException>();
        incident.Status.Should().Be(EmergencyIncidentStatus.Requested);
    }

    [Fact]
    public void AssignOperatorThenAmbulance_ShouldProgressToDispatched()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41.0082, 28.9784, null, null).Value;
        var operatorId = Guid.NewGuid();
        var ambulanceId = Guid.NewGuid();

        incident.AssignOperator(operatorId);
        incident.AssignAmbulance(ambulanceId);

        incident.OperatorId.Should().Be(operatorId);
        incident.AmbulanceId.Should().Be(ambulanceId);
        incident.Status.Should().Be(EmergencyIncidentStatus.Dispatched);
        incident.DispatchedAt.Should().NotBeNull();
    }

    [Fact]
    public void CancelAmbulanceAssignment_LeavesIncidentClaimedAndAllowsReassignment()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        var operatorId = Guid.NewGuid();
        incident.AssignOperator(operatorId);
        incident.AssignAmbulance(Guid.NewGuid());

        incident.CancelAmbulanceAssignment();

        incident.Status.Should().Be(EmergencyIncidentStatus.OperatorAssigned);
        incident.OperatorId.Should().Be(operatorId);
        incident.AmbulanceId.Should().BeNull();
        incident.DispatchedAt.Should().BeNull();
        var replacement = Guid.NewGuid();
        incident.AssignAmbulance(replacement);
        incident.AmbulanceId.Should().Be(replacement);
    }

    [Fact]
    public void CancelAmbulanceAssignment_AfterArrival_ShouldFail()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        incident.AssignOperator(Guid.NewGuid());
        incident.AssignAmbulance(Guid.NewGuid());
        incident.UpdateStatus(EmergencyIncidentStatus.Arrived);

        var act = () => incident.CancelAmbulanceAssignment();

        act.Should().Throw<InvalidOperationException>();
        incident.Status.Should().Be(EmergencyIncidentStatus.Arrived);
    }

    [Fact]
    public void UpdateStatus_RequiresArrivalBeforeCompletion()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41.0082, 28.9784, null, null).Value;
        incident.AssignOperator(Guid.NewGuid());
        incident.AssignAmbulance(Guid.NewGuid());

        var act = () => incident.UpdateStatus(EmergencyIncidentStatus.Completed);

        act.Should().Throw<InvalidOperationException>();
        incident.Status.Should().Be(EmergencyIncidentStatus.Dispatched);
    }

    [Fact]
    public void UpdateStatus_ArrivalThenCompletion_ShouldSetTimestamps()
    {
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41.0082, 28.9784, null, null).Value;
        incident.AssignOperator(Guid.NewGuid());
        incident.AssignAmbulance(Guid.NewGuid());

        incident.UpdateStatus(EmergencyIncidentStatus.Arrived);
        incident.UpdateStatus(EmergencyIncidentStatus.Completed);

        incident.Status.Should().Be(EmergencyIncidentStatus.Completed);
        incident.ArrivedAt.Should().NotBeNull();
        incident.CompletedAt.Should().NotBeNull();
    }

    [Fact]
    public void Create_NonFiniteAccuracy_ShouldFail()
    {
        var result = EmergencyIncident.Create(Guid.NewGuid(), 41.0082, 28.9784, double.NaN, null);

        result.IsFailure.Should().BeTrue();
    }
}
