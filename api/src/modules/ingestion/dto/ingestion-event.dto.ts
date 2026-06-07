import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
} from "class-validator";

export class IngestionEventDto {
  @ApiProperty({ example: "demo" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  companySlug!: string;

  @ApiProperty({ example: "fake-loadboard" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  sourceSystem!: string;

  @ApiPropertyOptional({ example: "ext-123", nullable: true })
  @IsOptional()
  @IsString()
  sourceEventId?: string | null;

  @ApiProperty({ example: "LOAD_UPDATED" })
  @IsString()
  eventType!: string;

  @ApiProperty({
    example: "LOAD",
    enum: ["LOAD", "DRIVER_LOCATION", "ELD_SNAPSHOT"],
    description: "Canonical entity type.",
  })
  @IsIn(["LOAD", "DRIVER_LOCATION", "ELD_SNAPSHOT"])
  entityType!: string;

  @ApiPropertyOptional({ example: "2026-04-07T12:00:00.000Z", nullable: true })
  @IsOptional()
  @IsISO8601()
  occurredAt?: string | null;

  @ApiPropertyOptional({ example: "load-dedup-1", nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  dedupKey?: string | null;

  @ApiProperty({
    type: "object",
    additionalProperties: true,
    example: { externalRef: "L-1", status: "AVAILABLE" },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}
