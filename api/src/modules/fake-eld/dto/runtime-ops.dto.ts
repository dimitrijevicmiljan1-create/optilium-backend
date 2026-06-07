import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsOptional, IsString } from "class-validator";

export class BootstrapRuntimeDto {
  @ApiPropertyOptional({ example: "demo", default: "demo" })
  @IsOptional()
  @IsString()
  companySlug?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  resetExisting?: boolean;
}

export class CompanySlugDto {
  @ApiPropertyOptional({ example: "demo", default: "demo" })
  @IsOptional()
  @IsString()
  companySlug?: string;
}

export class ResetRuntimeDto extends CompanySlugDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  hardReset?: boolean;
}
