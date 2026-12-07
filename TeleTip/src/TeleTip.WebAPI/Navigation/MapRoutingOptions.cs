namespace MyProject.WebAPI.Navigation;

public sealed class MapRoutingOptions
{
    public const string SectionName = "MapRouting";

    public string BaseUrl { get; set; } = "http://localhost:5000/";
    public int TimeoutSeconds { get; set; } = 10;
}
