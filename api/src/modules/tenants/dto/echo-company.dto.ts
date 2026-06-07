import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";

export class EchoCompanyDto {
  @ApiPropertyOptional({ example: "any client data" })
  @IsOptional()
  @IsString()
  note?: string;
}
