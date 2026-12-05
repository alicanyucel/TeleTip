using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed class DicomStudy : Entity
    {
        private DicomStudy() { }

        public Guid PatientId { get; private set; }
        public Guid UploadedByUserId { get; private set; }
        public string OriginalFileName { get; private set; } = default!;
        public string StoredRelativePath { get; private set; } = default!;
        public string? StudyInstanceUid { get; private set; }
        public string? SeriesInstanceUid { get; private set; }
        public string? SopInstanceUid { get; private set; }
        public string? Modality { get; private set; }
        public string? StudyDate { get; private set; }
        public string? SeriesDescription { get; private set; }
        public string? StudyDescription { get; private set; }
        public string? MetadataJson { get; private set; }
        public string? ClinicalNotes { get; private set; }
        public string Status { get; private set; } = "Uploaded";
        public Guid? AiAnalysisId { get; private set; }

        public static DicomStudy Create(
            Guid patientId,
            Guid uploadedByUserId,
            string originalFileName,
            string storedRelativePath)
        {
            if (patientId == Guid.Empty)
                throw new ArgumentException("Patient is required.", nameof(patientId));
            if (uploadedByUserId == Guid.Empty)
                throw new ArgumentException("Uploader is required.", nameof(uploadedByUserId));
            if (string.IsNullOrWhiteSpace(originalFileName))
                throw new ArgumentException("File name is required.", nameof(originalFileName));

            return new DicomStudy
            {
                PatientId = patientId,
                UploadedByUserId = uploadedByUserId,
                OriginalFileName = Path.GetFileName(originalFileName),
                StoredRelativePath = storedRelativePath
            };
        }

        public void SetStoredRelativePath(string storedRelativePath)
        {
            if (string.IsNullOrWhiteSpace(storedRelativePath))
                throw new ArgumentException("Stored path is required.", nameof(storedRelativePath));

            StoredRelativePath = storedRelativePath;
            MarkUpdated();
        }

        public void SetDicomMetadata(
            string? studyInstanceUid,
            string? seriesInstanceUid,
            string? sopInstanceUid,
            string? modality,
            string? studyDate,
            string? seriesDescription,
            string? studyDescription,
            string metadataJson)
        {
            StudyInstanceUid = Normalize(studyInstanceUid);
            SeriesInstanceUid = Normalize(seriesInstanceUid);
            SopInstanceUid = Normalize(sopInstanceUid);
            Modality = Normalize(modality);
            StudyDate = Normalize(studyDate);
            SeriesDescription = Normalize(seriesDescription);
            StudyDescription = Normalize(studyDescription);
            MetadataJson = metadataJson;
            MarkUpdated();
        }

        public Result UpdateClinicalNotes(string? clinicalNotes)
        {
            if (clinicalNotes?.Length > 4000)
                return Result.Failure(Error.Validation(nameof(ClinicalNotes), "Clinical notes cannot exceed 4,000 characters."));

            ClinicalNotes = string.IsNullOrWhiteSpace(clinicalNotes) ? null : clinicalNotes.Trim();
            MarkUpdated();
            return Result.Success();
        }

        public void MarkAiAnalyzed(Guid aiAnalysisId)
        {
            AiAnalysisId = aiAnalysisId;
            Status = "Analyzed";
            MarkUpdated();
        }

        public void MarkInvalid()
        {
            Status = "Invalid";
            MarkUpdated();
        }

        private static string? Normalize(string? value)
            => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
