using System.Text.Json;
using FellowOakDicom;
using MyProject.Application.Abstractions.Dicom;

namespace MyProject.Infrastructure.Dicom;

public sealed class FellowOakDicomParser : IDicomParser
{
    public async Task<DicomMetadata> ParseAsync(Stream stream, CancellationToken cancellationToken)
    {
        var file = await DicomFile.OpenAsync(stream);
        var dataset = file.Dataset;

        var metadata = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase)
        {
            ["StudyInstanceUID"] = TryGetString(dataset, DicomTag.StudyInstanceUID),
            ["SeriesInstanceUID"] = TryGetString(dataset, DicomTag.SeriesInstanceUID),
            ["SOPInstanceUID"] = TryGetString(dataset, DicomTag.SOPInstanceUID),
            ["Modality"] = TryGetString(dataset, DicomTag.Modality),
            ["StudyDate"] = TryGetString(dataset, DicomTag.StudyDate),
            ["SeriesDescription"] = TryGetString(dataset, DicomTag.SeriesDescription),
            ["StudyDescription"] = TryGetString(dataset, DicomTag.StudyDescription),
            ["Manufacturer"] = TryGetString(dataset, DicomTag.Manufacturer),
            ["ManufacturerModelName"] = TryGetString(dataset, DicomTag.ManufacturerModelName),
            ["PatientSex"] = TryGetString(dataset, DicomTag.PatientSex),
            ["PatientAge"] = TryGetString(dataset, DicomTag.PatientAge),
            ["Rows"] = TryGetString(dataset, DicomTag.Rows),
            ["Columns"] = TryGetString(dataset, DicomTag.Columns),
            ["SliceThickness"] = TryGetString(dataset, DicomTag.SliceThickness)
        };

        return new DicomMetadata(
            metadata["StudyInstanceUID"],
            metadata["SeriesInstanceUID"],
            metadata["SOPInstanceUID"],
            metadata["Modality"],
            metadata["StudyDate"],
            metadata["SeriesDescription"],
            metadata["StudyDescription"],
            JsonSerializer.Serialize(metadata));
    }

    private static string? TryGetString(DicomDataset dataset, DicomTag tag)
    {
        try
        {
            return dataset.TryGetString(tag, out var value) ? value : null;
        }
        catch
        {
            return null;
        }
    }
}
