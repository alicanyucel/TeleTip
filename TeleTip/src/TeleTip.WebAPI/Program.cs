global using MediatR;
global using Microsoft.AspNetCore.Authorization;
global using Microsoft.AspNetCore.Mvc;
global using Microsoft.AspNetCore.SignalR;
global using Microsoft.EntityFrameworkCore;

using HealthChecks.UI.Client;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using MyProject.Application;
using MyProject.Infrastructure;
using MyProject.Infrastructure.Persistence;
using MyProject.Domain.Entities;
using MyProject.WebAPI.Hubs;
using MyProject.WebAPI.Middleware;
using MyProject.WebAPI.Filters;
using MyProject.WebAPI.Navigation;
using MyProject.WebAPI.Options;
using MyProject.WebAPI.Security;
using MyProject.WebAPI.Services;
using MyProject.Infrastructure.Ai;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Serilog;
using System.Globalization;
using System.Reflection;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

// ── Serilog ────────────────────────────────────────────────────────────────
builder.Host.UseSerilog((ctx, cfg) => cfg.ReadFrom.Configuration(ctx.Configuration));

// ── Application + Infrastructure ──────────────────────────────────────────
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration, builder.Environment.IsProduction());
builder.Services.AddHttpClient<ISupportChatService, SupportChatService>((services, client) =>
{
    var options = services.GetRequiredService<Microsoft.Extensions.Options.IOptions<OllamaOptions>>().Value;
    if (Uri.TryCreate(options.BaseUrl, UriKind.Absolute, out var address) &&
        address.IsLoopback && address.Scheme is "http" or "https")
        client.BaseAddress = new Uri(address.AbsoluteUri.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseProxy = false });
builder.Services.AddOptions<MapRoutingOptions>()
    .Bind(builder.Configuration.GetSection(MapRoutingOptions.SectionName))
    .Validate(options => Uri.TryCreate(options.BaseUrl, UriKind.Absolute, out var uri) &&
        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps),
        "MapRouting:BaseUrl must be an absolute HTTP or HTTPS URL.")
    .Validate(options => options.TimeoutSeconds is > 0 and <= 60,
        "MapRouting:TimeoutSeconds must be between 1 and 60.")
    .ValidateOnStart();
builder.Services.AddHttpClient<IMapRoutingService, OsrmMapRoutingService>((serviceProvider, client) =>
{
    var options = serviceProvider.GetRequiredService<Microsoft.Extensions.Options.IOptions<MapRoutingOptions>>().Value;
    client.BaseAddress = new Uri(options.BaseUrl.TrimEnd('/') + "/", UriKind.Absolute);
    client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
});

// ── Localization ──────────────────────────────────────────────────────────
var supportedCultures = new[] { new CultureInfo("tr-TR"), new CultureInfo("en-US") };
builder.Services.Configure<RequestLocalizationOptions>(options =>
{
    options.DefaultRequestCulture = new RequestCulture("tr-TR");
    options.SupportedCultures = supportedCultures;
    options.SupportedUICultures = supportedCultures;
    options.RequestCultureProviders = [new AcceptLanguageHeaderRequestCultureProvider()];
});

// ── Controllers + OpenAPI ─────────────────────────────────────────────────
builder.Services.AddScoped<GlobalCollectionQueryFilter>();
builder.Services.AddControllers(options => options.Filters.AddService<GlobalCollectionQueryFilter>());
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.IncludeXmlComments(Path.ChangeExtension(Assembly.GetExecutingAssembly().Location, ".xml"));
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "JWT token girin. Örnek: Bearer eyJ..."
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});
builder.Services.AddSignalR()
    .AddJsonProtocol(options =>
        options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddCors(options =>
{
    var allowedOrigins = new List<string>
    {
        "http://localhost:5270",
        "https://localhost:7139",
        "http://localhost:5187"
    };
    if (builder.Environment.IsDevelopment())
    {
        allowedOrigins.Add("http://localhost:4200");
        allowedOrigins.Add("http://127.0.0.1:4200");
        allowedOrigins.Add("http://localhost:4201");
        allowedOrigins.Add("http://127.0.0.1:4201");
    }
    options.AddPolicy("ConsultationClient", policy =>
    {
        policy.WithOrigins(allowedOrigins.ToArray())
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedHeaders("Content-Language", "X-Total-Count", "X-Page", "X-Page-Size")
            .AllowCredentials();
    });
});

// ── JWT Auth ──────────────────────────────────────────────────────────────
var jwtSecretKey = builder.Configuration["Jwt:SecretKey"];
if (string.IsNullOrWhiteSpace(jwtSecretKey) || Encoding.UTF8.GetByteCount(jwtSecretKey) < 32)
    throw new InvalidOperationException("Configure Jwt:SecretKey with a strong secret of at least 32 UTF-8 bytes using a secret manager or environment variable.");
if (string.IsNullOrWhiteSpace(builder.Configuration["Jwt:Issuer"]) ||
    string.IsNullOrWhiteSpace(builder.Configuration["Jwt:Audience"]))
    throw new InvalidOperationException("Configure Jwt:Issuer and Jwt:Audience.");
if (string.IsNullOrWhiteSpace(builder.Configuration["Auth:TenantId"]))
    throw new InvalidOperationException("Configure Auth:TenantId for account registration and login.");
if (!int.TryParse(builder.Configuration["Jwt:AccessTokenMinutes"], out var tokenLifetimeMinutes))
    tokenLifetimeMinutes = 60;
if (tokenLifetimeMinutes is < 5 or > 1440)
    throw new InvalidOperationException("Jwt:AccessTokenMinutes must be between 5 and 1440.");

builder.Services.AddSingleton<OfflineRelayEncryptionService>();
builder.Services.AddMemoryCache();
builder.Services.AddHostedService<SmartProfileImageRetentionWorker>();
builder.Services.AddScoped<IPasswordHasher<UserAccount>, PasswordHasher<UserAccount>>();
builder.Services.AddAuthentication("Bearer")
    .AddJwtBearer("Bearer", options =>
    {
        options.IncludeErrorDetails = builder.Environment.IsDevelopment();
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecretKey))
        };
        options.Events = new Microsoft.AspNetCore.Authentication.JwtBearer.JwtBearerEvents
        {
            OnTokenValidated = context =>
            {
                var tenantIds = context.Principal?.FindAll("tenant_id")
                    .Select(claim => claim.Value)
                    .Where(value => !string.IsNullOrWhiteSpace(value))
                    .Distinct(StringComparer.Ordinal)
                    .Take(2)
                    .ToArray();
                if (tenantIds is not { Length: 1 })
                    context.Fail("The authenticated token must contain exactly one authorized tenant_id claim.");
                return Task.CompletedTask;
            },
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(accessToken) && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                    context.Token = accessToken;
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("Doctor", policy => policy.RequireRole("Doctor", "Admin"));
    options.AddPolicy("Patient", policy => policy.RequireRole("Patient", "Admin"));
    options.AddPolicy("Operator", policy => policy.RequireRole("Operator", "Admin"));
    options.AddPolicy("DoctorOrOperator", policy => policy.RequireRole("Doctor", "Operator", "Admin"));
    options.AddPolicy("DoctorOrPatient", policy => policy.RequireRole("Doctor", "Patient", "Admin"));
    options.AddPolicy("EmergencyUser", policy => policy.RequireRole("Doctor", "Patient", "Operator", "Admin"));
});

