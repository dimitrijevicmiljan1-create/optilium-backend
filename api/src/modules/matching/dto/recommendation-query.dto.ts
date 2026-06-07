import { IsOptional, IsString } from "class-validator";

export class RecomputeAllDto {
  @IsOptional()
  @IsString()
  companySlug?: string;
}

export class RecomputeDriverDto {
  @IsOptional()
  @IsString()
  companySlug?: string;
}
