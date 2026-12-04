using MyProject.Application.Abstractions.Cache;
using MyProject.Application.Abstractions.Messaging;
using MyProject.Application.Features.Products;
using MyProject.Application.Features.Products.Dtos;
using MyProject.Domain.Abstractions;
using MyProject.Domain.Repositories;

namespace MyProject.Application.Features.Products.Queries.GetAllProducts
{
    internal sealed class GetAllProductsQueryHandler(
        IProductRepository productRepository,
        ICacheService cacheService) : IQueryHandler<GetAllProductsQuery, IEnumerable<ProductDto>>
    {
        public async Task<Result<IEnumerable<ProductDto>>> Handle(GetAllProductsQuery request, CancellationToken cancellationToken)
        {
            var cached = await cacheService.GetAsync<IEnumerable<ProductDto>>(ProductCacheKeys.All, cancellationToken);
            if (cached is not null)
                return Result.Success(cached);

            var products = await productRepository.GetAllAsync(cancellationToken);
            IEnumerable<ProductDto> dtos = products.Select(product => new ProductDto(
                product.Id,
                product.Name,
                product.Description,
                product.Price,
                product.Stock,
                product.CreatedAt)).ToList();

            await cacheService.SetAsync(ProductCacheKeys.All, dtos, TimeSpan.FromMinutes(5), cancellationToken);

            return Result.Success(dtos);
        }
    }
}
