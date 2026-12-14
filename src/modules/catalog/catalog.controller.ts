import { Controller, Get, Query, Param, BadRequestException, NotFoundException } from '@nestjs/common';
import { ApiOperation, ApiTags, ApiQuery, ApiParam } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { CatalogSearchQueryDto } from './dto/catalog.dto';
import { Public } from '../../common/decorators/public.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.CATALOG)
@Controller('catalog')
export class CatalogController {
  constructor(private catalogService: CatalogService) {}

  @Public()
  @Get('search')
  @ApiOperation({ summary: 'Search medicines by name near user location (PostGIS)' })
  async search(@Query() query: CatalogSearchQueryDto) {
    const { q, lat, lng, radius } = query;

    if (!q || lat === undefined || lng === undefined) {
      throw new BadRequestException(
        'Missing required search parameters: "q", "lat", and "lng"',
      );
    }

    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new BadRequestException('Invalid GPS coordinates values.');
    }

    return this.catalogService.searchMedicineByLocation(q, lat, lng, radius ?? 10);
  }

  @Public()
  @Get('medicines')
  @ApiOperation({ summary: 'List medicines with optional search' })
  @ApiQuery({ name: 'search', required: false, description: 'Search term for medicine or composition' })
  @ApiQuery({ name: 'limit', required: false, description: 'Number of results to return' })
  async listMedicines(@Query('search') search?: string, @Query('limit') limit?: number) {
    return this.catalogService.listMedicines(search, limit ? Number(limit) : 50);
  }

  @Public()
  @Get('featured')
  @ApiOperation({ summary: 'Get featured medicines for carousel and homepage' })
  async getFeatured() {
    return this.catalogService.getFeaturedMedicines(10);
  }

  @Public()
  @Get('medicines/:id')
  @ApiOperation({ summary: 'Get medicine detail and generic substitutes' })
  @ApiParam({ name: 'id', description: 'Medicine UUID' })
  async getMedicineDetail(@Param('id') id: string) {
    const medicine = await this.catalogService.getMedicineById(id);
    if (!medicine) {
      throw new NotFoundException(`Medicine with ID ${id} not found`);
    }
    return medicine;
  }
}
