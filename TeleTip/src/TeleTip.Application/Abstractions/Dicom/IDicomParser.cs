namespace MyProject.Application.Abstractions.Dicom;

public sealed record DicomMetadata(
    string? StudyInstanceUid,
    string? SeriesInstanceUid,
    string? SopInstanceUid,
    string? Modality,
    string? StudyDate,
    string? SeriesDescription,
    string? StudyDescription,
    string MetadataJson);

public interface IDicomParser
{
    Task<DicomMetadata> ParseAsync(Stream stream, CancellationToken cancellationToken);
}
