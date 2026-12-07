using System.Security.Cryptography;

namespace MyProject.WebAPI.Security;

public sealed class OfflineRelayEncryptionService
{
    private readonly RSA _rsa;

    public OfflineRelayEncryptionService()
    {
        _rsa = RSA.Create(2048);
    }

    public string PublicKeyPem => _rsa.ExportSubjectPublicKeyInfoPem();

    public byte[] DecryptBase64(string ciphertextBase64)
    {
        if (string.IsNullOrWhiteSpace(ciphertextBase64))
            throw new ArgumentException("Şifreli paket boş olamaz.", nameof(ciphertextBase64));

        byte[] ciphertext;
        try
        {
            ciphertext = Convert.FromBase64String(ciphertextBase64);
        }
        catch (FormatException ex)
        {
            throw new ArgumentException("Şifreli paket Base64 biçiminde olmalı.", nameof(ciphertextBase64), ex);
        }

        if (ciphertext.Length is < 128 or > 512)
            throw new ArgumentException("Şifreli paket boyutu geçersiz.", nameof(ciphertextBase64));

        return _rsa.Decrypt(ciphertext, RSAEncryptionPadding.OaepSHA256);
    }
}
