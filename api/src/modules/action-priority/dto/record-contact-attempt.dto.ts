import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class RecordContactAttemptDto {
  @ApiPropertyOptional({ enum: ["CALL", "EMAIL", "OTHER"] })
  @IsOptional()
  @IsIn(["CALL", "EMAIL", "OTHER"])
  method?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
