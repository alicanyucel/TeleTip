using System.Collections;
using System.Reflection;
using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace MyProject.WebAPI.Filters;

public sealed class GlobalCollectionQueryFilter : IAsyncResultFilter
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;
    private const int MaximumSearchLength = 100;

    public async Task OnResultExecutionAsync(ResultExecutingContext context, ResultExecutionDelegate next)
    {
        if (!HttpMethods.IsGet(context.HttpContext.Request.Method) ||
            context.ActionDescriptor.Parameters.Any(parameter =>
                string.Equals(parameter.Name, "page", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(parameter.Name, "pageSize", StringComparison.OrdinalIgnoreCase)) ||
            context.Result is not ObjectResult { Value: IEnumerable values } result ||
            result.Value is string or byte[] or IDictionary ||
            !TryGetCollectionElementType(result, out var elementType))
        {
            await next();
            return;
        }

        var query = context.HttpContext.Request.Query;
        var hasPage = query.ContainsKey("page");
        var hasPageSize = query.ContainsKey("pageSize");
        var hasSearch = query.ContainsKey("search");
        var hasFilter = query.ContainsKey("filter");

        if (!hasPage && !hasPageSize && !hasSearch && !hasFilter)
        {
            await next();
            return;
        }

        if (hasSearch && hasFilter)
        {
            context.Result = InvalidQuery(context, "Use either 'search' or 'filter', not both.", "'search' veya 'filter' parametrelerinden yalnızca birini kullanın.");
            await next();
            return;
        }

        if (!TryReadPositiveInteger(query, "page", 1, out var page) ||
            !TryReadPositiveInteger(query, "pageSize", DefaultPageSize, out var pageSize) ||
            pageSize > MaximumPageSize)
        {
            context.Result = InvalidQuery(context, $"'page' must be positive and 'pageSize' must be between 1 and {MaximumPageSize}.", $"'page' pozitif, 'pageSize' 1 ile {MaximumPageSize} arasında olmalıdır.");
            await next();
            return;
        }

        var search = query[hasSearch ? "search" : "filter"].ToString().Trim();
        if (search.Length > MaximumSearchLength)
        {
            context.Result = InvalidQuery(context, $"The search filter cannot exceed {MaximumSearchLength} characters.", $"Arama filtresi {MaximumSearchLength} karakteri aşamaz.");
            await next();
            return;
        }

        var items = values.Cast<object?>().ToList();
        if (search.Length > 0)
        {
            var searchableProperties = elementType.GetProperties(BindingFlags.Instance | BindingFlags.Public)
                .Where(property => property.CanRead && IsSearchableType(property.PropertyType))
                .ToArray();
            items = items.Where(item => item is not null && searchableProperties.Any(property =>
            {
                var value = property.GetValue(item);
                return value is not null && value.ToString()!.Contains(search, StringComparison.CurrentCultureIgnoreCase);
            })).ToList();
        }

        var totalCount = items.Count;
        var skip = (long)(page - 1) * pageSize;
        List<object?> pageItems = skip >= totalCount ? [] : items.Skip((int)skip).Take(pageSize).ToList();
        var typedItems = (IList)Activator.CreateInstance(typeof(List<>).MakeGenericType(elementType))!;
        foreach (var item in pageItems)
            typedItems.Add(item);

        result.Value = typedItems;
        result.DeclaredType = typedItems.GetType();
        context.HttpContext.Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
        context.HttpContext.Response.Headers["X-Page"] = page.ToString(CultureInfo.InvariantCulture);
        context.HttpContext.Response.Headers["X-Page-Size"] = pageSize.ToString(CultureInfo.InvariantCulture);
        await next();
    }

    private static bool TryGetCollectionElementType(ObjectResult result, out Type elementType)
    {
        var valueType = result.Value!.GetType();
        var enumerableType = valueType.GetInterfaces()
            .Append(valueType)
            .FirstOrDefault(type => type.IsGenericType && type.GetGenericTypeDefinition() == typeof(IEnumerable<>));
        elementType = enumerableType?.GetGenericArguments()[0] ?? result.DeclaredType?.GetGenericArguments().FirstOrDefault()!;
        return elementType is not null && elementType != typeof(char);
    }

    private static bool TryReadPositiveInteger(IQueryCollection query, string key, int fallback, out int value)
    {
        value = fallback;
        return !query.ContainsKey(key) ||
            int.TryParse(query[key], NumberStyles.None, CultureInfo.InvariantCulture, out value) && value > 0;
    }

    private static bool IsSearchableType(Type type)
    {
        type = Nullable.GetUnderlyingType(type) ?? type;
        return type == typeof(string) || type.IsPrimitive || type.IsEnum || type == typeof(decimal) ||
            type == typeof(Guid) || type == typeof(DateTime) || type == typeof(DateTimeOffset);
    }

    private static BadRequestObjectResult InvalidQuery(ResultExecutingContext context, string english, string turkish)
    {
        var isEnglish = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "en";
        return new BadRequestObjectResult(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = isEnglish ? "Invalid collection query" : "Geçersiz liste sorgusu",
            Detail = isEnglish ? english : turkish,
            Instance = context.HttpContext.Request.Path
        });
    }
}
