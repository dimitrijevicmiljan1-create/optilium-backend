import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { RecommendationMode } from "@prisma/client";
import { IsEnum, IsOptional, IsUUID } from "class-validator";

export class BookLoadCommandDto {
  @ApiProperty({ description: "Driver to book the load for" })
  @IsUUID()
  driverId: string;

  @ApiProperty({ description: "Load to book" })
  @IsUUID()
  loadId: string;

  @ApiProperty({
    enum: RecommendationMode,
    description: "Recommendation mode that triggered the book action",
  })
  @IsEnum(RecommendationMode)
  sourceMode: RecommendationMode;

  @ApiPropertyOptional({ description: "Recommendation record that was used" })
  @IsOptional()
  @IsUUID()
  recommendationId?: string;
}
