using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed class IoTDevice : Entity
    {
        private IoTDevice() { }

        public Guid PatientId { get; private set; }
        public string Name { get; private set; } = default!;
        public string SerialNumber { get; private set; } = default!;
        public DeviceType Type { get; private set; }
        public bool IsActive { get; private set; }

        public static Result<IoTDevice> Create(
            Guid patientId,
            string name,
            string serialNumber,
            DeviceType type,
            Guid? id = null)
        {
            if (patientId == Guid.Empty)
                return Result.Failure<IoTDevice>(Error.Validation(nameof(PatientId), "Patient is required."));
            if (id == Guid.Empty)
                return Result.Failure<IoTDevice>(Error.Validation(nameof(Id), "Device ID cannot be empty."));

            if (string.IsNullOrWhiteSpace(name))
                return Result.Failure<IoTDevice>(Error.Validation(nameof(Name), "Device name cannot be empty."));

            if (string.IsNullOrWhiteSpace(serialNumber))
                return Result.Failure<IoTDevice>(Error.Validation(nameof(SerialNumber), "Serial number cannot be empty."));

            return Result.Success(new IoTDevice
            {
                Id = id ?? Guid.NewGuid(),
                PatientId = patientId,
                Name = name.Trim(),
                SerialNumber = serialNumber.Trim(),
                Type = type,
                IsActive = true
            });
        }

        public Result UpdateDetails(string name, string serialNumber, DeviceType type)
        {
            if (string.IsNullOrWhiteSpace(name))
                return Result.Failure(Error.Validation(nameof(Name), "Device name cannot be empty."));
            if (string.IsNullOrWhiteSpace(serialNumber))
                return Result.Failure(Error.Validation(nameof(SerialNumber), "Serial number cannot be empty."));
            if (!Enum.IsDefined(type))
                return Result.Failure(Error.Validation(nameof(Type), "Device type is invalid."));

            Name = name.Trim();
            SerialNumber = serialNumber.Trim();
            Type = type;
            MarkUpdated();
            return Result.Success();
        }

        public void Deactivate()
        {
            IsActive = false;
            MarkUpdated();
        }
    }

    public enum DeviceType
    {
        SmartWatch,
        BloodPressureMonitor,
        Glucometer
    }
}