builder.Services.AddOptions<TurnServerOptions>()
    .Bind(builder.Configuration.GetSection(TurnServerOptions.SectionName))
    .Validate(options => options.IsValid(builder.Environment.IsProduction()),
        "Configure TURN URLs, a strong shared secret, and a credential TTL; production requires turns: URLs and a TTL no greater than 60 minutes.")
    .ValidateOnStart();

// ── Rate Limiting ─────────────────────────────────────────────────────────
builder.Services.AddRateLimiter(options =>
{
    options.AddPolicy("support-chat", context =>
        RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 12,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
    options.AddFixedWindowLimiter("fixed", o =>
    {
        o.PermitLimit = 100;
        o.Window = TimeSpan.FromMinutes(1);
        o.QueueLimit = 10;
        o.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
    });
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
});

// ── Health Checks ─────────────────────────────────────────────────────────
builder.Services.AddHealthChecks()
    .AddSqlServer(
        builder.Configuration.GetConnectionString("SqlServer")!,
        name: "sqlserver",
        tags: ["db", "sql"])
    .AddRedis(
        builder.Configuration.GetConnectionString("Redis")!,
        name: "redis",
        tags: ["cache"]);

// ── OpenTelemetry ─────────────────────────────────────────────────────────
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("MyProject.WebAPI"))
    .WithTracing(tracing => tracing
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation())
    .WithMetrics(metrics => metrics
        .AddAspNetCoreInstrumentation()
        .AddPrometheusExporter());

// ── Exception Handler ─────────────────────────────────────────────────────
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
        context.ProblemDetails.Extensions["language"] = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
});

// ─────────────────────────────────────────────────────────────────────────
var app = builder.Build();

// ── Auto-migrate DB ───────────────────────────────────────────────────────
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();

    if (!await db.Ambulances.IgnoreQueryFilters().AnyAsync())
    {
        db.Ambulances.AddRange(
            Ambulance.Create("Merkez Ambulans 1", "34 EMG 101", 41.0082, 28.9784).Value,
            Ambulance.Create("Merkez Ambulans 2", "34 EMG 102", 41.0151, 28.9550).Value,
            Ambulance.Create("Merkez Ambulans 3", "34 EMG 103", 40.9821, 29.0250).Value);
        await db.SaveChangesAsync();
    }
}

// ── Pipeline ──────────────────────────────────────────────────────────────
app.UseRequestLocalization();
app.UseMiddleware<ApiLanguageHeaderMiddleware>();
app.UseMiddleware<InitialAdminSeedMiddleware>();
app.UseSerilogRequestLogging();
app.UseExceptionHandler();

app.UseSwagger();
app.UseSwaggerUI(options =>
{
    options.SwaggerEndpoint("/swagger/v1/swagger.json", "TeleTip API v1");
    options.RoutePrefix = "swagger";
});

app.UseDefaultFiles();
app.UseStaticFiles();
if (!app.Environment.IsDevelopment())
    app.UseHttpsRedirection();
app.UseCors("ConsultationClient");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers().RequireRateLimiting("fixed");
app.MapHub<ConsultationHub>("/hubs/consultation");
app.MapHub<EmergencyHub>("/hubs/emergency");
app.MapHub<CareConferenceHub>("/hubs/care-conference");

// ── Health Check endpoint ─────────────────────────────────────────────────
app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = UIResponseWriter.WriteHealthCheckUIResponse
});

// ── Prometheus metrics ────────────────────────────────────────────────────
app.MapPrometheusScrapingEndpoint("/metrics");

app.Run();

public partial class Program { }
