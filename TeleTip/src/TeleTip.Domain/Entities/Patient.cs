using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed class Patient : Entity
    {
        private Patient() { }

        public string FirstName { get; private set; } = default!;
        public string LastName { get; private set; } = default!;
        public DateOnly DateOfBirth { get; private set; }
        public string? PhoneNumber { get; private set; }
        public string? Email { get; private set; }
        public string? EmergencyAllergies { get; private set; }
        public string? EmergencyMedications { get; private set; }
        public string? EmergencyConditions { get; private set; }
        public string? EmergencyContactName { get; private set; }
        public string? EmergencyContactPhone { get; private set; }
        public bool EmergencyProfileSharingEnabled { get; private set; }
        public bool EmailNotificationsEnabled { get; private set; }
        public bool SmsNotificationsEnabled { get; private set; }

        public static Result<Patient> Create(
            string firstName,
            string lastName,
            DateOnly dateOfBirth,
            string? phoneNumber = null,
            string? email = null,
            Guid? id = null)
        {
            if (string.IsNullOrWhiteSpace(firstName))
                return Result.Failure<Patient>(Error.Validation(nameof(FirstName), "First name cannot be empty."));

            if (string.IsNullOrWhiteSpace(lastName))
                return Result.Failure<Patient>(Error.Validation(nameof(LastName), "Last name cannot be empty."));

            if (dateOfBirth > DateOnly.FromDateTime(DateTime.UtcNow))
                return Result.Failure<Patient>(Error.Validation(nameof(DateOfBirth), "Date of birth cannot be in the future."));

            return Result.Success(new Patient
            {
                Id = id ?? Guid.NewGuid(),
                FirstName = firstName.Trim(),
                LastName = lastName.Trim(),
                DateOfBirth = dateOfBirth,
                PhoneNumber = phoneNumber,
                Email = email
            });
        }

        public Result UpdateEmergencyProfile(
            string? allergies,
            string? medications,
            string? conditions,
            string? contactName,
            string? contactPhone,
            bool sharingEnabled)
        {
            if (allergies?.Length > 2000 || medications?.Length > 2000 || conditions?.Length > 2000 ||
                contactName?.Length > 200 || contactPhone?.Length > 30)
                return Result.Failure(Error.Validation("EmergencyProfile", "Emergency profile fields exceed their allowed lengths."));

            EmergencyAllergies = NormalizeOptional(allergies);
            EmergencyMedications = NormalizeOptional(medications);
            EmergencyConditions = NormalizeOptional(conditions);
            EmergencyContactName = NormalizeOptional(contactName);
            EmergencyContactPhone = NormalizeOptional(contactPhone);
            EmergencyProfileSharingEnabled = sharingEnabled;
            MarkUpdated();
            return Result.Success();
        }

        private static string? NormalizeOptional(string? value)
            => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

        public Result UpdateProfile(string firstName, string lastName, DateOnly dateOfBirth, string? phoneNumber, string? email)
        {
            if (string.IsNullOrWhiteSpace(firstName))
                return Result.Failure(Error.Validation(nameof(FirstName), "First name cannot be empty."));
            if (string.IsNullOrWhiteSpace(lastName))
                return Result.Failure(Error.Validation(nameof(LastName), "Last name cannot be empty."));
            if (dateOfBirth > DateOnly.FromDateTime(DateTime.UtcNow))
                return Result.Failure(Error.Validation(nameof(DateOfBirth), "Date of birth cannot be in the future."));

            FirstName = firstName.Trim();
            LastName = lastName.Trim();
            DateOfBirth = dateOfBirth;
            PhoneNumber = phoneNumber;
            Email = email;
            MarkUpdated();
            return Result.Success();
        }

        public void UpdateNotificationPreferences(bool emailEnabled, bool smsEnabled)
        {
            EmailNotificationsEnabled = emailEnabled;
            SmsNotificationsEnabled = smsEnabled;
            MarkUpdated();
        }
    }
}
