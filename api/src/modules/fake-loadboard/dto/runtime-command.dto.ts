import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsString } from "class-validator";

export class RuntimeCommandDto {
  @ApiProperty({ example: "demo" })
  @IsString()
  companySlug!: string;
}

export class ResetCommandDto extends RuntimeCommandDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  clearLoads?: boolean;
}
