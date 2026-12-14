using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class UserAccount : Entity
{
    private UserAccount() { }

    public string Email { get; private set; } = default!;
    public string NormalizedEmail { get; private set; } = default!;
    public string FirstName { get; private set; } = default!;
    public string LastName { get; private set; } = default!;
    public string Role { get; private set; } = default!;
    public string PasswordHash { get; private set; } = default!;

    public static Result<UserAccount> Create(
        string email,
        string normalizedEmail,
        string firstName,
        string lastName,
        string role)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(normalizedEmail))
            return Result.Failure<UserAccount>(Error.Validation(nameof(Email), "Email is required."));
        if (string.IsNullOrWhiteSpace(firstName))
            return Result.Failure<UserAccount>(Error.Validation(nameof(FirstName), "First name is required."));
        if (string.IsNullOrWhiteSpace(lastName))
            return Result.Failure<UserAccount>(Error.Validation(nameof(LastName), "Last name is required."));
        if (role is not ("Patient" or "Doctor" or "Operator" or "Admin"))
            return Result.Failure<UserAccount>(Error.Validation(nameof(Role), "Role is not supported."));

        return Result.Success(new UserAccount
        {
            Email = email,
            NormalizedEmail = normalizedEmail,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Role = role
        });
    }

    public void SetPasswordHash(string passwordHash)
    {
        if (string.IsNullOrWhiteSpace(passwordHash))
            throw new ArgumentException("Password hash is required.", nameof(passwordHash));

        PasswordHash = passwordHash;
        MarkUpdated();
    }
}
